# Lookie Fashion Scraper

Production-ready **Node.js + TypeScript** data-collection pipeline for Lookie.
It scrapes e-commerce product data via **ScrapingBee**, downloads product
images locally, and persists a clean, structured dataset into **MongoDB** —
ready for the next ML phase (CLIP embeddings + FAISS).

> **MVP scope:** only **H&M** is implemented. The architecture is designed so
> adding Zara / Trendyol is a single new file (a `SiteProfile`).

---

## Architecture

```
src/
  index.ts                 # CLI entry point + JSON output
  types.ts                 # Shared domain types (RawProduct, SiteProfile, ...)
  config/
    env.ts                 # Typed env config
  scraper/
    pageFetcher.ts         # ScrapingBee transport: rate limiting + retries
    scraperService.ts      # Orchestration: fetch -> parse -> download -> persist + pagination
  parser/
    productParser.ts       # Generic helpers (price/srcset/url parsing)
    sites/
      hm.ts                # H&M selectors + parse + pagination (ISOLATED)
      index.ts             # Site registry (add new retailers here)
  downloader/
    imageDownloader.ts     # Image download + dedup -> data/images/{category}/
  db/
    dbConnection.ts        # MongoDB connection lifecycle
    productModel.ts        # Product schema (indexes on productId + category)
    productRepository.ts   # All DB read/write access (isolated from scraping)
  utils/
    logger.ts              # Leveled logging + live progress
    retry.ts               # Exponential backoff retry (>= 3 attempts)
    hash.ts                # Stable ids + content hashing (dedup)
```

Each module has a single responsibility. Scraping logic is fully isolated from
database logic, and all site-specific knowledge lives under `parser/sites/`.

---

## Setup

```bash
cd backend/scraper
npm install
cp .env.example .env   # then fill in SCRAPINGBEE_API_KEY
```

Make sure MongoDB is running (defaults to the shared `lookieDB`).

---

## Usage

```bash
# Scrape all H&M MVP categories
npm run scrape:hm

# Scrape specific categories, limited pages
npx ts-node src/index.ts --site=hm --categories=shirt,jacket --maxPages=3

# Dry run: no DB writes, no image downloads (parse + JSON only)
npx ts-node src/index.ts --site=hm --skip-persist --skip-images

# Compile to JS and run from dist/
npm run build && npm start
```

### CLI flags

| Flag             | Description                                  |
| ---------------- | -------------------------------------------- |
| `--site=`        | Site key to scrape (default `hm`)            |
| `--categories=`  | Comma-separated category slugs to limit to   |
| `--maxPages=`    | Max pages per category (overrides env)       |
| `--skip-persist` | Skip MongoDB persistence                     |
| `--skip-images`  | Skip image downloads                         |

---

## Output

- **Console:** real-time progress (`pages`, `new products`, `images`, `failures`).
- **Runtime JSON:** a structured product array printed at the end (the dataset
  hand-off).
- **Disk:** images saved to `data/images/{category}/{productId}.{ext}`.
- **MongoDB:** `ScrapedProduct` collection (upserted by `productId`).

### Product schema

| Field            | Type            | Notes                          |
| ---------------- | --------------- | ------------------------------ |
| `productId`      | string (unique) | `hm-<articleCode>` indexed     |
| `title`          | string          |                                |
| `imageUrl`       | string          | highest-resolution available   |
| `localImagePath` | string \| null  | path on disk                   |
| `price`          | number \| null  |                                |
| `currency`       | string          |                                |
| `category`       | string          | indexed                        |
| `brand`          | string \| null  |                                |
| `source`         | string          | e.g. `hm`                      |
| `sourceUrl`      | string          | detail page URL                |
| `imageHash`      | string \| null  | SHA-256 for content dedup      |
| `createdAt`      | Date            | auto (timestamps)              |

---

## Adding a new retailer (e.g. Zara)

1. Create `src/parser/sites/zara.ts` exporting a `SiteProfile` (selectors,
   category targets, `parse`, `buildPageUrl`).
2. Register it in `src/parser/sites/index.ts`.

No changes to the fetcher, downloader, DB, or orchestration code are required.

---

## Resilience & scalability

- **Rate limiting:** configurable delay between requests (`SCRAPE_RATE_LIMIT_MS`).
- **Retries:** exponential backoff + jitter, ≥ 3 attempts (`SCRAPE_MAX_RETRIES`).
- **Pagination:** auto-advances pages and stops when no new products appear.
- **Dedup:** URL/path-level (existing files) + content-level (SHA-256 hashing).
- **No silent failures:** failures are logged and counted in the summary.
- **Strict TypeScript:** `strict`, `noImplicitAny`, `noUnusedLocals`, etc.
