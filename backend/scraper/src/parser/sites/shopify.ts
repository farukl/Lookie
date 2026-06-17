import { CategoryTarget, RawProduct, SiteProfile } from "../../types";
import { buildProductId } from "../../utils/hash";
import { normalizeText, parsePrice } from "../productParser";

/**
 * Generic Shopify site profile factory.
 *
 * Any Shopify store exposes an open `/products.json` endpoint (clean JSON, no
 * bot protection), so we fetch it directly (no provider credits). Each product
 * is classified into our canonical category from its product_type/title, so a
 * single feed populates all relevant categories.
 */

export interface ShopifyStoreConfig {
  key: string; // e.g. "represent"
  label: string; // e.g. "Represent"
  baseUrl: string; // e.g. "https://www.representclo.com"
  currency: string; // e.g. "USD"
  gender?: string; // "men" | "women"; default "men"
  perPage?: number; // default 250
}

/** Maps a Shopify product_type/title to our canonical category, or null to skip. */
// Order matters: more specific / higher-priority rules first. "jacket" wins
// over "denim"/"short" (a denim jacket is a jacket); "polo"/"tshirt" win over
// "shirt" ("polo shirt"/"t-shirt"); "hoodie" wins over "shirt" ("sweatshirt").
const CATEGORY_RULES: Array<{ category: string; keywords: string[] }> = [
  { category: "hoodie", keywords: ["hoodie", "hooded", "sweatshirt", "fleece"] },
  { category: "polo", keywords: ["polo"] },
  { category: "tshirt", keywords: ["t-shirt", "tshirt", "tee", "t shirts", "tank"] },
  { category: "jacket", keywords: ["outerwear", "jacket", "coat", "parka", "puffer", "blazer", "blouson", "bomber", "windbreaker", "anorak"] },
  { category: "knitwear", keywords: ["sweater", "knit", "cardigan", "jumper"] },
  { category: "jeans", keywords: ["denim", "jean"] },
  { category: "shorts", keywords: ["short"] },
  { category: "skirt", keywords: ["skirt"] },
  { category: "pants", keywords: ["pant", "trouser", "chino", "bottom", "jogger", "sweatpant", "cargo", "legging"] },
  { category: "shirt", keywords: ["shirt", "woven", "button", "blouse"] },
  // "dress" after shirt/pants so "dress shirt"/"dress pants" resolve correctly.
  { category: "dress", keywords: ["dress", "gown", "frock"] },
  { category: "shoes", keywords: ["footwear", "sneaker", "shoe", "boot", "trainer", "loafer", "heel"] },
];

// Non-apparel product_types/titles to skip (avoids e.g. Oakley "Eye Jacket"
// sunglasses being classified as a jacket).
const EXCLUDE_KEYWORDS = [
  "eyewear", "sunglass", "glasses", "goggle", "optical",
  "bag", "tote", "backpack", "wallet", "pouch", "luggage",
  "accessor", "fragrance", "cologne", "perfume", "candle", "incense",
  "hat", "cap", "beanie", "sock", "belt", "watch", "jewel", "ring", "necklace",
  "bracelet", "scarf", "glove", "underwear", "boxer", "brief", "tech", "phone",
  "home", "towel", "blanket", "mug", "bottle", "sticker", "keychain", "pin",
  "book", "vinyl", "toy", "skate", "ball", "equipment", "grooming", "body",
];

function classifyCategory(productType: string, title: string): string | null {
  const type = (productType || "").toLowerCase();
  const hay = `${productType} ${title}`.toLowerCase();

  // Skip non-apparel by product_type (most reliable signal).
  if (type && EXCLUDE_KEYWORDS.some((k) => type.includes(k))) {
    return null;
  }

  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((k) => hay.includes(k))) {
      return rule.category;
    }
  }
  return null;
}

