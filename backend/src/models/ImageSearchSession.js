const mongoose = require("mongoose");

const imageSearchSessionSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    extractedAttributes: {
      productType: { type: String, default: "unknown" },
      category: { type: String, default: "unknown" },
      dominantColors: [{ type: String }],
      style: { type: String, default: "unknown" },
      texture: { type: String, default: "unknown" },
      fashionTags: [{ type: String }],
      summary: { type: String, default: "" },
    },
    similarityResults: [
      {
        itemId: { type: mongoose.Schema.Types.ObjectId, ref: "ClothingItem" },
        score: { type: Number, required: true },
        title: { type: String, default: "" },
        price: { type: Number, default: null },
        currency: { type: String, default: "TRY" },
        sourceUrl: { type: String, default: "" },
      },
    ],
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model("ImageSearchSession", imageSearchSessionSchema);
