const { searchSimilarByImage } = require("../ai/visualSearchBridge");
const ScrapedProduct = require("../../models/ScrapedProduct");
const { rerankResults } = require("./rerankService");
const { rerankAdvanced } = require("./advancedRerankService");
const { adjustRanking } = require("./learningRankAdjuster");
const { eventStore } = require("../events/eventStore");
const { logger } = require("../../utils/logger");
const { resolveImageUrl } = require("../../utils/imageUrl");
const {
  normalizeGender,
  faissCandidateCount,
  rerankPoolSize,
  filterResultsByGender,
} = require("../../utils/genderFilter");

// Ranking mode selection (Phase 5, Task 5 — A/B switch):
//   ENABLE_ADVANCED_RERANK=true  -> Phase 5 hybrid intelligent ranking
//   else ENABLE_RERANK != false  -> Phase 4 heuristic reranker
//   else                         -> plain FAISS-order enrichment (Phase 3)
const ADVANCED_ENABLED = process.env.ENABLE_ADVANCED_RERANK === "true";
const RERANK_ENABLED = process.env.ENABLE_RERANK !== "false";

// Phase 6 — feedback-driven learning layer (final, optional pipeline stage).
const LEARNING_ENABLED = process.env.ENABLE_LEARNING_RANK === "true";

function resolveMode() {
  if (ADVANCED_ENABLED) return "advanced";
  if (RERANK_ENABLED) return "heuristic";
  return "plain";
}

/**
 * Orchestrates the visual search pipeline:
 *   uploaded image -> Python AI bridge (CLIP + FAISS) -> MongoDB enrichment.
 *
 * The heavy ML work runs in the Python subprocess, so the Node event loop is
 * never blocked. This module owns enrichment + final result shaping.
 */

const PRODUCT_FIELDS =
  "productId title imageUrl price currency category brand sourceUrl localImagePath gender";

/** Calls the AI bridge; failures are surfaced as upstream (502) errors. */
async function runVisualSearch(imagePath, topK) {
  try {
    return await searchSimilarByImage(imagePath, topK);
  } catch (error) {
    const wrapped = new Error(
      `AI service failed to process the image: ${error.message}`
    );
    wrapped.statusCode = 502;
    wrapped.cause = error;
    throw wrapped;
  }
}

/** Enriches bridge hits (productId + score) with product data from MongoDB. */
async function enrichWithProducts(hits) {
  const productIds = hits.map((hit) => hit.productId);
  if (productIds.length === 0) {
    return [];
  }

  const docs = await ScrapedProduct.find(
    { productId: { $in: productIds } },
    PRODUCT_FIELDS
  ).lean();

  const byId = new Map(docs.map((doc) => [doc.productId, doc]));

  // Preserve the similarity ranking returned by FAISS.
  return hits.map((hit) => {
    const product = byId.get(hit.productId) || {};
    return {
      productId: hit.productId,
      title: product.title ?? null,
      imageUrl: resolveImageUrl(product),
      price: product.price ?? null,
      currency: product.currency ?? null,
      category: product.category ?? hit.category ?? null,
      brand: product.brand ?? null,
      gender: product.gender ?? "men",
      sourceUrl: product.sourceUrl ?? null,
      score: typeof hit.score === "number" ? Number(hit.score.toFixed(4)) : null,
    };
  });
}

/**
 * Full pipeline for an uploaded image path. Returns enriched, ranked results
 * plus timing/metrics metadata. `topK` defaults to 10.
 *
 * Pipeline: FAISS -> (Heuristic | Advanced) rerank -> Learning adjuster.
 * Every stage is independently toggleable via env flags.
 *
 * @param {string} imagePath
 * @param {number} [topK]
 * @param {{ sessionId?: string }} [context]
 */
async function searchByImagePath(imagePath, topK = 10, context = {}) {
  const startedAt = Date.now();
  const sessionId = context.sessionId || null;
  const gender = normalizeGender(context.gender);
  const faissK = faissCandidateCount(topK, gender);
  const rerankK = rerankPoolSize(topK, gender);
  const log = logger.child({
    stage: "image-search",
    sessionId: sessionId || undefined,
    gender,
  });

  // Ensure aggregates/event store are ready (idempotent, hydrates once).
  await eventStore.init();

  // ---- Stage 1: FAISS retrieval (Python bridge) ----
  const hits = await runVisualSearch(imagePath, faissK);
  const aiLatencyMs = Date.now() - startedAt;
  log.debug("faiss retrieval complete", { hits: hits.length, aiMs: aiLatencyMs });

  // ---- Stage 2: rerank (heuristic | advanced | plain) ----
  const mode = resolveMode();
  const rerankStart = Date.now();
  let results;
  let metrics = null;
  if (mode === "advanced") {
    const out = await rerankAdvanced(hits, { topK: rerankK });
    results = out.results;
    metrics = out.metrics;
  } else if (mode === "heuristic") {
    results = await rerankResults(hits, { topK: rerankK });
  } else {
    results = await enrichWithProducts(hits);
  }
  results = filterResultsByGender(results, gender).slice(0, topK);
  const rerankMs = Date.now() - rerankStart;
  log.debug("rerank complete", { mode, returned: results.length, rerankMs });

  // ---- Stage 3: learning adjustment + personalization (optional) ----
  const learnStart = Date.now();
  let learningMetrics = null;
  if (LEARNING_ENABLED) {
    const adjusted = adjustRanking(results, { sessionId });
    results = adjusted.results;
    learningMetrics = adjusted.learningMetrics;
  }
  const learnMs = Date.now() - learnStart;

  // ---- Stage 4: record search + impression (non-blocking) ----
  eventStore.recordSearch();
  if (sessionId && results.length > 0) {
    eventStore.recordImpression({
      sessionId,
      items: results.map((r) => ({
        productId: r.productId,
        category: r.normalizedCategory || r.category || null,
      })),
      // Durable impression persistence is owned by the explicit endpoint; the
      // search path only needs the fast in-memory denominator.
      persistDurable: false,
    });
  }

  const processingLatencyMs = Date.now() - rerankStart;
  const totalLatencyMs = Date.now() - startedAt;

  // Task 6 — structured stage logging.
  log.info("search complete", {
    mode,
    learning: LEARNING_ENABLED,
    gender,
    topK,
    faissK,
    hits: hits.length,
    returned: results.length,
    aiMs: aiLatencyMs,
    rerankMs,
    learnMs,
    totalMs: totalLatencyMs,
    ...(metrics
      ? {
          faissAvg: metrics.faissAvg,
          rerankDelta: metrics.rerankDelta,
          categoryMatchRatio: metrics.categoryMatchRatio,
          diversityScore: metrics.diversityScore,
        }
      : {}),
    ...(learningMetrics
      ? {
          ctr: learningMetrics.clickThroughRate,
          avgPositionClicked: learningMetrics.avgPositionClicked,
          prefEntropy: learningMetrics.sessionPreferenceEntropy,
        }
      : {}),
  });

  return {
    results,
    metrics,
    learningMetrics,
    latency: {
      aiServiceMs: aiLatencyMs,
      processingMs: processingLatencyMs,
      totalMs: totalLatencyMs,
      mode,
      gender,
      learning: LEARNING_ENABLED,
      eventStore: eventStore.getMode(),
    },
  };
}

module.exports = {
  searchByImagePath,
};
