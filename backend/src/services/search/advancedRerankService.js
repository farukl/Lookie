const ScrapedProduct = require("../../models/ScrapedProduct");
const { resolveImageUrl } = require("../../utils/imageUrl");

/**
 * Advanced (intelligent) reranking layer — Phase 5.
 *
 * A lightweight HYBRID scoring model that goes beyond the Phase 4 heuristics.
 * Still a pure post-processing layer (no CLIP / FAISS calls).
 *
 *   FINAL SCORE =
 *       0.55 * FAISS similarity
 *     + 0.20 * category consistency
 *     + 0.10 * visual feature heuristics
 *     + 0.10 * price normalization score
 *     + 0.05 * diversity adjustment
 *
 * Plus: category intelligence (normalization + inference), diversity control
 * (max 2 items per sub-category in the top 10), and visual heuristics
 * (color / texture / pattern proxies derived from titles).
 */

const WEIGHTS = {
  faiss: 0.55,
  category: 0.2,
  visual: 0.1,
  price: 0.1,
  diversity: 0.05,
};

const MAX_PER_SUBCATEGORY_TOP10 = 2;
const TOP10_REGION = 10;

const PRODUCT_FIELDS =
  "productId title imageUrl price currency category brand sourceUrl localImagePath imageHash gender";

/* ------------------------------------------------------------------ *
 * Task 2 — Category intelligence
 * ------------------------------------------------------------------ */

// Canonical buckets and the keywords that map into them.
const CATEGORY_MAP = {
  top: ["top", "t-shirt", "tshirt", "tee", "shirt", "blouse", "polo", "sweater", "hoodie", "sweatshirt", "knit", "cardigan", "jumper"],
  outerwear: ["jacket", "coat", "outerwear", "blazer", "parka", "puffer", "trench", "windbreaker"],
  bottom: ["pants", "trouser", "trousers", "jeans", "jean", "chino", "chinos", "shorts", "leggings", "joggers", "skirt"],
  dress: ["dress", "gown", "jumpsuit"],
  footwear: ["shoe", "shoes", "sneaker", "sneakers", "boot", "boots", "sandal", "sandals", "loafer", "heel", "heels"],
  accessory: ["bag", "belt", "hat", "cap", "scarf", "glove", "sunglasses", "watch", "wallet", "accessory"],
};

// More specific sub-category keywords (used for diversity control).
const SUBCATEGORY_KEYWORDS = [
  "t-shirt", "tshirt", "tee", "shirt", "polo", "blouse", "sweater", "hoodie", "sweatshirt", "cardigan",
  "jacket", "coat", "blazer", "parka", "puffer", "trench",
  "jeans", "chino", "trouser", "trousers", "pants", "shorts", "leggings", "joggers", "skirt",
  "dress", "jumpsuit",
  "sneaker", "boot", "sandal", "loafer", "heel",
];

