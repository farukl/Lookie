const mongoose = require("mongoose");

/**
 * Application user (Phase 8).
 *
 * Holds auth credentials plus a lightweight profile:
 *   - preferredCategories: derived from clicks (category -> weight)
 *   - searchHistory: last 20 searches
 *   - savedProducts: wishlist
 *
 * The password is stored only as a bcrypt hash.
 */

const savedProductSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    title: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    price: { type: Number, default: null },
    currency: { type: String, default: null },
    category: { type: String, default: null },
    sourceUrl: { type: String, default: "" },
    savedAt: { type: Date, default: Date.now },
  },
  { _id: true, versionKey: false }
);

const searchHistorySchema = new mongoose.Schema(
  {
    queryImage: { type: String, default: "" },
    sessionId: { type: String, default: "" },
    topResultIds: [{ type: String }],
    resultCount: { type: Number, default: 0 },
    at: { type: Date, default: Date.now },
  },
  { _id: false, versionKey: false }
);

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true },
    name: { type: String, default: "" },
    role: { type: String, enum: ["user", "admin"], default: "user" },

    // category (normalized) -> accumulated preference weight
    preferredCategories: {
      type: Map,
      of: Number,
      default: {},
    },
    searchHistory: { type: [searchHistorySchema], default: [] },
    savedProducts: { type: [savedProductSchema], default: [] },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

/** Safe public projection (never leak the password hash). */
userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id,
    email: this.email,
    name: this.name,
    role: this.role,
    preferredCategories: Object.fromEntries(this.preferredCategories || []),
    savedProductsCount: this.savedProducts?.length || 0,
    createdAt: this.createdAt,
  };
};

module.exports =
  mongoose.models.User || mongoose.model("User", userSchema);
