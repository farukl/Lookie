import { assertScrapingConfig } from "./config/env";
import { connectDatabase, disconnectDatabase } from "./db/dbConnection";
import { runScrape, ScrapeOptions } from "./scraper/scraperService";
import { listSiteKeys } from "./parser/sites";
import { logger } from "./utils/logger";

/**
 * CLI entry point for the scraping pipeline.
 *
 * Usage:
 *   ts-node src/index.ts --site=hm
 *   ts-node src/index.ts --site=hm --categories=shirt,jacket --maxPages=3
 *   ts-node src/index.ts --site=hm --skip-persist --skip-images   # dry run
 */

function parseArgs(argv: string[]): ScrapeOptions & { dryRun: boolean } {
  const options: ScrapeOptions & { dryRun: boolean } = { dryRun: false };

  for (const arg of argv) {
    if (arg.startsWith("--site=")) {
      options.site = arg.split("=")[1];
    } else if (arg.startsWith("--categories=")) {
      options.categories = arg
        .split("=")[1]
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
    } else if (arg.startsWith("--maxPages=")) {
      const value = Number(arg.split("=")[1]);
      if (Number.isFinite(value)) {
        options.maxPages = value;
      }
    } else if (arg === "--skip-persist") {
      options.skipPersist = true;
    } else if (arg === "--skip-images") {
      options.skipImages = true;
    }
  }

  return options;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const site = options.site ?? "hm";

  logger.info(`Available sites: ${listSiteKeys().join(", ")}`);
  assertScrapingConfig();

  const needsDb = !options.skipPersist;
  if (needsDb) {
    await connectDatabase();
  }

  try {
    const summary = await runScrape(options);

    // Structured JSON output at runtime (dataset hand-off for ML phase).
    logger.info("===== SCRAPE SUMMARY =====");
    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify(
        {
          site: summary.site,
          startedAt: summary.startedAt,
          finishedAt: summary.finishedAt,
          pagesFetched: summary.pagesFetched,
          productsFound: summary.productsFound,
          productsPersisted: summary.productsPersisted,
          imagesDownloaded: summary.imagesDownloaded,
          failures: summary.failures,
          products: summary.products,
        },
        null,
        2
      )
    );
  } catch (error) {
    logger.error(
      `Scrape failed for site "${site}".`,
      error instanceof Error ? error.stack : error
    );
    process.exitCode = 1;
  } finally {
    if (needsDb) {
      await disconnectDatabase();
    }
  }
}

main().catch((error) => {
  logger.error("Fatal error in scraper entry point.", error);
  process.exit(1);
});
