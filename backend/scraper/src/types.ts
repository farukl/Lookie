/**
 * Shared domain types for the Lookie scraping pipeline.
 *
 * These types are intentionally decoupled from any specific website so that
 * adding a new source (Zara, Trendyol, ...) only requires a new SiteProfile.
 */

/** A single product as extracted from a page, before image download/persistence. */
export interface RawProduct {
  /** Stable, source-unique identifier (e.g. H&M article id). */
  productId: string;
  title: string;
  /** Highest-resolution image URL we could resolve. */
  imageUrl: string;
  /** Numeric price; null when it could not be parsed. */
  price: number | null;
  currency: string;
  /** Normalized category slug (shirt, jacket, pants, ...). */
  category: string;
  /** Absolute URL of the product detail page. */
  sourceUrl: string;
  brand: string | null;
  /** Source marketplace key (e.g. "hm"). */
  source: string;
  /** Target audience: "men" | "women" (| "unisex"). */
  gender: string;
}

/** A fully processed product, ready for persistence. */
export interface ProcessedProduct extends RawProduct {
  /** Absolute (or repo-relative) path to the downloaded image on disk. */
  localImagePath: string | null;
  /** SHA-256 of the downloaded image bytes (content dedup). */
  imageHash: string | null;
}

/** Describes one category page entry-point to scrape. */
export interface CategoryTarget {
  /** Normalized category slug used for folders + DB. */
  category: string;
  /** Listing/category page URL (page 1). */
  url: string;
  /** Target audience for this category; defaults to "men" when unset. */
  gender?: string;
}

/**
 * Per-site configuration. Encapsulates everything site-specific so the core
 * pipeline stays generic. Adding a new retailer = adding one SiteProfile.
 */
export interface SiteProfile {
  /** Unique key, e.g. "hm". */
  key: string;
  /** Human-readable label, e.g. "H&M". */
  label: string;
  /** Default brand applied when a product card has no explicit brand. */
  defaultBrand: string | null;
  /** Category pages to crawl. */
  categories: CategoryTarget[];
  /** Whether this site needs JS rendering by default. */
  requiresJsRendering: boolean;
  /**
   * When true, fetch the URL directly (plain HTTP, no scraping provider /
   * credits). Used for open endpoints like Shopify's /products.json.
   */
  directFetch?: boolean;
  /**
   * Parse a fully-loaded HTML document into raw products.
   * Implemented per-site to keep selectors isolated and maintainable.
   */
  parse: (html: string, target: CategoryTarget) => RawProduct[];
  /**
   * Build the URL for a given 1-based page number of a category.
   * Returning null means "no further pages" (used to stop pagination).
   */
  buildPageUrl: (target: CategoryTarget, page: number) => string | null;
}

export interface ScrapeSummary {
  site: string;
  startedAt: string;
  finishedAt: string;
  pagesFetched: number;
  productsFound: number;
  productsPersisted: number;
  imagesDownloaded: number;
  failures: number;
  products: ProcessedProduct[];
}
