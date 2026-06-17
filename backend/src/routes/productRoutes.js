const express = require("express");
const { asyncHandler } = require("../middlewares/asyncHandler");
const { addProduct, searchProducts } = require("../controllers/productController");

const router = express.Router();

router.post("/products", asyncHandler(addProduct));
router.post("/search", asyncHandler(searchProducts));

module.exports = router;