export function createShopifyProfile(store: ShopifyStoreConfig): SiteProfile {
  const perPage = store.perPage || 250;
  const feedUrl = `${store.baseUrl}/products.json?limit=${perPage}`;

  function parse(html: string, _target: CategoryTarget): RawProduct[] {
    let data: any;
    try {
      data = JSON.parse(html);
    } catch {
      return [];
    }
    const items = Array.isArray(data?.products) ? data.products : [];
    const products: RawProduct[] = [];

    for (const item of items) {
      const productType = item?.product_type || "";
      const title = item?.title || "";
      const category = classifyCategory(productType, title);
      if (!category) continue; // skip accessories / non-apparel

      const image = Array.isArray(item.images) && item.images[0] ? item.images[0].src : null;
      const handle = item.handle;
      if (!image || !handle) continue;

      const variant = Array.isArray(item.variants) ? item.variants[0] : null;
      const price = variant ? parsePrice(String(variant.price)) : null;
      const sourceUrl = `${store.baseUrl}/products/${handle}`;

      products.push({
        productId: buildProductId(store.key, item.id != null ? String(item.id) : null, sourceUrl),
        title: normalizeText(title) || "Untitled product",
        imageUrl: image,
        price,
        currency: store.currency,
        category,
        sourceUrl,
        brand: normalizeText(item.vendor) || store.label,
        source: store.key,
        gender: store.gender || "men",
      });
    }
    return products;
  }

  function buildPageUrl(target: CategoryTarget, page: number): string | null {
    if (page <= 1) return target.url;
    try {
      const url = new URL(target.url);
      url.searchParams.set("page", String(page));
      return url.toString();
    } catch {
      return null;
    }
  }

  return {
    key: store.key,
    label: store.label,
    defaultBrand: null,
    requiresJsRendering: false,
    directFetch: true, // open endpoint, no provider needed
    // Single feed entry; products are classified into categories per-item.
    categories: [{ category: "all", url: feedUrl }],
    parse,
    buildPageUrl,
  };
}

/** Represent — premium streetwear (Shopify). ~1.3k products, clean categories. */
export const representProfile = createShopifyProfile({
  key: "represent",
  label: "Represent",
  baseUrl: "https://www.representclo.com",
  currency: "USD",
});

/** Kith — streetwear (Shopify). ~2k products incl. sneakers. */
export const kithProfile = createShopifyProfile({
  key: "kith",
  label: "Kith",
  baseUrl: "https://kith.com",
  currency: "USD",
});

/** Taylor Stitch — menswear (Shopify). ~2k products. */
export const taylorStitchProfile = createShopifyProfile({
  key: "taylorstitch",
  label: "Taylor Stitch",
  baseUrl: "https://www.taylorstitch.com",
  currency: "USD",
});

/** UNTUCKit — men's shirts-focused (Shopify). */
export const untuckitProfile = createShopifyProfile({
  key: "untuckit",
  label: "UNTUCKit",
  baseUrl: "https://www.untuckit.com",
  currency: "USD",
});

/** Stüssy — streetwear (Shopify). */
export const stussyProfile = createShopifyProfile({
  key: "stussy",
  label: "Stussy",
  baseUrl: "https://www.stussy.com",
  currency: "USD",
});

/** Outerknown — sustainable menswear (Shopify). */
export const outerknownProfile = createShopifyProfile({
  key: "outerknown",
  label: "Outerknown",
  baseUrl: "https://www.outerknown.com",
  currency: "USD",
});

/** Noah — NYC menswear (Shopify). */
export const noahProfile = createShopifyProfile({
  key: "noah",
  label: "Noah",
  baseUrl: "https://noahny.com",
  currency: "USD",
});

/* ---------------- Women's Shopify stores ---------------- */

/** Princess Polly — women's fast fashion (Shopify). */
export const princessPollyProfile = createShopifyProfile({
  key: "princesspolly",
  label: "Princess Polly",
  baseUrl: "https://us.princesspolly.com",
  currency: "USD",
  gender: "women",
});

/** MESHKI — women's (Shopify). */
export const meshkiProfile = createShopifyProfile({
  key: "meshki",
  label: "MESHKI",
  baseUrl: "https://meshki.us",
  currency: "USD",
  gender: "women",
});

/** Edikted — women's (Shopify). */
export const ediktedProfile = createShopifyProfile({
  key: "edikted",
  label: "Edikted",
  baseUrl: "https://edikted.com",
  currency: "USD",
  gender: "women",
});

/** Motel Rocks — women's (Shopify). */
export const motelProfile = createShopifyProfile({
  key: "motel",
  label: "Motel Rocks",
  baseUrl: "https://www.motelrocks.com",
  currency: "USD",
  gender: "women",
});