function tokenize(text) {
  if (!text || typeof text !== "string") return [];
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

/** Map any raw category/title signal to a canonical bucket. */
function toCanonicalCategory(value) {
  if (!value) return null;
  const tokens = tokenize(value);
  for (const [bucket, keywords] of Object.entries(CATEGORY_MAP)) {
    if (tokens.some((t) => keywords.includes(t))) {
      return bucket;
    }
  }
  return null;
}

/**
 * Normalize category using the stored category first, then inferring from the
 * title when the stored value is missing/unknown.
 */
function normalizeCategory(rawCategory, title) {
  return (
    toCanonicalCategory(rawCategory) ||
    toCanonicalCategory(title) ||
    "other"
  );
}

/** Most specific sub-category token found in the title/category (for diversity). */
function inferSubcategory(rawCategory, title, normalized) {
  const haystack = `${rawCategory || ""} ${title || ""}`.toLowerCase();
  const tokens = new Set(tokenize(haystack));
  for (const kw of SUBCATEGORY_KEYWORDS) {
    // handle hyphenated keywords like "t-shirt"
    if (kw.includes("-")) {
      if (haystack.includes(kw)) return kw;
    } else if (tokens.has(kw)) {
      return kw;
    }
  }
  return normalized; // fall back to the canonical bucket
}

/* ------------------------------------------------------------------ *
 * Task 4 — Visual heuristics (color / texture / pattern proxies)
 * ------------------------------------------------------------------ */

const COLOR_WORDS = ["black", "white", "grey", "gray", "navy", "blue", "red", "green", "yellow", "pink", "purple", "orange", "brown", "beige", "cream", "khaki", "olive", "burgundy", "teal", "gold", "silver"];
const TEXTURE_WORDS = ["denim", "leather", "cotton", "wool", "silk", "linen", "suede", "knit", "fleece", "corduroy", "cashmere", "velvet", "satin"];
const PATTERN_WORDS = ["striped", "stripe", "plain", "graphic", "floral", "checked", "check", "plaid", "polka", "printed", "print", "solid", "camo", "houndstooth"];

function extractFromList(tokens, list) {
  const found = new Set();
  for (const token of tokens) {
    if (list.includes(token)) found.add(token);
  }
  return found;
}

/** Extract color/texture/pattern proxy features from a product's text. */
function extractVisualFeatures(product) {
  const text = `${product.title || ""} ${product.brand || ""}`;
  const tokens = tokenize(text);
  return {
    color: extractFromList(tokens, COLOR_WORDS),
    texture: extractFromList(tokens, TEXTURE_WORDS),
    pattern: extractFromList(tokens, PATTERN_WORDS),
  };
}

function setsOverlap(a, b) {
  for (const v of a) {
    if (b.has(v)) return true;
  }
  return false;
}

/**
 * Visual similarity vs the reference, averaged over the dimensions the
 * reference actually has. Returns a neutral 0.5 when no reference signal.
 */
function visualSimilarity(features, reference) {
  const dims = ["color", "texture", "pattern"];
  let considered = 0;
  let matched = 0;
  for (const dim of dims) {
    if (reference[dim] && reference[dim].size > 0) {
      considered += 1;
      if (setsOverlap(features[dim], reference[dim])) matched += 1;
    }
  }
  if (considered === 0) return 0.5;
  return matched / considered;
}

/* ------------------------------------------------------------------ *
 * Price normalization
 * ------------------------------------------------------------------ */

function quantile(sorted, q) {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined
    ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
    : sorted[base];
}

function computePriceStats(candidates) {
  const prices = candidates
    .map((c) => c.price)
    .filter((p) => typeof p === "number" && p > 0)
    .sort((a, b) => a - b);
  if (prices.length === 0) {
    return null;
  }
  const median = quantile(prices, 0.5);
  const q1 = quantile(prices, 0.25);
  const q3 = quantile(prices, 0.75);
  const iqr = q3 - q1;
  // Spread guards against zero-IQR (uniform prices).
  const spread = iqr > 0 ? iqr : Math.max(median * 0.5, 1);
  return { median, spread };
}

/** Closeness to the median price in [0,1]; neutral 0.5 when price unknown. */
function priceScore(price, stats) {
  if (!stats || typeof price !== "number" || price <= 0) {
    return 0.5;
  }
  const distance = Math.abs(price - stats.median) / (1.5 * stats.spread);
  return Math.max(0, 1 - distance);
}

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function categoryConsistency(candidate, refSubcategory, refCategory) {
  if (refSubcategory && candidate.subCategory === refSubcategory) return 1;
  if (refCategory && candidate.normalizedCategory === refCategory) return 0.6;
  return 0;
}

function dominantBy(candidates, key) {
  const counts = new Map();
  for (const c of candidates) {
    const v = c[key];
    if (!v) continue;
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  let best = null;
  let bestCount = 0;
  for (const [v, count] of counts.entries()) {
    if (count > bestCount) {
      best = v;
      bestCount = count;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ *
 * Task 3 — Diversity control
 * ------------------------------------------------------------------ */

/**
 * Greedy selection enforcing at most `maxPerSub` items per sub-category within
 * the top-10 region. Items that would breach the cap are deferred and appended
 * afterwards (so nothing is lost, ranking is just re-balanced).
 */
function enforceDiversity(rankedDesc, topK) {
  const result = [];
  const deferred = [];
  const subCountTop10 = new Map();

  for (const item of rankedDesc) {
    const inTop10Region = result.length < TOP10_REGION;
    const count = subCountTop10.get(item.subCategory) || 0;

    if (inTop10Region && count >= MAX_PER_SUBCATEGORY_TOP10) {
      deferred.push(item);
      continue;
    }
    result.push(item);
    if (result.length <= TOP10_REGION) {
      subCountTop10.set(item.subCategory, count + 1);
    }
  }

  return result.concat(deferred).slice(0, topK);
}

/* ------------------------------------------------------------------ *
 * Main entry
 * ------------------------------------------------------------------ */

/**
 * @param {Array<{productId:string, score:number, category?:string}>} hits
 * @param {{topK?:number}} [options]
 * @returns {Promise<{results:Array<object>, metrics:object}>}
 */
async function rerankAdvanced(hits, options = {}) {
  const topK = Math.min(Math.max(Number(options.topK) || 10, 10), 20);

  if (!Array.isArray(hits) || hits.length === 0) {
    return { results: [], metrics: emptyMetrics() };
  }

  const productIds = hits.map((h) => h.productId);
  const docs = await ScrapedProduct.find(
    { productId: { $in: productIds } },
    PRODUCT_FIELDS
  ).lean();
  const byId = new Map(docs.map((d) => [d.productId, d]));

  // Build candidates with derived intelligence.
  let candidates = hits.map((hit) => {
    const product = byId.get(hit.productId) || {};
    const title = product.title ?? null;
    const rawCategory = product.category ?? hit.category ?? null;
    const normalizedCategory = normalizeCategory(rawCategory, title);
    const subCategory = inferSubcategory(rawCategory, title, normalizedCategory);
    return {
      productId: hit.productId,
      title,
      imageUrl: product.imageUrl ?? null,
      localImagePath: product.localImagePath ?? null,
      imageHash: product.imageHash ?? null,
      price: typeof product.price === "number" ? product.price : null,
      currency: product.currency ?? null,
      category: rawCategory,
      normalizedCategory,
      subCategory,
      brand: product.brand ?? null,
      gender: product.gender ?? "men",
      sourceUrl: product.sourceUrl ?? null,
      rawScore: typeof hit.score === "number" ? hit.score : 0,
      visual: extractVisualFeatures(product),
    };
  });

  // Duplicate-image filtering (keep first/strongest occurrence).
  candidates = dedupeByImage(candidates);

  const faissAvgInput =
    hits.reduce((s, h) => s + (typeof h.score === "number" ? h.score : 0), 0) /
    hits.length;

  // Reference signals from the strongest FAISS match + dominant category.
  const reference = candidates.reduce(
    (best, c) => (c.rawScore > best.rawScore ? c : best),
    candidates[0]
  );
  const refCategory = dominantBy(candidates, "normalizedCategory") || reference.normalizedCategory;
  const refSubcategory = reference.subCategory;
  const refVisual = reference.visual;

  const priceStats = computePriceStats(candidates);

  // Component scores + pre-diversity base.
  for (const c of candidates) {
    const faissNorm = clamp01(c.rawScore);
    const catScore = categoryConsistency(c, refSubcategory, refCategory);
    const visScore = visualSimilarity(c.visual, refVisual);
    const prcScore = priceScore(c.price, priceStats);

    c._components = {
      faiss: faissNorm,
      category: catScore,
      visual: visScore,
      price: prcScore,
    };
    c._base =
      WEIGHTS.faiss * faissNorm +
      WEIGHTS.category * catScore +
      WEIGHTS.visual * visScore +
      WEIGHTS.price * prcScore;
  }

  // Diversity term: reward under-represented sub-categories by appearance order.
  candidates.sort((a, b) => b._base - a._base);
  const subSeen = new Map();
  for (const c of candidates) {
    const seen = subSeen.get(c.subCategory) || 0;
    const diversityTerm = seen === 0 ? 1 : seen === 1 ? 0.6 : 0.1;
    subSeen.set(c.subCategory, seen + 1);
    c._components.diversity = diversityTerm;
    c._final = clamp01(c._base + WEIGHTS.diversity * diversityTerm);
  }

  // Re-sort by final score, then enforce the per-sub-category cap in top 10.
  candidates.sort((a, b) => b._final - a._final);
  const selected = enforceDiversity(candidates, topK);

  const results = selected.map((c, index) => ({
    rank: index + 1,
    productId: c.productId,
    title: c.title,
    imageUrl: resolveImageUrl(c),
    price: c.price,
    currency: c.currency,
    category: c.category,
    normalizedCategory: c.normalizedCategory,
    subCategory: c.subCategory,
    brand: c.brand,
    gender: c.gender,
    sourceUrl: c.sourceUrl,
    score: Number(c._final.toFixed(4)),
    rawScore: Number(c.rawScore.toFixed(4)),
    components: {
      faiss: Number(c._components.faiss.toFixed(4)),
      category: Number(c._components.category.toFixed(4)),
      visual: Number(c._components.visual.toFixed(4)),
      price: Number(c._components.price.toFixed(4)),
      diversity: Number((c._components.diversity ?? 0).toFixed(4)),
    },
  }));

  const metrics = computeMetrics(results, faissAvgInput, refCategory);
  return { results, metrics };
}

function dedupeByImage(candidates) {
  const seen = new Set();
  const unique = [];
  for (const c of candidates) {
    const key = c.imageHash || c.imageUrl || c.localImagePath || c.productId;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(c);
  }
  return unique;
}

/* ------------------------------------------------------------------ *
 * Task 6 — Metrics
 * ------------------------------------------------------------------ */

function emptyMetrics() {
  return {
    faissAvg: 0,
    rerankDelta: 0,
    categoryMatchRatio: 0,
    diversityScore: 0,
    dominantCategory: null,
    returned: 0,
  };
}

function computeMetrics(results, faissAvgInput, refCategory) {
  if (results.length === 0) {
    return emptyMetrics();
  }
  const n = results.length;
  const rerankDelta =
    results.reduce((s, r) => s + (r.score - r.rawScore), 0) / n;
  const categoryMatches = results.filter(
    (r) => r.normalizedCategory === refCategory
  ).length;
  const uniqueSubcats = new Set(results.map((r) => r.subCategory)).size;

  return {
    faissAvg: Number(faissAvgInput.toFixed(4)),
    rerankDelta: Number(rerankDelta.toFixed(4)),
    categoryMatchRatio: Number((categoryMatches / n).toFixed(4)),
    diversityScore: Number((uniqueSubcats / n).toFixed(4)),
    dominantCategory: refCategory,
    returned: n,
  };
}

module.exports = {
  rerankAdvanced,
  WEIGHTS,
  // Exported for tests / reuse.
  normalizeCategory,
  inferSubcategory,
  extractVisualFeatures,
  visualSimilarity,
  priceScore,
  computePriceStats,
};
