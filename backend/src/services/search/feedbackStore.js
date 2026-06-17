/**
 * In-memory feedback aggregate engine (Phase 6, hardened in Phase 7).
 *
 * This is the fast READ MODEL the ranking layer consults on the hot search
 * path — no I/O during search. Durability + optional Redis backing are layered
 * on top by `services/events/eventStore.js`.
 *
 * Phase 7 additions:
 *   - time-decayed CTR (older clicks count less)
 *   - click-quality filtering (dwell, rapid-spam, duplicate)
 *   - cold-start category baselines + global stats for the metrics dashboard
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Tunables (env-overridable).
const DECAY_LAMBDA = Number(process.env.CTR_DECAY_LAMBDA || 0.05); // per day
const MIN_DWELL_MS = Number(process.env.MIN_DWELL_MS || 1500);
const LOW_DWELL_WEIGHT = Number(process.env.LOW_DWELL_WEIGHT || 0.3);
const SPAM_MIN_INTERVAL_MS = Number(process.env.SPAM_MIN_INTERVAL_MS || 400);
const DUP_CLICK_WEIGHT = Number(process.env.DUP_CLICK_WEIGHT || 0.4);
const MAX_CLICK_EVENTS_PER_PRODUCT = 500;

const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

/** Position-bias correction: a click on a lower-ranked item is a stronger signal. */
function positionWeight(position) {
  const p = Number.isFinite(position) && position > 0 ? position : 1;
  return 1 / Math.log2(p + 1.5);
}

class FeedbackStore {
  constructor() {
    // productId -> { impressions, clicks, events: [{ts, weight}] }
    this.productStats = new Map();
    // normalizedCategory -> { impressions, clicks }
    this.categoryStats = new Map();
    // sessionId -> profile
    this.sessionProfiles = new Map();
    this.global = {
      searches: 0,
      impressions: 0,
      clicks: 0,
      clickedPositionSum: 0,
      rejectedClicks: 0,
    };
  }

  _product(productId) {
    let stat = this.productStats.get(productId);
    if (!stat) {
      stat = { impressions: 0, clicks: 0, events: [] };
      this.productStats.set(productId, stat);
    }
    return stat;
  }

  _category(category) {
    let stat = this.categoryStats.get(category);
    if (!stat) {
      stat = { impressions: 0, clicks: 0 };
      this.categoryStats.set(category, stat);
    }
    return stat;
  }

  _session(sessionId) {
    let profile = this.sessionProfiles.get(sessionId);
    if (!profile) {
      profile = {
        categoryWeight: new Map(),
        clickWeight: 0,
        clicks: 0,
        impressions: 0,
        clickedPositions: [],
        clickedProducts: new Set(),
        lastClickAt: 0,
        lastSeen: Date.now(),
      };
      this.sessionProfiles.set(sessionId, profile);
    }
    profile.lastSeen = Date.now();
    return profile;
  }

  _pruneSessions() {
    const now = Date.now();
    for (const [id, profile] of this.sessionProfiles) {
      if (now - profile.lastSeen > SESSION_TTL_MS) this.sessionProfiles.delete(id);
    }
    if (this.sessionProfiles.size > MAX_SESSIONS) {
      const sorted = [...this.sessionProfiles.entries()].sort(
        (a, b) => a[1].lastSeen - b[1].lastSeen
      );
      for (const [id] of sorted.slice(0, this.sessionProfiles.size - MAX_SESSIONS)) {
        this.sessionProfiles.delete(id);
      }
    }
  }

  /** Mark that a search happened (for the global dashboard). */
  recordSearch() {
    this.global.searches += 1;
  }

  /**
   * Record an impression batch.
   * @param {{sessionId?:string, items:Array<{productId:string, category?:string}>}} payload
   */
  recordImpression({ sessionId, items = [] }) {
    if (sessionId) this._session(sessionId).impressions += items.length;
    for (const item of items) {
      this._product(item.productId).impressions += 1;
      if (item.category) this._category(item.category).impressions += 1;
    }
    this.global.impressions += items.length;
    this._pruneSessions();
  }

  /**
   * Record a click with quality filtering + position/time weighting.
   * @returns {{accepted:boolean, reason?:string, weight:number}}
   */
  recordClick({
    sessionId,
    productId,
    position,
    category,
    dwellTime = null,
    ts = Date.now(),
    replay = false,
  }) {
    if (!productId) return { accepted: false, reason: "missing_product", weight: 0 };

    const session = sessionId ? this._session(sessionId) : null;

    // ---- Task 4: click-quality filtering (skipped on replay/hydrate) ----
    let qualityFactor = 1;
    if (!replay && session) {
      // Rapid spam: clicks fired too close together.
      if (ts - session.lastClickAt < SPAM_MIN_INTERVAL_MS) {
        this.global.rejectedClicks += 1;
        return { accepted: false, reason: "spam_rapid", weight: 0 };
      }
      // Duplicate: same product clicked again in this session -> downweight.
      if (session.clickedProducts.has(productId)) {
        qualityFactor *= DUP_CLICK_WEIGHT;
      }
    }
    // Low dwell time -> likely a misclick -> downweight (don't drop).
    if (!replay && dwellTime !== null && dwellTime < MIN_DWELL_MS) {
      qualityFactor *= LOW_DWELL_WEIGHT;
    }

    const weight = positionWeight(position) * qualityFactor;

    const stat = this._product(productId);
    stat.clicks += 1;
    stat.events.push({ ts, weight });
    if (stat.events.length > MAX_CLICK_EVENTS_PER_PRODUCT) {
      stat.events.shift();
    }

    if (category) this._category(category).clicks += 1;

    this.global.clicks += 1;
    if (Number.isFinite(position) && position > 0) {
      this.global.clickedPositionSum += position;
    }

    if (session) {
      session.clicks += 1;
      session.clickWeight += qualityFactor;
      session.lastClickAt = ts;
      session.clickedProducts.add(productId);
      if (Number.isFinite(position) && position > 0) {
        session.clickedPositions.push(position);
      }
      if (category) {
        session.categoryWeight.set(
          category,
          (session.categoryWeight.get(category) || 0) + qualityFactor
        );
      }
    }
    this._pruneSessions();
    return { accepted: true, weight, reason: qualityFactor < 1 ? "downweighted" : "ok" };
  }

