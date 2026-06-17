import { ProductModel } from "./productModel";
import { ProcessedProduct } from "../types";

/**
 * Single responsibility: all read/write access to the scraped products
 * collection. Keeps Mongoose details out of the scraping/orchestration code.
 */

export interface UpsertResult {
  persisted: number;
  failures: number;
}

/** Upserts a batch of products by productId (idempotent across runs). */
export async function upsertProducts(
  products: ProcessedProduct[]
): Promise<UpsertResult> {
  let persisted = 0;
  let failures = 0;

  for (const product of products) {
    try {
      await ProductModel.updateOne(
        { productId: product.productId },
        {
          $set: {
            title: product.title,
            imageUrl: product.imageUrl,
            localImagePath: product.localImagePath,
            price: product.price,
            currency: product.currency,
            category: product.category,
            gender: product.gender,
            brand: product.brand,
            source: product.source,
            sourceUrl: product.sourceUrl,
            imageHash: product.imageHash,
          },
        },
        { upsert: true }
      );
      persisted += 1;
    } catch {
      failures += 1;
    }
  }

  return { persisted, failures };
}

/** Returns true if a product with the given id already exists. */
export async function productExists(productId: string): Promise<boolean> {
  const found = await ProductModel.exists({ productId });
  return found !== null;
}
