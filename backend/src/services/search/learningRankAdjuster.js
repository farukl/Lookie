const { eventStore } = require("../events/eventStore");
const { normalizeCategory } = require("./advancedRerankService");

/**
 * Learning rank adjuster (Phase 6; hardened in Phase 7).
 *
 * Lightweight STATISTICAL reweighting on top of the reranked results — no model
 * training. Signals:
 *   - product quality: position-debiased, smoothed, TIME-DECAYED CTR
 *   - cold start: products with too few impressions fall back to the global
 *     category CTR baseline (and otherwise stay close to FAISS order)
 *   - session category preference: personalization boost
 *
 * Reads go through the eventStore's in-memory aggregates (no I/O).
 */

const PRIOR_CTR = 0.1;
const W_CTR = 0.3;
const CTR_BOOST_MIN = -0.05;
const CTR_BOOST_MAX = 0.15;

// Below this many impressions a product is "cold" -> use category baseline.
const COLD_START_MIN_IMPRESSIONS = Number(process.env.COLD_START_MIN_IMPRESSIONS || 5);
const COLD_START_DAMPEN = 0.5; // cold signals are trusted less

const SESSION_BOOST_BASE = 0.05;
const SESSION_BOOST_SCALE = 0.1;
const SESSION_BOOST_MAX = 0.15;

const TOTAL_BOOST_MIN = -0.1;
const TOTAL_BOOST_MAX = 0.2;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * CTR-based boost with cold-start handling.
 * Warm products use their own time-decayed quality; cold products use the
 * category baseline (dampened), keeping new items close to FAISS order.
 */
function ctrBoost(productId, normalizedCategory) {
  const impressions = eventStore.productImpressions(productId);

  if (impressions >= COLD_START_MIN_IMPRESSIONS) {
    const quality = eventStore.productQuality(productId, PRIOR_CTR);
    return clamp(W_CTR * (quality - PRIOR_CTR), CTR_BOOST_MIN, CTR_BOOST_MAX);
  }

  // Cold start: lean on the category popularity baseline, dampened.
  const baseline = eventStore.categoryBaselineCTR(normalizedCategory, PRIOR_CTR);
  return clamp(
    W_CTR * COLD_START_DAMPEN * (baseline - PRIOR_CTR),
    CTR_BOOST_MIN,
    CTR_BOOST_MAX
  );
}

function sessionBoost(sessionId, normalizedCategory) {
  const pref = eventStore.sessionCategoryPreference(sessionId, normalizedCategory);
  if (pref <= 0) return 0;
  return clamp(SESSION_BOOST_BASE + pref * SESSION_BOOST_SCALE, 0, SESSION_BOOST_MAX);
}

/**
 * @param {Array<object>} results
 * @param {{ sessionId?: string }} [options]
 * @returns {{ results: Array<object>, learningMetrics: object }}
 */
function adjustRanking(results, options = {}) {
  const sessionId = options.sessionId || null;

  if (!Array.isArray(results) || results.length === 0) {
    return { results: results || [], learningMetrics: eventStore.sessionMetrics(sessionId) };
  }

  const adjusted = results.map((item) => {
    const normalizedCategory =
      item.normalizedCategory || normalizeCategory(item.category, item.title);
    const isCold = eventStore.productImpressions(item.productId) < COLD_START_MIN_IMPRESSIONS;

    const cBoost = ctrBoost(item.productId, normalizedCategory);
    const sBoost = sessionBoost(sessionId, normalizedCategory);
    const learningBoost = clamp(cBoost + sBoost, TOTAL_BOOST_MIN, TOTAL_BOOST_MAX);

    const baseScore = typeof item.score === "number" ? item.score : 0;
    const newScore = clamp(baseScore + learningBoost, 0, 1);

    return {
      ...item,
      normalizedCategory,
      preLearningScore: Number(baseScore.toFixed(4)),
      learningBoost: Number(learningBoost.toFixed(4)),
      learning: {
        ctrBoost: Number(cBoost.toFixed(4)),
        sessionBoost: Number(sBoost.toFixed(4)),
        coldStart: isCold,
      },
      score: Number(newScore.toFixed(4)),
    };
  });

  adjusted.sort((a, b) => b.score - a.score);
  adjusted.forEach((item, index) => {
    item.rank = index + 1;
  });

  return { results: adjusted, learningMetrics: eventStore.sessionMetrics(sessionId) };
}

module.exports = { adjustRanking };
