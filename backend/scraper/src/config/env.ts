import path from "path";
import dotenv from "dotenv";

dotenv.config();

function getEnv(name: string, fallback = ""): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    return fallback;
  }
  return value;
}

function getNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function getBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  return ["1", "true", "yes", "on"].includes(raw.toLowerCase());
}

/** Repo root is two levels up from backend/scraper/src/config. */
const repoRoot = path.resolve(__dirname, "..", "..", "..", "..");

export type ScraperProvider = "scrapfly" | "scrapingbee";

export interface AppConfig {
  provider: ScraperProvider;
  scrapingBeeApiKey: string;
  scrapflyApiKey: string;
  asp: boolean;
  mongoUri: string;
  imageOutputDir: string;
  rateLimitMs: number;
  maxRetries: number;
  retryBackoffMs: number;
  maxPages: number;
  renderJs: boolean;
  premiumProxy: boolean;
  countryCode: string;
  logLevel: string;
}

const scrapflyApiKey = getEnv("SCRAPFLY_API_KEY");
const scrapingBeeApiKey = getEnv("SCRAPINGBEE_API_KEY");

/** Choose provider explicitly, else auto: prefer Scrapfly (stronger ASP) if keyed. */
function resolveProvider(): ScraperProvider {
  const explicit = getEnv("SCRAPER_PROVIDER").toLowerCase();
  if (explicit === "scrapfly" || explicit === "scrapingbee") {
    return explicit;
  }
  if (scrapflyApiKey) return "scrapfly";
  return "scrapingbee";
}

export const config: AppConfig = {
  provider: resolveProvider(),
  scrapingBeeApiKey,
  scrapflyApiKey,
  // Scrapfly Anti-Scraping-Protection bypass (needed for sites like H&M).
  asp: getBool("SCRAPFLY_ASP", true),
  mongoUri: getEnv("MONGO_URI", "mongodb://127.0.0.1:27017/lookieDB"),
  imageOutputDir:
    getEnv("IMAGE_OUTPUT_DIR") || path.join(repoRoot, "data", "images"),
  rateLimitMs: getNumber("SCRAPE_RATE_LIMIT_MS", 2500),
  maxRetries: getNumber("SCRAPE_MAX_RETRIES", 3),
  retryBackoffMs: getNumber("SCRAPE_RETRY_BACKOFF_MS", 1000),
  maxPages: getNumber("SCRAPE_MAX_PAGES", 5),
  renderJs: getBool("RENDER_JS", true),
  premiumProxy: getBool("SCRAPINGBEE_PREMIUM_PROXY", false),
  countryCode: getEnv("COUNTRY_CODE", "us"),
  logLevel: getEnv("LOG_LEVEL", "info"),
};

export function assertScrapingConfig(): void {
  if (config.provider === "scrapfly" && !config.scrapflyApiKey) {
    throw new Error("SCRAPFLY_API_KEY is not set.");
  }
  if (config.provider === "scrapingbee" && !config.scrapingBeeApiKey) {
    throw new Error("SCRAPINGBEE_API_KEY is not set.");
  }
}
