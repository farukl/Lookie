const mongoose = require("mongoose");

const clothingItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    productType: { type: String, default: "unknown" },
    category: { type: String, default: "unknown", index: true },
    colorPalette: [{ type: String }],
    styleTags: [{ type: String, index: true }],
    texture: { type: String, default: "unknown" },
    fashionTags: [{ type: String, index: true }],
    source: {
      marketplace: { type: String, default: "internal" },
      sourceUrl: { type: String, default: "" },
    },
    pricing: {
      amount: { type: Number, default: null },
      currency: { type: String, default: "TRY" },
    },
    vectorId: { type: String, index: true },
    searchableText: { type: String, default: "" },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model("ClothingItem", clothingItemSchema);
