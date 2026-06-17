const { successResponse } = require("../utils/apiResponse");
const { getGlobalMetrics } = require("../services/metrics/globalMetricsService");

/**
 * GET /api/metrics/global
 * Backend-only dashboard: platform-wide search/click metrics.
 */
async function globalMetrics(req, res) {
  const topN = Math.min(Math.max(Number(req.query?.topN) || 5, 1), 25);
  const metrics = await getGlobalMetrics({ topN });
  return res.status(200).json(successResponse(metrics, "Global metrics."));
}

module.exports = { globalMetrics };
