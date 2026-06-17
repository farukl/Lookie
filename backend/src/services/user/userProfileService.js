const User = require("../../models/User");

/**
 * User profile operations (Phase 8) — keeps all profile DB logic isolated from
 * controllers and the search/feedback pipeline.
 */

const MAX_SEARCH_HISTORY = 20;
const MAX_SAVED_PRODUCTS = 500;

/** Append a search to the user's history, capped at the last 20. */
async function recordSearchHistory(userId, entry) {
  if (!userId) return;
  await User.updateOne(
    { _id: userId },
    {
      $push: {
        searchHistory: {
          $each: [
            {
              queryImage: entry.queryImage || "",
              sessionId: entry.sessionId || "",
              topResultIds: (entry.topResultIds || []).slice(0, 10),
              resultCount: entry.resultCount || 0,
              at: new Date(),
            },
          ],
          $slice: -MAX_SEARCH_HISTORY,
        },
      },
    }
  ).catch(() => {});
}

/** Bump a user's preferred-category weight (derived from clicks). */
async function bumpPreferredCategory(userId, category, weight = 1) {
  if (!userId || !category) return;
  await User.updateOne(
    { _id: userId },
    { $inc: { [`preferredCategories.${category}`]: weight } }
  ).catch(() => {});
}

/** Add a product to the wishlist (idempotent by productId). */
async function saveProduct(userId, product) {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }
  const exists = user.savedProducts.some((p) => p.productId === product.productId);
  if (!exists) {
    if (user.savedProducts.length >= MAX_SAVED_PRODUCTS) {
      const error = new Error("Wishlist is full.");
      error.statusCode = 422;
      throw error;
    }
    user.savedProducts.push(product);
    await user.save();
  }
  return user.savedProducts;
}

async function listSavedProducts(userId) {
  const user = await User.findById(userId, "savedProducts").lean();
  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }
  return (user.savedProducts || []).sort(
    (a, b) => new Date(b.savedAt) - new Date(a.savedAt)
  );
}

/** Remove a saved product by its productId. Returns true if something removed. */
async function removeSavedProduct(userId, productId) {
  const result = await User.updateOne(
    { _id: userId },
    { $pull: { savedProducts: { productId } } }
  );
  return result.modifiedCount > 0;
}

module.exports = {
  recordSearchHistory,
  bumpPreferredCategory,
  saveProduct,
  listSavedProducts,
  removeSavedProduct,
};
