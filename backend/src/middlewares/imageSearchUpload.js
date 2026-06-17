const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

/**
 * Disk-based upload middleware dedicated to the visual search endpoint.
 *
 * Kept separate from the existing in-memory `upload` middleware so the AI
 * pipeline can hand a real file path to the Python bridge. Files land in
 * /tmp/uploads and are cleaned up by the controller after processing.
 */

const UPLOAD_DIR = path.join(os.tmpdir(), "uploads");

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png"]);
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/jpg", "image/png"]);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const unique = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
    cb(null, `query-${unique}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const extOk = ALLOWED_EXTENSIONS.has(ext);
  const mimeOk = ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase());

  if (!extOk || !mimeOk) {
    const error = new Error(
      "Invalid file type. Only JPG, JPEG and PNG images are allowed."
    );
    error.statusCode = 400;
    error.code = "INVALID_FILE_TYPE";
    return cb(error);
  }
  return cb(null, true);
}

const imageSearchUpload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter,
});

/**
 * Wraps multer so its errors map to clean 4xx responses instead of generic
 * 500s (e.g. file too large -> 413, wrong type -> 400).
 */
function uploadSingleImage(fieldName = "image") {
  const handler = imageSearchUpload.single(fieldName);
  return (req, res, next) => {
    handler(req, res, (err) => {
      if (!err) {
        return next();
      }
      if (err instanceof multer.MulterError) {
        err.statusCode =
          err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        if (err.code === "LIMIT_FILE_SIZE") {
          err.message = "Image exceeds the 10MB size limit.";
        }
      }
      if (!err.statusCode) {
        err.statusCode = 400;
      }
      return next(err);
    });
  };
}

module.exports = {
  imageSearchUpload,
  uploadSingleImage,
  UPLOAD_DIR,
  MAX_FILE_SIZE_BYTES,
};
