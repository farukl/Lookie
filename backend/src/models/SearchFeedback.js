const mongoose = require("mongoose");

/**
 * Durable log of user search interactions (Phase 6).
 *
 * One document per event. `type` distinguishes an impression (what was shown)
 * from a click (what the user picked). These events feed the lightweight,
 * statistical learning layer — there is no model training here.
 */
const searchFeedbackSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, index: true },
    queryImageId: { type: String, default: null },
    type: {
      type: String,
      enum: ["impression", "click"],
      required: true,
      index: true,
    },
    clickedProductId: { type: String, default: null, index: true },
    position: { type: Number, default: null },
    shownProductIds: [{ type: String }],
    // Normalized category of the clicked product / shown products. Stored so
    // the learning aggregates can be rebuilt (hydrated) after a restart.
    category: { type: String, default: null },
    shownCategories: [{ type: String }],
    rankingMode: { type: String, default: "unknown" }, // plain | heuristic | advanced
    dwellTime: { type: Number, default: null }, // ms the user spent before clicking
  },
  {
    timestamps: true, // createdAt acts as the event timestamp
    versionKey: false,
  }
);

searchFeedbackSchema.index({ sessionId: 1, type: 1, createdAt: -1 });

module.exports =
  mongoose.models.SearchFeedback ||
  mongoose.model("SearchFeedback", searchFeedbackSchema);
