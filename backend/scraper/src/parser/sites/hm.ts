import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import { CategoryTarget, RawProduct, SiteProfile } from "../../types";
import { buildProductId } from "../../utils/hash";
import { logger } from "../../utils/logger";
import {
  normalizeText,
  parsePrice,
  pickHighestResFromSrcset,
  toAbsoluteUrl,
} from "../productParser";

/**
 * H&M site profile.
 *
 * All H&M-specific knowledge is contained here: the category entry points,
 * the DOM selectors, and how pagination URLs are built. Updating H&M when its
 * markup changes means editing ONLY this file.
 */

const BASE_URL = "https://www2.hm.com";
const CURRENCY = "USD";

/**
 * Centralized, isolated selectors. Multiple candidates per field provide
 * resilience to A/B markup variations. Tune these here when H&M changes.
 */
const HM_SELECTORS = {
  // A product card on a category/listing page.
  productCard: [
    "li.product-item",
    "article[data-articlecode]",
    "ul.products-listing > li",
    "[data-testid='product-item']",
  ],
  title: [
    "h3.item-heading",
    ".item-heading a",
    "a.link",
    "[data-testid='product-title']",
    "h2",
    "h3",
  ],
  link: ["a.item-link", "a.link", "a[href*='/productpage']", "a[href]"],
  image: ["img"],
  price: [
    "span.price.regular",
    ".item-price .price",
    ".price",
    "[data-testid='product-price']",
  ],
  /** Attributes that may carry the native article code. */
  articleCodeAttrs: ["data-articlecode", "data-pid", "data-product-id"],
} as const;

/** Tries a list of selectors and returns the first matching element's text. */
function firstText(scope: cheerio.Cheerio<AnyNode>, selectors: readonly string[]): string {
  for (const selector of selectors) {
    const el = scope.find(selector).first();
    if (el.length > 0) {
      const text = normalizeText(el.text());
      if (text) {
        return text;
      }
    }
  }
  return "";
}

/** Resolves the highest-resolution image URL from a card. */
function extractImageUrl(card: cheerio.Cheerio<AnyNode>): string | null {
  const img = card.find("img").first();
  if (img.length === 0) {
    return null;
  }
  // Prefer srcset (multiple resolutions), then lazy-load attrs, then src.
  const fromSrcset =
    pickHighestResFromSrcset(img.attr("srcset")) ||
    pickHighestResFromSrcset(img.attr("data-srcset"));
  const candidate =
    fromSrcset ||
    img.attr("data-src") ||
    img.attr("data-original") ||
    img.attr("src") ||
    null;
  return toAbsoluteUrl(candidate, BASE_URL);
}

/** Resolves the detail page URL from a card. */
function extractProductUrl(card: cheerio.Cheerio<AnyNode>): string | null {
  for (const selector of HM_SELECTORS.link) {
    const href = card.find(selector).first().attr("href");
    const abs = toAbsoluteUrl(href, BASE_URL);
    if (abs) {
      return abs;
    }
  }
  return null;
}

/** Resolves the native H&M article code from attributes or the URL. */
function extractArticleCode(
  card: cheerio.Cheerio<AnyNode>,
  productUrl: string | null
): string | null {
  for (const attr of HM_SELECTORS.articleCodeAttrs) {
    const value = card.attr(attr) || card.find(`[${attr}]`).first().attr(attr);
    if (value) {
      return value.trim();
    }
  }
  // H&M product URLs end with productpage.<code>.html
  if (productUrl) {
    const match = productUrl.match(/productpage\.(\d+)\.html/);
    if (match) {
      return match[1];
    }
  }
  return null;
}

function parseCards(html: string, target: CategoryTarget): RawProduct[] {
  const $ = cheerio.load(html);
  const products: RawProduct[] = [];

  // Build a combined selector from all candidates.
  const cardSelector = HM_SELECTORS.productCard.join(", ");
  const cards = $(cardSelector);

  cards.each((_, element) => {
    const card = $(element);

    const productUrl = extractProductUrl(card);
    const imageUrl = extractImageUrl(card);
    const title = firstText(card, HM_SELECTORS.title);

    // A valid product card needs at least an image and a detail URL.
    if (!productUrl || !imageUrl) {
      return;
    }

    const priceText = firstText(card, HM_SELECTORS.price);
    const articleCode = extractArticleCode(card, productUrl);

    products.push({
      productId: buildProductId("hm", articleCode, productUrl),
      title: title || "Untitled H&M product",
      imageUrl,
      price: parsePrice(priceText),
      currency: CURRENCY,
      category: target.category,
      sourceUrl: productUrl,
      brand: "H&M",
      source: "hm",
      gender: target.gender || "men",
    });
  });

  return products;
}

