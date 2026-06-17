import { CategoryTarget, RawProduct, SiteProfile } from "../../types";
import { buildProductId } from "../../utils/hash";
import { normalizeText } from "../productParser";

/**
 * ASOS site profile.
 *
 * ASOS category (PLP) pages embed the product grid as a plain JSON
 * `"products":[ ... ]` array in the page HTML. We bracket-match and parse that
 * array (robust against ASOS's frequently-changing markup). Rich in brands
 * (Nike, adidas, Topman, COLLUSION, ...), which adds great catalog diversity.
 */

const BASE_URL = "https://www.asos.com";
const IMAGE_BASE = "https://"; // image field is already a host-relative URL
const CURRENCY = "USD";

/** Bracket-matched extraction of a JSON array value by key from raw HTML. */
function extractJsonArray(html: string, key: string): string | null {
  const marker = `"${key}":[`;
  const start = html.indexOf(marker);
  if (start < 0) return null;
  const arrStart = start + marker.length - 1; // points at '['
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = arrStart; i < html.length; i += 1) {
    const ch = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "[") depth += 1;
    else if (ch === "]") {
      depth -= 1;
      if (depth === 0) return html.slice(arrStart, i + 1);
    }
  }
  return null;
}

interface AsosProduct {
  id?: number | string;
  url?: string;
  price?: number;
  name?: string;
  description?: string;
  image?: string;
  brandName?: string;
}

function parse(html: string, target: CategoryTarget): RawProduct[] {
  const arrStr = extractJsonArray(html, "products");
  if (!arrStr) return [];

  let items: AsosProduct[];
  try {
    items = JSON.parse(arrStr);
  } catch {
    // ASOS sometimes emits invalid JSON escapes in product names
    // (e.g. "Air Force 1 \'07"). Strip stray backslashes before valid escapes.
    try {
      const cleaned = arrStr.replace(/\\(?!["\\/bfnrtu])/g, "");
      items = JSON.parse(cleaned);
    } catch {
      return [];
    }
  }

  const products: RawProduct[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (!item || !item.url || !item.image) continue;

    const sourceUrl = `${BASE_URL}/${String(item.url).replace(/^\//, "")}`;
    // ASOS media URLs are host-relative; request a 640px rendition.
    const imageUrl = `${IMAGE_BASE}${item.image}?$n_640w$`;
    const title = normalizeText(item.name || item.description) || "Untitled product";
    const price = typeof item.price === "number" ? item.price : null;

    const productId = buildProductId("asos", item.id != null ? String(item.id) : null, sourceUrl);
    if (seen.has(productId)) continue;
    seen.add(productId);

    products.push({
      productId,
      title,
      imageUrl,
      price,
      currency: CURRENCY,
      category: target.category,
      sourceUrl,
      brand: normalizeText(item.brandName) || null,
      source: "asos",
      gender: target.gender || "men",
    });
  }
  return products;
}

/** ASOS PLP pagination uses a 1-based `page` query param. */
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

function cat(slug: string, cid: number): string {
  return `${BASE_URL}/us/men/${slug}/cat/?cid=${cid}`;
}

function catW(slug: string, cid: number): string {
  return `${BASE_URL}/us/women/${slug}/cat/?cid=${cid}`;
}

export const asosProfile: SiteProfile = {
  key: "asos",
  label: "ASOS",
  defaultBrand: null,
  requiresJsRendering: true,
  // Real ASOS men category ids (harvested from the site navigation).
  categories: [
    { category: "tshirt", url: cat("t-shirts-vests", 7616) },
    { category: "shirt", url: cat("shirts", 3602) },
    { category: "hoodie", url: cat("hoodies-sweatshirts", 5668) },
    { category: "knitwear", url: cat("jumpers-cardigans", 7617) },
    { category: "jacket", url: cat("jackets-coats", 3606) },
    { category: "jeans", url: cat("jeans", 4208) },
    { category: "pants", url: cat("trousers-chinos", 4910) },
    { category: "shorts", url: cat("shorts", 7078) },
    { category: "polo", url: cat("polo-shirts", 4616) },
    { category: "shoes", url: cat("shoes-boots-sneakers", 4209) },
  ],
  parse,
  buildPageUrl,
};

/** ASOS Women — same parser, women category ids. */
export const asosWomenProfile: SiteProfile = {
  key: "asosw",
  label: "ASOS Women",
  defaultBrand: null,
  requiresJsRendering: true,
  categories: [
    { category: "dress", gender: "women", url: catW("dresses", 8799) },
    { category: "tshirt", gender: "women", url: catW("tops", 4169) },
    { category: "shirt", gender: "women", url: catW("shirts-blouses", 15200) },
    { category: "skirt", gender: "women", url: catW("skirts", 2639) },
    { category: "knitwear", gender: "women", url: catW("jumpers-cardigans", 2637) },
    { category: "jeans", gender: "women", url: catW("jeans", 3630) },
    { category: "jacket", gender: "women", url: catW("coats-jackets", 2641) },
    { category: "hoodie", gender: "women", url: catW("hoodies-sweatshirts", 11321) },
    { category: "pants", gender: "women", url: catW("trousers-leggings", 2640) },
    { category: "shorts", gender: "women", url: catW("shorts", 9263) },
    { category: "shoes", gender: "women", url: catW("shoes", 6992) },
  ],
  parse,
  buildPageUrl,
};
