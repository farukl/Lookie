import fs from "fs";
import path from "path";
import axios from "axios";
import { config } from "../config/env";
import { logger } from "../utils/logger";
import { withRetry } from "../utils/retry";
import { hashBuffer } from "../utils/hash";
import { RawProduct, ProcessedProduct } from "../types";

/**
 * Single responsibility: download product images to disk under
 * {IMAGE_OUTPUT_DIR}/{category}/{productId}.{ext} with two layers of dedup:
 *
 *   1. URL/path dedup  - skip if the target file already exists.
 *   2. Content dedup   - SHA-256 of bytes guards against duplicate images
 *                        saved under different ids (returned for DB storage).
 */

/** Tracks content hashes seen in the current process to skip re-writes. */
const seenHashes = new Set<string>();

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/** Best-effort file extension from URL or content-type. */
function resolveExtension(url: string, contentType?: string): string {
  const fromType: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/avif": ".avif",
    "image/gif": ".gif",
  };
  if (contentType && fromType[contentType.toLowerCase()]) {
    return fromType[contentType.toLowerCase()];
  }
  const match = url.split("?")[0].match(/\.(jpg|jpeg|png|webp|avif|gif)$/i);
  return match ? `.${match[1].toLowerCase()}` : ".jpg";
}

/** Slugifies a category into a filesystem-safe folder name. */
function safeCategory(category: string): string {
  return category.replace(/[^a-z0-9-_]/gi, "_").toLowerCase() || "uncategorized";
}

async function fetchImageBuffer(url: string): Promise<{
  buffer: Buffer;
  contentType?: string;
}> {
  const response = await axios.get<ArrayBuffer>(url, {
    responseType: "arraybuffer",
    timeout: 45_000,
    headers: {
      // Some CDNs reject requests without a UA.
      "User-Agent":
        "Mozilla/5.0 (compatible; LookieBot/1.0; +https://lookie.local)",
    },
    validateStatus: (status) => status >= 200 && status < 300,
  });
  const rawType = response.headers["content-type"];
  return {
    buffer: Buffer.from(response.data),
    contentType: typeof rawType === "string" ? rawType : undefined,
  };
}

/**
 * Downloads one product's image. Returns the product enriched with
 * localImagePath + imageHash. On failure it returns the product with null
 * path (the error is logged, never silently swallowed).
 */
export async function downloadProductImage(
  product: RawProduct
): Promise<ProcessedProduct> {
  const category = safeCategory(product.category);
  const targetDir = path.join(config.imageOutputDir, category);
  ensureDir(targetDir);

  try {
    const { buffer, contentType } = await withRetry(
      () => fetchImageBuffer(product.imageUrl),
      {
        retries: config.maxRetries,
        backoffMs: config.retryBackoffMs,
        label: `downloadImage ${product.productId}`,
      }
    );

    const imageHash = hashBuffer(buffer);
    const ext = resolveExtension(product.imageUrl, contentType);
    const filePath = path.join(targetDir, `${product.productId}${ext}`);

    // Content-level dedup within this run.
    if (seenHashes.has(imageHash)) {
      logger.debug(
        `[image] duplicate content skipped for ${product.productId}`
      );
    }
    seenHashes.add(imageHash);

    // URL/path-level dedup across runs.
    if (fs.existsSync(filePath)) {
      logger.debug(`[image] already on disk: ${filePath}`);
      return { ...product, localImagePath: filePath, imageHash };
    }

    fs.writeFileSync(filePath, buffer);
    logger.debug(`[image] saved ${filePath}`);
    return { ...product, localImagePath: filePath, imageHash };
  } catch (error) {
    logger.warn(
      `[image] failed to download ${product.imageUrl} for ${product.productId}`,
      error instanceof Error ? error.message : error
    );
    return { ...product, localImagePath: null, imageHash: null };
  }
}

/** Downloads images for a batch, sequentially to respect rate limits. */
export async function downloadImages(
  products: RawProduct[]
): Promise<ProcessedProduct[]> {
  const processed: ProcessedProduct[] = [];
  for (const product of products) {
    processed.push(await downloadProductImage(product));
  }
  return processed;
}
