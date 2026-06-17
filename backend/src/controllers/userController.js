const { successResponse } = require("../utils/apiResponse");
const User = require("../models/User");
const ScrapedProduct = require("../models/ScrapedProduct");
const {
  saveProduct,
  listSavedProducts,
  removeSavedProduct,
} = require("../services/user/userProfileService");

/** GET /api/user/profile */
async function getProfile(req, res) {
  const user = await User.findById(req.user.id).lean();
  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }
  return res.status(200).json(
    successResponse(
      {
        id: user._id,
        email: user.email,
        name: user.name,
        preferredCategories: user.preferredCategories || {},
        searchHistory: (user.searchHistory || []).slice(-20).reverse(),
        savedProductsCount: (user.savedProducts || []).length,
      },
      "User profile."
    )
  );
}

/** POST /api/user/save-product  { productId } */
async function saveProductHandler(req, res) {
  const { productId } = req.body || {};
  if (!productId) {
    const error = new Error("productId is required.");
    error.statusCode = 400;
    throw error;
  }

  // Snapshot product fields so the wishlist survives catalog changes.
  const product = await ScrapedProduct.findOne(
    { productId },
    "productId title imageUrl price currency category sourceUrl"
  ).lean();
  if (!product) {
    const error = new Error("Product not found.");
    error.statusCode = 404;
    throw error;
  }

  const saved = await saveProduct(req.user.id, {
    productId: product.productId,
    title: product.title,
    imageUrl: product.imageUrl,
    price: product.price,
    currency: product.currency,
    category: product.category,
    sourceUrl: product.sourceUrl,
  });

  return res
    .status(201)
    .json(successResponse({ savedCount: saved.length }, "Product saved to wishlist."));
}

/** GET /api/user/saved-products */
async function getSavedProducts(req, res) {
  const saved = await listSavedProducts(req.user.id);
  return res
    .status(200)
    .json(successResponse({ count: saved.length, products: saved }, "Saved products."));
}

/** DELETE /api/user/saved-product/:id   (:id = productId) */
async function deleteSavedProduct(req, res) {
  const productId = req.params.id;
  const removed = await removeSavedProduct(req.user.id, productId);
  if (!removed) {
    const error = new Error("Saved product not found.");
    error.statusCode = 404;
    throw error;
  }
  return res.status(200).json(successResponse({ removed: true }, "Removed from wishlist."));
}

module.exports = {
  getProfile,
  saveProductHandler,
  getSavedProducts,
  deleteSavedProduct,
};
