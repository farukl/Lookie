import mongoose, { Schema, Document, Model } from "mongoose";

/**
 * Scraped product document. This is the raw dataset feeding the ML embedding
 * phase (CLIP + FAISS). Intentionally separate from the app's `ClothingItem`
 * model, which stores AI-enriched/indexed items.
 */
export interface ProductDocument extends Document {
  productId: string;
  title: string;
  imageUrl: string;
  localImagePath: string | null;
  price: number | null;
  currency: string;
  category: string;
  gender: string;
  brand: string | null;
  source: string;
  sourceUrl: string;
  imageHash: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<ProductDocument>(
  {
    productId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true },
    imageUrl: { type: String, required: true },
    localImagePath: { type: String, default: null },
    price: { type: Number, default: null },
    currency: { type: String, default: "TRY" },
    category: { type: String, required: true, index: true },
    gender: { type: String, default: "men", index: true },
    brand: { type: String, default: null },
    source: { type: String, default: "hm", index: true },
    sourceUrl: { type: String, required: true },
    // Stored for content-based image deduplication across runs.
    imageHash: { type: String, default: null, index: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Compound index for fast category-scoped lookups during dataset prep.
productSchema.index({ category: 1, source: 1 });

export const ProductModel: Model<ProductDocument> =
  (mongoose.models.ScrapedProduct as Model<ProductDocument>) ||
  mongoose.model<ProductDocument>("ScrapedProduct", productSchema);
