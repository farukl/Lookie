const path = require("path");

/**
 * Builds a backend-served URL for a locally downloaded product image.
 * Local path layout: .../data/images/{category}/{file}
 * Served under /api/static/images so it works through the existing /api proxy
 * (Vite in dev, nginx in prod) without extra config.
 */
function toServedImageUrl(localImagePath) {
  if (!localImagePath || typeof localImagePath !== "string") {
    return null;
  }
  const parts = localImagePath.split(path.sep);
  const file = parts.pop();
  const category = parts.pop();
  if (!file || !category) {
    return null;
  }
  return `/api/static/images/${encodeURIComponent(category)}/${encodeURIComponent(file)}`;
}

/**
 * Resolves the best image URL for a product. Prefers the locally downloaded
 * copy (always available, no hotlink/CORS issues), falls back to the remote
 * source URL.
 */
function resolveImageUrl(product) {
  return toServedImageUrl(product && product.localImagePath) || (product && product.imageUrl) || null;
}

module.exports = { toServedImageUrl, resolveImageUrl };