  /** Time-decayed sum of click weights for a product. */
  _decayedClicks(stat, now = Date.now()) {
    let sum = 0;
    for (const ev of stat.events) {
      const ageDays = Math.max(0, (now - ev.ts) / MS_PER_DAY);
      sum += ev.weight * Math.exp(-DECAY_LAMBDA * ageDays);
    }
    return sum;
  }

  /** Smoothed, position-debiased, TIME-DECAYED product quality in [0,1]. */
  productQuality(productId, prior = 0.1, strength = 10) {
    const stat = this.productStats.get(productId);
    if (!stat || stat.impressions === 0) return prior;
    const decayedClicks = this._decayedClicks(stat);
    return (decayedClicks + prior * strength) / (stat.impressions + strength);
  }

  /** Number of impressions a product has received (for cold-start checks). */
  productImpressions(productId) {
    return this.productStats.get(productId)?.impressions || 0;
  }

  /** Cold-start fallback: global CTR baseline for a category. */
  categoryBaselineCTR(category, prior = 0.1) {
    const stat = category ? this.categoryStats.get(category) : null;
    if (!stat || stat.impressions === 0) return prior;
    return stat.clicks / stat.impressions;
  }

  /** Session category preference in [0,1]. */
  sessionCategoryPreference(sessionId, category) {
    if (!sessionId || !category) return 0;
    const session = this.sessionProfiles.get(sessionId);
    if (!session || session.clickWeight === 0) return 0;
    return (session.categoryWeight.get(category) || 0) / session.clickWeight;
  }

  sessionMetrics(sessionId) {
    const session = sessionId ? this.sessionProfiles.get(sessionId) : null;
    const impressions = session ? session.impressions : this.global.impressions;
    const clicks = session ? session.clicks : this.global.clicks;
    const clickThroughRate = impressions > 0 ? Number((clicks / impressions).toFixed(4)) : 0;

    let avgPositionClicked = 0;
    if (session && session.clickedPositions.length > 0) {
      avgPositionClicked =
        session.clickedPositions.reduce((a, b) => a + b, 0) / session.clickedPositions.length;
    } else if (!session && this.global.clicks > 0) {
      avgPositionClicked = this.global.clickedPositionSum / this.global.clicks;
    }

    return {
      clickThroughRate,
      avgPositionClicked: Number(avgPositionClicked.toFixed(2)),
      sessionPreferenceEntropy: session
        ? Number(this._entropy(session.categoryWeight).toFixed(4))
        : 0,
      totalClicks: clicks,
      totalImpressions: impressions,
    };
  }

  _entropy(weightMap) {
    const values = [...weightMap.values()];
    const total = values.reduce((a, b) => a + b, 0);
    if (total === 0 || values.length <= 1) return 0;
    let entropy = 0;
    for (const v of values) {
      const p = v / total;
      if (p > 0) entropy -= p * Math.log2(p);
    }
    return entropy / Math.log2(values.length);
  }

  /** Aggregate snapshot for the global metrics dashboard. */
  globalSnapshot({ topN = 5 } = {}) {
    const globalCTR =
      this.global.impressions > 0
        ? Number((this.global.clicks / this.global.impressions).toFixed(4))
        : 0;

    const topCategories = [...this.categoryStats.entries()]
      .map(([category, s]) => ({
        category,
        clicks: s.clicks,
        impressions: s.impressions,
        ctr: s.impressions > 0 ? Number((s.clicks / s.impressions).toFixed(4)) : 0,
      }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, topN);

    const mostClickedProducts = [...this.productStats.entries()]
      .map(([productId, s]) => ({ productId, clicks: s.clicks, impressions: s.impressions }))
      .filter((p) => p.clicks > 0)
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, topN);

    return {
      totalSearches: this.global.searches,
      totalImpressions: this.global.impressions,
      totalClicks: this.global.clicks,
      rejectedClicks: this.global.rejectedClicks,
      globalCTR,
      activeSessions: this.sessionProfiles.size,
      trackedProducts: this.productStats.size,
      topCategories,
      mostClickedProducts,
    };
  }

  _reset() {
    this.productStats.clear();
    this.categoryStats.clear();
    this.sessionProfiles.clear();
    this.global = {
      searches: 0,
      impressions: 0,
      clicks: 0,
      clickedPositionSum: 0,
      rejectedClicks: 0,
    };
  }
}

const feedbackStore = new FeedbackStore();

module.exports = { feedbackStore, FeedbackStore, positionWeight };
