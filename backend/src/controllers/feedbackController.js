const { successResponse } = require("../utils/apiResponse");
const ScrapedProduct = require("../models/ScrapedProduct");
const { eventStore } = require("../services/events/eventStore");
const { normalizeCategory } = require("../services/search/advancedRerankService");
const { bumpPreferredCategory } = require("../services/user/userProfileService");

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

/**
 * POST /api/feedback/click
 * Body: { sessionId, productId, position, dwellTime? }
 * Records a click (with quality filtering) and updates session preferences.
 * Returns whether the click was accepted (spam/rapid clicks are rejected).
 */
async function recordClick(req, res) {
  await eventStore.init();

  const { productId } = req.body || {};
  const position = Number(req.body?.position);
  const dwellTime =
    req.body?.dwellTime !== undefined ? Number(req.body.dwellTime) : null;

  // Authenticated users use a stable per-user session.
  const sessionId = req.user ? `user:${req.user.id}` : req.body?.sessionId;

  if (!sessionId || !productId) {
    throw badRequest("sessionId and productId are required.");
  }

  // Resolve normalized category for personalization (best-effort).
  let normalizedCategory = null;
  try {
    const product = await ScrapedProduct.findOne({ productId }, "category title").lean();
    if (product) normalizedCategory = normalizeCategory(product.category, product.title);
  } catch {
    /* category preference simply won't update */
  }

  const result = eventStore.recordClick({
    sessionId,
    productId,
    position: Number.isFinite(position) ? position : null,
    category: normalizedCategory,
    dwellTime: Number.isFinite(dwellTime) ? dwellTime : null,
    rankingMode: req.body?.rankingMode || "unknown",
  });

  // Persist the derived category preference onto the user profile.
  if (result.accepted && req.user && normalizedCategory) {
    bumpPreferredCategory(req.user.id, normalizedCategory, 1);
  }

  return res.status(result.accepted ? 201 : 202).json(
    successResponse(
      {
        recorded: result.accepted,
        reason: result.reason,
        learningMetrics: eventStore.sessionMetrics(sessionId),
      },
      result.accepted ? "Click recorded." : "Click ignored (low-quality signal)."
    )
  );
}

/**
 * POST /api/feedback/impression
 * Body: { sessionId, shownProductIds | productIds, shownCategories?, rankingMode, queryImageId }
 */
async function recordImpression(req, res) {
  await eventStore.init();

  const body = req.body || {};
  const sessionId = req.user ? `user:${req.user.id}` : body.sessionId;
  const ids = body.shownProductIds || body.productIds || [];
  const cats = body.shownCategories || [];

  if (!sessionId || !Array.isArray(ids) || ids.length === 0) {
    throw badRequest("sessionId and a non-empty shownProductIds array are required.");
  }

  const items = ids.map((productId, i) => ({ productId, category: cats[i] || null }));
  eventStore.recordImpression({
    sessionId,
    items,
    rankingMode: body.rankingMode || "unknown",
    queryImageId: body.queryImageId || null,
  });

  return res
    .status(201)
    .json(successResponse({ recorded: true, shown: ids.length }, "Impression recorded."));
}

module.exports = { recordClick, recordImpression };