/**
 * Fallback: extract products from embedded JSON-LD `ItemList`/`Product` blocks.
 * H&M (like many shops) ships structured data that survives markup changes.
 */
function parseJsonLd(html: string, target: CategoryTarget): RawProduct[] {
  const $ = cheerio.load(html);
  const products: RawProduct[] = [];

  $('script[type="application/ld+json"]').each((_, element) => {
    const raw = $(element).contents().text();
    if (!raw) {
      return;
    }
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }

    const items = collectProductNodes(data);
    for (const item of items) {
      const sourceUrl = toAbsoluteUrl(item.url, BASE_URL);
      const imageUrl = toAbsoluteUrl(item.image, BASE_URL);
      if (!sourceUrl || !imageUrl) {
        continue;
      }
      products.push({
        productId: buildProductId("hm", item.sku, sourceUrl),
        title: normalizeText(item.name) || "Untitled H&M product",
        imageUrl,
        price: item.price,
        currency: item.currency || CURRENCY,
        category: target.category,
        sourceUrl,
        brand: item.brand || "H&M",
        source: "hm",
        gender: target.gender || "men",
      });
    }
  });

  return products;
}

interface JsonLdProduct {
  name?: string;
  sku?: string;
  url?: string;
  image?: string;
  price: number | null;
  currency?: string;
  brand?: string;
}

/** Walks arbitrary JSON-LD and pulls out anything that looks like a Product. */
function collectProductNodes(data: unknown): JsonLdProduct[] {
  const results: JsonLdProduct[] = [];

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!node || typeof node !== "object") {
      return;
    }
    const obj = node as Record<string, unknown>;
    const type = obj["@type"];
    const isProduct =
      type === "Product" || (Array.isArray(type) && type.includes("Product"));

    if (isProduct) {
      const offers = obj.offers as Record<string, unknown> | undefined;
      const image = Array.isArray(obj.image)
        ? (obj.image[0] as string)
        : (obj.image as string | undefined);
      const brand =
        typeof obj.brand === "object" && obj.brand !== null
          ? ((obj.brand as Record<string, unknown>).name as string)
          : (obj.brand as string | undefined);

      results.push({
        name: obj.name as string | undefined,
        sku: (obj.sku as string | undefined) ?? (obj.productID as string | undefined),
        url: obj.url as string | undefined,
        image,
        price: offers?.price ? parsePrice(String(offers.price)) : null,
        currency: offers?.priceCurrency as string | undefined,
        brand,
      });
    }

    // Recurse into nested structures (e.g. ItemList itemListElement).
    for (const value of Object.values(obj)) {
      if (value && typeof value === "object") {
        visit(value);
      }
    }
  };

  visit(data);
  return results;
}

const CURRENCY_BY_SYMBOL: Record<string, string> = {
  $: "USD",
  "€": "EUR",
  "£": "GBP",
  "₺": "TRY",
};

/**
 * Primary parser: H&M ships the full product list as Next.js data in the
 * `#__NEXT_DATA__` script. This is the most robust source (survives the site's
 * obfuscated CSS class names) and carries prices, ids, titles and images.
 */
function parseNextData(html: string, target: CategoryTarget): RawProduct[] {
  const $ = cheerio.load(html);
  const raw = $("script#__NEXT_DATA__").first().contents().text();
  if (!raw) {
    return [];
  }

  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }

  const hits =
    data?.props?.pageProps?.plpProps?.productListingSectionProps
      ?.productListingData?.hits;
  if (!Array.isArray(hits)) {
    return [];
  }

  const products: RawProduct[] = [];
  for (const hit of hits) {
    const sourceUrl = toAbsoluteUrl(hit?.pdpUrl, BASE_URL);
    const imageUrl = toAbsoluteUrl(
      hit?.imageProductSrc || hit?.imageModelSrc,
      BASE_URL
    );
    if (!sourceUrl || !imageUrl) {
      continue;
    }

    const priceEntry = Array.isArray(hit?.prices) ? hit.prices[0] : null;
    const price =
      typeof priceEntry?.price === "number"
        ? priceEntry.price
        : parsePrice(hit?.regularPrice);
    const currency = CURRENCY_BY_SYMBOL[hit?.priceSymbol] || CURRENCY;

    products.push({
      productId: buildProductId("hm", hit?.articleCode, sourceUrl),
      title: normalizeText(hit?.title) || "Untitled H&M product",
      imageUrl,
      price,
      currency,
      category: target.category,
      sourceUrl,
      brand: normalizeText(hit?.brandName) || "H&M",
      source: "hm",
      gender: target.gender || "men",
    });
  }
  return products;
}

