const express = require("express");
const uploadRoutes = require("./uploadRoutes");
const productRoutes = require("./productRoutes");
const searchRoutes = require("./searchRoutes");
const feedbackRoutes = require("./feedbackRoutes");
const metricsRoutes = require("./metricsRoutes");
const authRoutes = require("./authRoutes");
const userRoutes = require("./userRoutes");
const dashboardRoutes = require("./dashboardRoutes");

const router = express.Router();

router.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "Lookie API is healthy.",
  });
});

router.use("/auth", authRoutes);
router.use("/user", userRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/", uploadRoutes);
router.use("/", productRoutes);
router.use("/search", searchRoutes);
router.use("/feedback", feedbackRoutes);
router.use("/metrics", metricsRoutes);

module.exports = router;
