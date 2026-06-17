const fs = require("fs/promises");
const { randomUUID } = require("crypto");
const { successResponse } = require("../utils/apiResponse");
const { searchByImagePath } = require("../services/search/imageSearchService");
const { recordSearchHistory } = require("../services/user/userProfileService");
const { normalizeGender } = require("../utils/genderFilter");

/** Best-effort cleanup of the temporary uploaded file. */
async function removeTempFile(filePath) {
  if (!filePath) {
    return;
  }
  try {
    await fs.unlink(filePath);
  } catch (error) {
    console.warn(`[image-search] failed to remove temp file ${filePath}:`, error.message);
  }
}

/**
 * POST /api/search/image
 * Accepts a multipart image upload and returns the top-K visually similar
 * fashion products (enriched from MongoDB).
 */
async function searchByImage(req, res) {
  if (!req.file) {
    const error = new Error(
      "No image uploaded. Send a file in the 'image' field (multipart/form-data)."
    );
    error.statusCode = 400;
    throw error;
  }

  const imagePath = req.file.path;
  const topK = clampTopK(req.body?.topK ?? req.query?.topK);
  const gender = normalizeGender(req.body?.gender ?? req.query?.gender);
  // Authenticated users get a stable per-user session so personalization
  // persists across visits; otherwise reuse a client session or mint one.
  const sessionId = req.user
    ? `user:${req.user.id}`
    : req.body?.sessionId || req.query?.sessionId || randomUUID();

  try {
    const { results, latency, metrics, learningMetrics } =
      await searchByImagePath(imagePath, topK, { sessionId, gender });

    // Persist search history for logged-in users (non-blocking).
    if (req.user) {
      recordSearchHistory(req.user.id, {
        queryImage: req.file.originalname,
        sessionId,
        topResultIds: results.map((r) => r.productId),
        resultCount: results.length,
      });
    }

    return res.status(200).json(
      successResponse(
        {
          sessionId,
          queryImage: req.file.originalname,
          gender,
          count: results.length,
          results,
          latency,
          metrics,
          learningMetrics,
        },
        results.length > 0
          ? "Similar products retrieved successfully."
          : "No similar products found."
      )
    );
  } finally {
    await removeTempFile(imagePath);
  }
}

/** Keeps topK within a sane range; defaults to 10. */
function clampTopK(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 10;
  }
  return Math.min(parsed, 50);
}

module.exports = { searchByImage };
