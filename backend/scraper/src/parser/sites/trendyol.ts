import * as cheerio from "cheerio";
import { CategoryTarget, RawProduct, SiteProfile } from "../../types";
import { buildProductId } from "../../utils/hash";
import {
  normalizeText,
  parsePrice,
  toAbsoluteUrl,
} from "../productParser";

/**
 * Trendyol site profile.
 *
 * Trendyol category/search pages embed a JSON-LD `ItemList` of products
 * (name, url, image, sku, brand, offers.price). Parsing that is the most
 * robust approach. We use search URLs (`/sr?q=...`) as category entry points
 * so we never depend on guessing Trendyol's internal category ids.
 */

const BASE_URL = "https://www.trendyol.com";
const CURRENCY = "TRY";

interface LdOffer {
  price?: number | string;
  priceCurrency?: string;
}

function firstOffer(offers: unknown): LdOffer {
  if (Array.isArray(offers)) return (offers[0] as LdOffer) || {};
  if (offers && typeof offers === "object") return offers as LdOffer;
  return {};
}

function parse(html: string, target: CategoryTarget): RawProduct[] {
  const $ = cheerio.load(html);
  const products: RawProduct[] = [];
  const seen = new Set<string>();

  $('script[type="application/ld+json"]').each((_, el) => {
    let data: any;
    try {
      data = JSON.parse($(el).contents().text());
    } catch {
      return;
    }
    const blocks = Array.isArray(data) ? data : [data];
    for (const block of blocks) {
      if (!block || block["@type"] !== "ItemList" || !Array.isArray(block.itemListElement)) {
        continue;
      }
      for (const li of block.itemListElement) {
        const item = li?.item || li;
        if (!item || item["@type"] !== "Product") continue;

        const sourceUrl = toAbsoluteUrl(item.url, BASE_URL);
        const image = Array.isArray(item.image) ? item.image[0] : item.image;
        const imageUrl = toAbsoluteUrl(image, BASE_URL);
        if (!sourceUrl || !imageUrl) continue;

        const offer = firstOffer(item.offers);
        const price =
          typeof offer.price === "number"
            ? offer.price
            : parsePrice(String(offer.price ?? ""));
        const brand =
          item.brand && typeof item.brand === "object"
            ? normalizeText(item.brand.name)
            : normalizeText(item.brand);

        const productId = buildProductId("trendyol", item.sku, sourceUrl);
        if (seen.has(productId)) continue;
        seen.add(productId);

        products.push({
          productId,
          title: normalizeText(item.name) || "Untitled product",
          imageUrl,
          price,
          currency: offer.priceCurrency || CURRENCY,
          category: target.category,
          sourceUrl,
          brand: brand || null,
          source: "trendyol",
          gender: target.gender || "men",
        });
      }
    }
  });

  return products;
}

/** Trendyol search pagination uses the `pi` (page index) query param. */
function buildPageUrl(target: CategoryTarget, page: number): string | null {
  if (page <= 1) return target.url;
  try {
    const url = new URL(target.url);
    url.searchParams.set("pi", String(page));
    return url.toString();
  } catch {
    return null;
  }
}

export const trendyolProfile: SiteProfile = {
  key: "trendyol",
  label: "Trendyol",
  defaultBrand: null,
  requiresJsRendering: true,
  // Real Trendyol men's category pages (harvested from the category tree).
  // Each renders a JSON-LD ItemList of products.
  categories: [
    { category: "tshirt", url: `${BASE_URL}/erkek-t-shirt-x-g2-c73` },
    { category: "hoodie", url: `${BASE_URL}/erkek-sweatshirt-x-g2-c1179` },
    { category: "jacket", url: `${BASE_URL}/erkek-ceket-x-g2-c1030` },
    { category: "knitwear", url: `${BASE_URL}/erkek-kazak-hirka-x-g2-c101482` },
    { category: "jeans", url: `${BASE_URL}/erkek-jean-x-g2-c120` },
    { category: "shoes", url: `${BASE_URL}/erkek-ayakkabi-x-g2-c114` },
  ],
  parse,
  buildPageUrl,
};
