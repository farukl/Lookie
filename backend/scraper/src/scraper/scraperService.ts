import { config } from "../config/env";
import { logger } from "../utils/logger";
import { fetchPage } from "./pageFetcher";
import { getSiteProfile } from "../parser/sites";
import { downloadImages } from "../downloader/imageDownloader";
import { upsertProducts } from "../db/productRepository";
import {
  CategoryTarget,
  ProcessedProduct,
  RawProduct,
  ScrapeSummary,
  SiteProfile,
} from "../types";

/**
 * Orchestration only. Coordinates fetch -> parse -> download -> persist while
 * delegating each concern to its dedicated module. Holds no site-specific or
 * transport details, so the pipeline stays generic and scalable.
 */

export interface ScrapeOptions {
  /** Site key to scrape (default "hm"). */
  site?: string;
  /** Limit to a subset of category slugs. */
  categories?: string[];
  /** Override max pages per category. */
  maxPages?: number;
  /** When true, skip MongoDB persistence (dry run / JSON-only). */
  skipPersist?: boolean;
  /** When true, skip image downloads. */
  skipImages?: boolean;
}

interface ProgressCounters {
  pagesFetched: number;
  productsFound: number;
  imagesDownloaded: number;
  productsPersisted: number;
  failures: number;
}

/** Scrapes all pages of a single category, accumulating raw products. */
async function scrapeCategory(
  profile: SiteProfile,
  target: CategoryTarget,
  maxPages: number,
  counters: ProgressCounters
): Promise<RawProduct[]> {
  const collected: RawProduct[] = [];
  const seenIds = new Set<string>();

  for (let page = 1; page <= maxPages; page += 1) {
    const url = profile.buildPageUrl(target, page);
    if (!url) {
      break;
    }

    let html: string;
    try {
      html = await fetchPage(url, {
        renderJs: profile.requiresJsRendering,
        direct: profile.directFetch === true,
      });
      counters.pagesFetched += 1;
    } catch (error) {
      counters.failures += 1;
      logger.error(
        `[${profile.key}] failed to fetch ${url}`,
        error instanceof Error ? error.message : error
      );
      // Stop paginating this category on a hard fetch failure.
      break;
    }

    const products = profile.parse(html, target);

    // Stop when a page yields nothing new (end of catalog / pagination).
    const fresh = products.filter((p) => !seenIds.has(p.productId));
    if (fresh.length === 0) {
      logger.info(
        `[${profile.key}] "${target.category}" page ${page}: no new products, stopping pagination.`
      );
      break;
    }

    for (const product of fresh) {
      seenIds.add(product.productId);
      collected.push(product);
    }
    counters.productsFound += fresh.length;

    logger.progress(
      `[${profile.key}] category="${target.category}" page=${page} newProducts=${fresh.length} totalForCategory=${collected.length}`
    );
  }

  return collected;
}

/**
 * Runs the full scraping pipeline for a site and returns a structured summary
 * (including the JSON array of products) while persisting to MongoDB.
 */
export async function runScrape(
  options: ScrapeOptions = {}
): Promise<ScrapeSummary> {
  const site = options.site ?? "hm";
  const profile = getSiteProfile(site);
  const maxPages = options.maxPages ?? config.maxPages;

  const startedAt = new Date().toISOString();
  const counters: ProgressCounters = {
    pagesFetched: 0,
    productsFound: 0,
    imagesDownloaded: 0,
    productsPersisted: 0,
    failures: 0,
  };

  const targets = options.categories
    ? profile.categories.filter((c) =>
        options.categories?.includes(c.category)
      )
    : profile.categories;

  if (targets.length === 0) {
    logger.warn(`[${profile.key}] no matching categories to scrape.`);
  }

  logger.info(
    `[${profile.label}] starting scrape: ${targets.length} categories, up to ${maxPages} pages each.`
  );

  const allProcessed: ProcessedProduct[] = [];

  for (const target of targets) {
    logger.info(`[${profile.key}] scraping category "${target.category}"...`);
    const rawProducts = await scrapeCategory(
      profile,
      target,
      maxPages,
      counters
    );

    // ---- Image pipeline ----
    let processed: ProcessedProduct[];
    if (options.skipImages) {
      processed = rawProducts.map((p) => ({
        ...p,
        localImagePath: null,
        imageHash: null,
      }));
    } else {
      processed = await downloadImages(rawProducts);
      counters.imagesDownloaded += processed.filter(
        (p) => p.localImagePath !== null
      ).length;
    }

    // ---- Persistence ----
    if (!options.skipPersist && processed.length > 0) {
      const result = await upsertProducts(processed);
      counters.productsPersisted += result.persisted;
      counters.failures += result.failures;
    }

    allProcessed.push(...processed);

    logger.progress(
      `[${profile.key}] category="${target.category}" done. images=${
        processed.filter((p) => p.localImagePath).length
      }/${processed.length}`
    );
  }

  const summary: ScrapeSummary = {
    site: profile.key,
    startedAt,
    finishedAt: new Date().toISOString(),
    pagesFetched: counters.pagesFetched,
    productsFound: counters.productsFound,
    productsPersisted: counters.productsPersisted,
    imagesDownloaded: counters.imagesDownloaded,
    failures: counters.failures,
    products: allProcessed,
  };

  logger.info(
    `[${profile.label}] scrape complete: found=${summary.productsFound} persisted=${summary.productsPersisted} images=${summary.imagesDownloaded} failures=${summary.failures}`
  );

  return summary;
}
