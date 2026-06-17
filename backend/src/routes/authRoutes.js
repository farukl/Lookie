const express = require("express");
const { asyncHandler } = require("../middlewares/asyncHandler");
const { authenticate } = require("../middlewares/auth");
const { authLimiter } = require("../middlewares/rateLimit");
const { register, login, me } = require("../controllers/authController");

const router = express.Router();

router.post("/register", authLimiter, asyncHandler(register));
router.post("/login", authLimiter, asyncHandler(login));
router.get("/me", authenticate, asyncHandler(me));

module.exports = router;
