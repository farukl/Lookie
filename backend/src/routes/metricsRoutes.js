const express = require("express");
const { asyncHandler } = require("../middlewares/asyncHandler");
const { globalMetrics } = require("../controllers/metricsController");

const router = express.Router();

// GET /api/metrics/global
router.get("/global", asyncHandler(globalMetrics));

module.exports = router;
