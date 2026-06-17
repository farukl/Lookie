const ScrapedProduct = require("../../models/ScrapedProduct");
const { resolveImageUrl } = require("../../utils/imageUrl");

/**
 * Reranking layer (Phase 4, Part 1).
 *
 * Pure POST-PROCESSING over FAISS results. It never calls CLIP or FAISS — it
 * only takes their output (productId + cosine score), enriches it from MongoDB,
 * and reorders using lightweight relevance signals:
 *
 *   - same-category boost          (+CATEGORY_BOOST)
 *   - title similarity bonus       (token Jaccard vs. the strongest match)
 *   - brand consistency boost      (+BRAND_BOOST, optional)
 *   - duplicate image filtering    (drop repeated images, keep best)
 *   - price sanity filter          (drop extreme outliers when safe)
 *
 * Since an uploaded image carries no query metadata, the "reference" signal is
 * derived from the top FAISS hit and the dominant category among candidates.
 */

const CATEGORY_BOOST = 0.15;
const TITLE_BONUS_WEIGHT = 0.1; // scaled by token overlap in [0,1]
const BRAND_BOOST = 0.05;

const PRODUCT_FIELDS =
  "productId title imageUrl price currency category brand sourceUrl localImagePath imageHash gender";

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "with", "for", "in", "fit", "regular",
  "slim", "cotton", "men", "women", "kids",
]);

/** Tokenize a title into meaningful lowercase tokens. */
function tokenize(text) {
  if (!text || typeof text !== "string") {
    return [];
  }
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

/** Jaccard token overlap between two titles, in [0,1]. */
function titleSimilarity(titleA, titleB) {
  const a = new Set(tokenize(titleA));
  const b = new Set(tokenize(titleB));
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) {
      intersection += 1;
    }
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/** Most frequent category among candidates (the likely search intent). */
function dominantCategory(candidates) {
  const counts = new Map();
  for (const candidate of candidates) {
    const category = candidate.category;
    if (!category) continue;
    counts.set(category, (counts.get(category) || 0) + 1);
  }
  let best = null;
  let bestCount = 0;
  for (const [category, count] of counts.entries()) {
    if (count > bestCount) {
      best = category;
      bestCount = count;
    }
  }
  return best;
}

/** Drop candidates whose image was already seen; keep the higher-scored one. */
function filterDuplicateImages(candidates) {
  const seen = new Set();
  const unique = [];
  for (const candidate of candidates) {
    const key =
      candidate.imageHash ||
      candidate.imageUrl ||
      candidate.localImagePath ||
      candidate.productId;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(candidate);
  }
  return unique;
}

/** Remove extreme price outliers via IQR — but only when it's safe to do so. */
function filterPriceOutliers(candidates) {
  const priced = candidates.filter((c) => typeof c.price === "number" && c.price > 0);
  // Too few priced items to reason about a distribution — leave untouched.
  if (priced.length < 6) {
    return candidates;
  }

  const sorted = priced.map((c) => c.price).sort((a, b) => a - b);
  const quantile = (q) => {
    const pos = (sorted.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;
    return sorted[base + 1] !== undefined
      ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
      : sorted[base];
  };
  const q1 = quantile(0.25);
  const q3 = quantile(0.75);
  const iqr = q3 - q1;
  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;

  const kept = candidates.filter((c) => {
    if (typeof c.price !== "number" || c.price <= 0) {
      return true; // never drop items just for missing price
    }
    return c.price >= lower && c.price <= upper;
  });

  // Safety: never let the filter nuke more than 30% of results.
  if (kept.length < Math.ceil(candidates.length * 0.7)) {
    return candidates;
  }
  return kept;
}

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

/**
 * Rerank FAISS hits and return enriched, reordered results.
 *
 * @param {Array<{productId:string, score:number, category?:string}>} hits
 * @param {{topK?:number, enableBrandBoost?:boolean}} [options]
 * @returns {Promise<Array<object>>}
 */
async function rerankResults(hits, options = {}) {
  const topK = Math.min(Math.max(Number(options.topK) || 10, 10), 20);
  const enableBrandBoost = options.enableBrandBoost !== false;

  if (!Array.isArray(hits) || hits.length === 0) {
    return [];
  }

  const productIds = hits.map((h) => h.productId);
  const docs = await ScrapedProduct.find(
    { productId: { $in: productIds } },
    PRODUCT_FIELDS
  ).lean();
  const byId = new Map(docs.map((doc) => [doc.productId, doc]));

  // Build candidates, preserving the original FAISS score.
  let candidates = hits.map((hit) => {
    const product = byId.get(hit.productId) || {};
    return {
      productId: hit.productId,
      title: product.title ?? null,
      imageUrl: product.imageUrl ?? null,
      localImagePath: product.localImagePath ?? null,
      imageHash: product.imageHash ?? null,
      price: typeof product.price === "number" ? product.price : null,
      currency: product.currency ?? null,
      category: product.category ?? hit.category ?? null,
      brand: product.brand ?? null,
      gender: product.gender ?? "men",
      sourceUrl: product.sourceUrl ?? null,
      rawScore: typeof hit.score === "number" ? hit.score : 0,
    };
  });

  // Reference signals come from the strongest FAISS match.
  const reference = candidates.reduce(
    (best, c) => (c.rawScore > best.rawScore ? c : best),
    candidates[0]
  );
  const refCategory = dominantCategory(candidates) || reference.category;
  const refTitle = reference.title;
  const refBrand = reference.brand;

  // Quality filters (order matters: dedupe first, then prune outliers).
  candidates = filterDuplicateImages(candidates);
  candidates = filterPriceOutliers(candidates);

  // Score adjustment.
  const reranked = candidates.map((c) => {
    const categoryBoost =
      refCategory && c.category === refCategory ? CATEGORY_BOOST : 0;
    const titleBonus = titleSimilarity(c.title, refTitle) * TITLE_BONUS_WEIGHT;
    const brandBoost =
      enableBrandBoost && refBrand && c.brand && c.brand === refBrand
        ? BRAND_BOOST
        : 0;

    const adjusted = c.rawScore + categoryBoost + titleBonus + brandBoost;

    return {
      productId: c.productId,
      title: c.title,
      imageUrl: resolveImageUrl(c),
      price: c.price,
      currency: c.currency,
      category: c.category,
      brand: c.brand,
      gender: c.gender,
      sourceUrl: c.sourceUrl,
      // Adjusted confidence (clamped) is what the UI shows; rawScore is kept
      // for transparency/debugging.
      score: Number(clamp01(adjusted).toFixed(4)),
      rawScore: Number(c.rawScore.toFixed(4)),
      boosts: {
        category: Number(categoryBoost.toFixed(4)),
        title: Number(titleBonus.toFixed(4)),
        brand: Number(brandBoost.toFixed(4)),
      },
      _adjusted: adjusted,
    };
  });

  reranked.sort((a, b) => b._adjusted - a._adjusted);

  return reranked.slice(0, topK).map((item, index) => {
    delete item._adjusted;
    return { rank: index + 1, ...item };
  });
}

module.exports = {
  rerankResults,
  // Exported for unit testing / reuse.
  titleSimilarity,
  filterDuplicateImages,
  filterPriceOutliers,
};
