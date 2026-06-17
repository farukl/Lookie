const SearchFeedback = require("../../models/SearchFeedback");
const { feedbackStore } = require("../search/feedbackStore");
const { logger } = require("../../utils/logger");

/**
 * Event store abstraction (Phase 7, Task 1 + 6).
 *
 * Unifies feedback writes/reads behind one interface:
 *   - The in-memory aggregate engine (`feedbackStore`) is ALWAYS the hot-path
 *     read model (no I/O during search).
 *   - Durable writes go to MongoDB (SearchFeedback) via a non-blocking,
 *     retrying queue.
 *   - If REDIS_URL is set (and `ioredis` is installed + reachable), events are
 *     additionally mirrored to a capped Redis list for durable, cross-restart
 *     hydration; otherwise we hydrate from Mongo.
 *
 * Every write is fire-and-forget from the caller's perspective: nothing here
 * blocks request latency.
 */

const REDIS_EVENTS_KEY = "lookie:events";
const REDIS_MAX_EVENTS = Number(process.env.REDIS_MAX_EVENTS || 50000);
const HYDRATE_LIMIT = Number(process.env.FEEDBACK_HYDRATE_LIMIT || 20000);

const RETRY_MAX_ATTEMPTS = 5;
const RETRY_BASE_MS = 1000;
const RETRY_DRAIN_INTERVAL_MS = 2000;

class EventStore {
  constructor() {
    this.memory = feedbackStore;
    this.mode = "memory";
    this.redis = null;
    this._initPromise = null;
    this._retryQueue = [];
    this._retryTimer = null;
  }

  /** Lazily initialize once (connect Redis if configured, hydrate aggregates). */
  init() {
    if (this._initPromise) return this._initPromise;
    this._initPromise = (async () => {
      const redisUrl = process.env.REDIS_URL;
      if (redisUrl) {
        await this._connectRedis(redisUrl);
      }

      if (this.mode === "redis") {
        await this._hydrateFromRedis();
      } else {
        await this._hydrateFromMongo();
      }

      this._startRetryDrain();
      logger.info("eventStore initialized", { mode: this.mode });
    })();
    return this._initPromise;
  }

