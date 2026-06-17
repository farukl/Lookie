const mongoose = require("mongoose");

/**
 * Read-side model for the products written by the Phase 1 scraper
 * (backend/scraper -> mongoose "ScrapedProduct" -> collection "scrapedproducts").
 *
 * Declared here so the Node API can enrich visual-search results without
 * depending on the TypeScript scraper package. The collection name is pinned
 * explicitly to stay in sync with the scraper regardless of pluralization.
 */
const scrapedProductSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, unique: true, index: true },
    title: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    localImagePath: { type: String, default: null },
    price: { type: Number, default: null },
    currency: { type: String, default: "TRY" },
    category: { type: String, default: "unknown", index: true },
    gender: { type: String, default: "men", index: true },
    brand: { type: String, default: null },
    source: { type: String, default: "hm" },
    sourceUrl: { type: String, default: "" },
  },
  {
    timestamps: true,
    versionKey: false,
    // Permit additional fields written by the scraper (e.g. embedding ref).
    strict: false,
  }
);

module.exports =
  mongoose.models.ScrapedProduct ||
  mongoose.model("ScrapedProduct", scrapedProductSchema, "scrapedproducts");
