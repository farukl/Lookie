import axios, { AxiosError } from "axios";
import { config } from "../config/env";
import { logger } from "../utils/logger";
import { withRetry, sleep } from "../utils/retry";

/**
 * Single responsibility: fetch raw HTML for a URL through a scraping provider.
 *
 * Supports two providers (selected via config): Scrapfly (with ASP anti-bot
 * bypass, needed for sites like H&M) and ScrapingBee. Owns transport concerns
 * only — rate limiting, retries, provider request contracts. It knows nothing
 * about products or parsing.
 */

const SCRAPINGBEE_ENDPOINT = "https://app.scrapingbee.com/api/v1/";
const SCRAPFLY_ENDPOINT = "https://api.scrapfly.io/scrape";

export interface FetchOptions {
  /** Override JS rendering for a specific request. */
  renderJs?: boolean;
  /** CSS selector ScrapingBee should wait for before returning HTML. */
  waitForSelector?: string;
  /** Fetch directly without a scraping provider (open endpoints, no credits). */
  direct?: boolean;
}

/** Tracks the last request time so we can space requests out (rate limit). */
let lastRequestAt = 0;

async function enforceRateLimit(): Promise<void> {
  const now = Date.now();
  const elapsed = now - lastRequestAt;
  if (lastRequestAt !== 0 && elapsed < config.rateLimitMs) {
    const wait = config.rateLimitMs - elapsed;
    logger.debug(`[fetch] rate limiting: waiting ${wait}ms`);
    await sleep(wait);
  }
  lastRequestAt = Date.now();
}

/** Status codes that are not worth retrying (client/config errors). */
function isNonRetryable(error: unknown): boolean {
  if (axios.isAxiosError(error)) {
    const status = (error as AxiosError).response?.status;
    // 401/403 = bad key/blocked config, 400 = bad params. Retrying won't help.
    return status === 400 || status === 401 || status === 403;
  }
  return false;
}

/** Scrapfly request: returns the rendered HTML from result.content. */
async function fetchViaScrapfly(url: string, renderJs: boolean): Promise<string> {
  const params: Record<string, string> = {
    key: config.scrapflyApiKey,
    url,
    render_js: String(renderJs),
    asp: String(config.asp),
  };
  if (config.countryCode) {
    params.country = config.countryCode;
  }

  const response = await axios.get(SCRAPFLY_ENDPOINT, {
    params,
    // ASP + JS rendering can be slow; give it room.
    timeout: 160_000,
    validateStatus: (status) => status >= 200 && status < 300,
  });
  const content = response.data?.result?.content;
  if (typeof content !== "string" || content.length === 0) {
    throw new Error("Scrapfly returned empty content.");
  }
  return content;
}

/** Plain direct fetch (no provider) for open endpoints like Shopify JSON. */
async function fetchDirect(url: string): Promise<string> {
  const response = await axios.get<string>(url, {
    responseType: "text",
    timeout: 30_000,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; LookieBot/1.0; +https://lookie.local)",
      Accept: "application/json, text/plain, */*",
    },
    validateStatus: (status) => status >= 200 && status < 300,
  });
  return response.data;
}

/** ScrapingBee request: returns the page HTML directly. */
async function fetchViaScrapingBee(url: string, renderJs: boolean, waitForSelector?: string): Promise<string> {
  const params: Record<string, string> = {
    api_key: config.scrapingBeeApiKey,
    url,
    render_js: String(renderJs),
  };
  if (config.premiumProxy) params.premium_proxy = "true";
  if (config.countryCode) params.country_code = config.countryCode;
  if (waitForSelector) params.wait_for = waitForSelector;

  const response = await axios.get<string>(SCRAPINGBEE_ENDPOINT, {
    params,
    responseType: "text",
    timeout: 120_000,
    validateStatus: (status) => status >= 200 && status < 300,
  });
  return response.data;
}

/**
 * Fetches the HTML at `url` via the configured provider with built-in rate
 * limiting and retry (>= 3 attempts by default). Throws on definitive failure —
 * callers decide how to record the failure (no silent failures here).
 */
export async function fetchPage(
  url: string,
  options: FetchOptions = {}
): Promise<string> {
  await enforceRateLimit();

  const renderJs = options.renderJs ?? config.renderJs;

  const mode = options.direct ? "direct" : config.provider;

  return withRetry(
    async () => {
      if (options.direct) {
        return fetchDirect(url);
      }
      if (config.provider === "scrapfly") {
        return fetchViaScrapfly(url, renderJs);
      }
      return fetchViaScrapingBee(url, renderJs, options.waitForSelector);
    },
    {
      retries: config.maxRetries,
      backoffMs: config.retryBackoffMs,
      label: `fetchPage[${mode}] ${url}`,
      shouldRetry: (error) => !isNonRetryable(error),
    }
  );
}
