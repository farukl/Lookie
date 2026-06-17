const express = require("express");
const { asyncHandler } = require("../middlewares/asyncHandler");
const { authenticate, requireAdmin } = require("../middlewares/auth");
const { overview } = require("../controllers/dashboardController");

const router = express.Router();

// Admin-only analytics overview.
router.get("/overview", authenticate, requireAdmin, asyncHandler(overview));

module.exports = router;
