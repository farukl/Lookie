const express = require("express");
const { upload } = require("../middlewares/upload");
const { asyncHandler } = require("../middlewares/asyncHandler");
const { uploadImage } = require("../controllers/uploadController");

const router = express.Router();

router.post("/upload", upload.single("image"), asyncHandler(uploadImage));

module.exports = router;
