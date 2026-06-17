const express = require("express");
const { uploadSingleImage } = require("../middlewares/imageSearchUpload");
const { asyncHandler } = require("../middlewares/asyncHandler");
const { optionalAuth } = require("../middlewares/auth");
const { searchLimiter } = require("../middlewares/rateLimit");
const { searchByImage } = require("../controllers/searchController");

const router = express.Router();

// POST /api/search/image  (multipart/form-data, field name: "image")
// Auth is optional: logged-in users get a stable, personalized session.
router.post(
  "/image",
  searchLimiter,
  optionalAuth,
  uploadSingleImage("image"),
  asyncHandler(searchByImage)
);

module.exports = router;
