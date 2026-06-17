const { successResponse } = require("../utils/apiResponse");
const User = require("../models/User");
const ScrapedProduct = require("../models/ScrapedProduct");
const { getGlobalMetrics } = require("../services/metrics/globalMetricsService");

/**
 * GET /api/dashboard/overview
 * Backend analytics overview: users, traffic, top categories, system health.
 */
async function overview(req, res) {
  const [totalUsers, totalProducts, metrics] = await Promise.all([
    User.countDocuments().catch(() => 0),
    ScrapedProduct.countDocuments().catch(() => 0),
    getGlobalMetrics({ topN: 5 }),
  ]);

  const mem = process.memoryUsage();

  return res.status(200).json(
    successResponse(
      {
        users: { total: totalUsers },
        catalog: { totalProducts },
        traffic: {
          totalSearches: metrics.totals.searches,
          totalClicks: metrics.totals.clicks,
          totalImpressions: metrics.totals.impressions,
          rejectedClicks: metrics.totals.rejectedClicks,
          globalCTR: metrics.globalCTR,
        },
        topCategories: metrics.topCategories,
        mostClickedProducts: metrics.mostClickedProducts,
        systemHealth: {
          status: "ok",
          eventStoreMode: metrics.mode,
          uptimeSeconds: Math.round(process.uptime()),
          memoryMB: {
            rss: Math.round(mem.rss / 1048576),
            heapUsed: Math.round(mem.heapUsed / 1048576),
          },
          nodeVersion: process.version,
        },
        generatedAt: new Date().toISOString(),
      },
      "Dashboard overview."
    )
  );
}

module.exports = { overview };