function parse(html: string, target: CategoryTarget): RawProduct[] {
  // 1) Most robust: structured Next.js data.
  const fromNext = parseNextData(html, target);
  if (fromNext.length > 0) {
    return dedupeByProductId(fromNext);
  }

  // 2) DOM product cards (article[data-articlecode] etc.).
  const fromCards = parseCards(html, target);
  if (fromCards.length > 0) {
    return dedupeByProductId(fromCards);
  }

  // 3) JSON-LD fallback.
  logger.debug("[hm] Next data + cards empty; falling back to JSON-LD.");
  const fromJsonLd = parseJsonLd(html, target);
  return dedupeByProductId(fromJsonLd);
}

/** Removes duplicate productIds within a single page. */
function dedupeByProductId(products: RawProduct[]): RawProduct[] {
  const seen = new Set<string>();
  const unique: RawProduct[] = [];
  for (const product of products) {
    if (seen.has(product.productId)) {
      continue;
    }
    seen.add(product.productId);
    unique.push(product);
  }
  return unique;
}

/**
 * H&M paginates category pages with a `page` query parameter. Page 1 is the
 * bare category URL. Returns null past maxPages handled by the caller.
 */
function buildPageUrl(target: CategoryTarget, page: number): string | null {
  if (page <= 1) {
    return target.url;
  }
  try {
    const url = new URL(target.url);
    url.searchParams.set("page", String(page));
    return url.toString();
  } catch {
    return null;
  }
}

export const hmProfile: SiteProfile = {
  key: "hm",
  label: "H&M",
  defaultBrand: "H&M",
  requiresJsRendering: true,
  // H&M men's category entry points (10 product types).
  categories: [
    { category: "tshirt", url: `${BASE_URL}/en_us/men/products/t-shirts-tank-tops.html` },
    { category: "shirt", url: `${BASE_URL}/en_us/men/products/shirts.html` },
    { category: "hoodie", url: `${BASE_URL}/en_us/men/products/hoodies-sweatshirts.html` },
    { category: "knitwear", url: `${BASE_URL}/en_us/men/products/cardigans-sweaters.html` },
    { category: "jacket", url: `${BASE_URL}/en_us/men/products/jackets-coats.html` },
    { category: "blazer", url: `${BASE_URL}/en_us/men/products/blazers-suits.html` },
    { category: "jeans", url: `${BASE_URL}/en_us/men/products/jeans.html` },
    { category: "pants", url: `${BASE_URL}/en_us/men/products/pants.html` },
    { category: "shorts", url: `${BASE_URL}/en_us/men/products/shorts.html` },
    { category: "shoes", url: `${BASE_URL}/en_us/men/products/shoes.html` },
  ],
  parse,
  buildPageUrl,
};

/** H&M Women — same parser, women category pages. */
export const hmWomenProfile: SiteProfile = {
  key: "hmw",
  label: "H&M Women",
  defaultBrand: "H&M",
  requiresJsRendering: true,
  categories: [
    { category: "dress", gender: "women", url: `${BASE_URL}/en_us/women/products/dresses.html` },
    { category: "tshirt", gender: "women", url: `${BASE_URL}/en_us/women/products/tops.html` },
    { category: "shirt", gender: "women", url: `${BASE_URL}/en_us/women/products/shirts-blouses.html` },
    { category: "knitwear", gender: "women", url: `${BASE_URL}/en_us/women/products/cardigans-sweaters.html` },
    { category: "hoodie", gender: "women", url: `${BASE_URL}/en_us/women/products/hoodies-sweatshirts.html` },
    { category: "jacket", gender: "women", url: `${BASE_URL}/en_us/women/products/jackets-coats.html` },
    { category: "jeans", gender: "women", url: `${BASE_URL}/en_us/women/products/jeans.html` },
    { category: "pants", gender: "women", url: `${BASE_URL}/en_us/women/products/pants.html` },
    { category: "shorts", gender: "women", url: `${BASE_URL}/en_us/women/products/shorts.html` },
    { category: "skirt", gender: "women", url: `${BASE_URL}/en_us/women/products/skirts.html` },
  ],
  parse,
  buildPageUrl,
};
