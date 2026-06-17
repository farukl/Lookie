const express = require("express");
const { asyncHandler } = require("../middlewares/asyncHandler");
const { authenticate } = require("../middlewares/auth");
const {
  getProfile,
  saveProductHandler,
  getSavedProducts,
  deleteSavedProduct,
} = require("../controllers/userController");

const router = express.Router();

// All user routes require authentication.
router.use(authenticate);

router.get("/profile", asyncHandler(getProfile));
router.post("/save-product", asyncHandler(saveProductHandler));
router.get("/saved-products", asyncHandler(getSavedProducts));
router.delete("/saved-product/:id", asyncHandler(deleteSavedProduct));

module.exports = router;
