const path = require("path");
const express = require("express");
const cors = require("cors");
const routes = require("./routes");
const { addProduct, searchProducts } = require("./controllers/productController");
const { asyncHandler } = require("./middlewares/asyncHandler");
const { notFoundHandler, errorHandler } = require("./middlewares/errorHandler");
const { globalLimiter } = require("./middlewares/rateLimit");
const { isProd, corsOrigins } = require("./config/env");

/**
 * Builds the CORS options. In development all origins are allowed; in
 * production only the configured CORS_ORIGINS list is permitted.
 */
function buildCorsOptions() {
  if (!isProd || corsOrigins.length === 0) {
    return { origin: true, credentials: true };
  }
  return {
    origin(origin, callback) {
      // Allow non-browser clients (no Origin header) and whitelisted origins.
      if (!origin || corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  };
}

function createApp() {
  const app = express();

  // Trust the reverse proxy (needed for correct client IPs behind nginx/LB,
  // which rate limiting relies on).
  app.set("trust proxy", 1);

  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  // Serve locally downloaded product images. Mounted under /api so it passes
  // through the existing dev/prod proxies. Not rate-limited (static assets).
  const imagesDir =
    process.env.IMAGES_DIR || path.resolve(__dirname, "../../data/images");
  app.use(
    "/api/static/images",
    express.static(imagesDir, { maxAge: "1h", fallthrough: false })
  );

  app.use(globalLimiter);

  app.get("/", (req, res) => {
    res.status(200).json({
      success: true,
      message: "Lookie API aktif.",
    });
  });

  app.use("/api", routes);
  app.post("/add-product", asyncHandler(addProduct));
  app.post("/search", asyncHandler(searchProducts));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