  async _connectRedis(redisUrl) {
    let Redis;
    try {
      // Optional dependency: only required when REDIS_URL is configured.
      // eslint-disable-next-line global-require
      Redis = require("ioredis");
    } catch {
      logger.warn("REDIS_URL set but 'ioredis' is not installed; using in-memory store.");
      return;
    }
    try {
      const client = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
        retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1000)),
      });
      client.on("error", (err) => logger.warn("redis error", { err: err.message }));
      await client.connect();
      this.redis = client;
      this.mode = "redis";
    } catch (err) {
      logger.warn("Redis connection failed; falling back to in-memory store.", {
        err: err.message,
      });
      this.redis = null;
      this.mode = "memory";
    }
  }

  /* ----------------------------- writes ----------------------------- */

  recordSearch() {
    this.memory.recordSearch();
  }

  /**
   * @param {{sessionId?:string, items:Array<{productId:string, category?:string}>,
   *          queryImageId?:string, rankingMode?:string, persistDurable?:boolean}} payload
   */
  recordImpression(payload) {
    const { sessionId, items = [], queryImageId = null, rankingMode = "unknown" } = payload;
    this.memory.recordImpression({ sessionId, items });

    const event = {
      type: "impression",
      sessionId,
      shownProductIds: items.map((i) => i.productId),
      shownCategories: items.map((i) => i.category).filter(Boolean),
      queryImageId,
      rankingMode,
      ts: Date.now(),
    };
    if (payload.persistDurable !== false) this._persist(event);
  }

  /**
   * @returns {{accepted:boolean, reason?:string}}
   */
  recordClick(payload) {
    const result = this.memory.recordClick(payload);
    // Only persist genuine (non-spam) interactions.
    if (result.accepted) {
      this._persist({
        type: "click",
        sessionId: payload.sessionId,
        clickedProductId: payload.productId,
        position: Number.isFinite(payload.position) ? payload.position : null,
        category: payload.category || null,
        dwellTime: payload.dwellTime ?? null,
        rankingMode: payload.rankingMode || "unknown",
        ts: Date.now(),
      });
    }
    return result;
  }

  /** Non-blocking durable persistence (Redis mirror + Mongo with retry). */
  _persist(event) {
    if (this.redis) this._redisPush(event);
    this._mongoPersist(event);
  }

  _redisPush(event) {
    // Fire-and-forget; capped list keeps memory bounded.
    this.redis
      .multi()
      .rpush(REDIS_EVENTS_KEY, JSON.stringify(event))
      .ltrim(REDIS_EVENTS_KEY, -REDIS_MAX_EVENTS, -1)
      .exec()
      .catch((err) => logger.warn("redis push failed", { err: err.message }));
  }

  _toMongoDoc(event) {
    return {
      sessionId: event.sessionId || "anonymous",
      type: event.type,
      clickedProductId: event.clickedProductId || null,
      position: event.position ?? null,
      shownProductIds: event.shownProductIds || [],
      shownCategories: event.shownCategories || [],
      category: event.category || null,
      rankingMode: event.rankingMode || "unknown",
      dwellTime: event.dwellTime ?? null,
    };
  }

  _mongoPersist(event) {
    SearchFeedback.create(this._toMongoDoc(event)).catch(() => {
      this._retryQueue.push({ event, attempts: 1, nextAt: Date.now() + RETRY_BASE_MS });
      logger.warn("mongo write queued for retry", {
        type: event.type,
        queueLen: this._retryQueue.length,
      });
    });
  }

  /* ----------------------------- retry queue ----------------------------- */

  _startRetryDrain() {
    if (this._retryTimer) return;
    this._retryTimer = setInterval(() => this._drainRetryQueue(), RETRY_DRAIN_INTERVAL_MS);
    if (this._retryTimer.unref) this._retryTimer.unref(); // don't keep process alive
  }

  async _drainRetryQueue() {
    if (this._retryQueue.length === 0) return;
    const now = Date.now();
    const pending = this._retryQueue;
    this._retryQueue = [];

    for (const item of pending) {
      if (item.nextAt > now) {
        this._retryQueue.push(item); // not due yet
        continue;
      }
      try {
        await SearchFeedback.create(this._toMongoDoc(item.event));
      } catch {
        if (item.attempts < RETRY_MAX_ATTEMPTS) {
          this._retryQueue.push({
            event: item.event,
            attempts: item.attempts + 1,
            nextAt: now + RETRY_BASE_MS * 2 ** item.attempts, // exponential backoff
          });
        } else {
          logger.error("dropping feedback event after max retries", {
            type: item.event.type,
          });
        }
      }
    }
  }

  /* ----------------------------- hydration ----------------------------- */

  _replayEvent(event) {
    if (event.type === "impression") {
      const ids = event.shownProductIds || [];
      const cats = event.shownCategories || [];
      const items = ids.map((productId, i) => ({ productId, category: cats[i] || null }));
      this.memory.recordImpression({ sessionId: event.sessionId, items });
    } else if (event.type === "click") {
      this.memory.recordClick({
        sessionId: event.sessionId,
        productId: event.clickedProductId,
        position: event.position,
        category: event.category,
        ts: event.ts || Date.now(),
        replay: true, // bypass spam/dwell filtering for historical data
      });
    }
  }

  async _hydrateFromRedis() {
    try {
      const raw = await this.redis.lrange(REDIS_EVENTS_KEY, -HYDRATE_LIMIT, -1);
      for (const line of raw) {
        try {
          this._replayEvent(JSON.parse(line));
        } catch {
          /* skip malformed */
        }
      }
      logger.info("hydrated aggregates from redis", { events: raw.length });
    } catch (err) {
      logger.warn("redis hydrate failed", { err: err.message });
    }
  }

  async _hydrateFromMongo() {
    try {
      const events = await SearchFeedback.find({})
        .sort({ createdAt: 1 })
        .limit(HYDRATE_LIMIT)
        .lean();
      for (const doc of events) {
        this._replayEvent({
          type: doc.type,
          sessionId: doc.sessionId,
          shownProductIds: doc.shownProductIds,
          shownCategories: doc.shownCategories,
          clickedProductId: doc.clickedProductId,
          position: doc.position,
          category: doc.category,
          ts: doc.createdAt ? new Date(doc.createdAt).getTime() : Date.now(),
        });
      }
      logger.info("hydrated aggregates from mongo", { events: events.length });
    } catch (err) {
      logger.warn("mongo hydrate skipped", { err: err.message });
    }
  }

  /* ----------------------------- reads (delegate) ----------------------------- */

  productQuality(productId, prior, strength) {
    return this.memory.productQuality(productId, prior, strength);
  }
  productImpressions(productId) {
    return this.memory.productImpressions(productId);
  }
  categoryBaselineCTR(category, prior) {
    return this.memory.categoryBaselineCTR(category, prior);
  }
  sessionCategoryPreference(sessionId, category) {
    return this.memory.sessionCategoryPreference(sessionId, category);
  }
  sessionMetrics(sessionId) {
    return this.memory.sessionMetrics(sessionId);
  }
  globalSnapshot(opts) {
    return this.memory.globalSnapshot(opts);
  }
  getMode() {
    return this.mode;
  }
}

const eventStore = new EventStore();

module.exports = { eventStore };
