const { eventStore } = require("../events/eventStore");
const ScrapedProduct = require("../../models/ScrapedProduct");

/**
 * Global metrics dashboard service (Phase 7, Task 5 — backend only).
 *
 * Aggregates platform-wide feedback metrics from the eventStore's in-memory
 * read model (fast, no heavy queries), and best-effort enriches the most
 * clicked products with titles from MongoDB.
 */

async function getGlobalMetrics({ topN = 5 } = {}) {
  const snapshot = eventStore.globalSnapshot({ topN });

  // Best-effort: attach product titles/categories to the leaderboard.
  let mostClickedProducts = snapshot.mostClickedProducts;
  try {
    const ids = mostClickedProducts.map((p) => p.productId);
    if (ids.length > 0) {
      const docs = await ScrapedProduct.find(
        { productId: { $in: ids } },
        "productId title category imageUrl"
      ).lean();
      const byId = new Map(docs.map((d) => [d.productId, d]));
      mostClickedProducts = mostClickedProducts.map((p) => {
        const doc = byId.get(p.productId) || {};
        return {
          ...p,
          title: doc.title ?? null,
          category: doc.category ?? null,
          imageUrl: doc.imageUrl ?? null,
          ctr: p.impressions > 0 ? Number((p.clicks / p.impressions).toFixed(4)) : 0,
        };
      });
    }
  } catch {
    // leaderboard stays id-only if Mongo is unavailable
  }

  return {
    mode: eventStore.getMode(),
    totals: {
      searches: snapshot.totalSearches,
      impressions: snapshot.totalImpressions,
      clicks: snapshot.totalClicks,
      rejectedClicks: snapshot.rejectedClicks,
    },
    globalCTR: snapshot.globalCTR,
    activeSessions: snapshot.activeSessions,
    trackedProducts: snapshot.trackedProducts,
    topCategories: snapshot.topCategories,
    mostClickedProducts,
    generatedAt: new Date().toISOString(),
  };
}

module.exports = { getGlobalMetrics };
