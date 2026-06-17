const express = require("express");
const { asyncHandler } = require("../middlewares/asyncHandler");
const { optionalAuth } = require("../middlewares/auth");
const { recordClick, recordImpression } = require("../controllers/feedbackController");

const router = express.Router();

// POST /api/feedback/click       { sessionId, productId, position, dwellTime? }
router.post("/click", optionalAuth, asyncHandler(recordClick));

// POST /api/feedback/impression  { sessionId, shownProductIds[], rankingMode, queryImageId }
router.post("/impression", optionalAuth, asyncHandler(recordImpression));

module.exports = router;
