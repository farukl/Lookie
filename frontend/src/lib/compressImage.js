// Client-side image compression (Part 3) — canvas-based, no dependencies.
// Downscales large images before upload to cut bandwidth and speed up search.

const DEFAULTS = {
  maxDimension: 1024, // longest edge in px
  quality: 0.82, // JPEG quality
  // Skip compression for already-small files (bytes).
  skipBelowBytes: 200 * 1024,
};

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the selected image."));
    };
    img.src = url;
  });
}

/**
 * Compress an image File. Returns a new File (JPEG) or the original if
 * compression isn't beneficial/possible.
 * @param {File} file
 * @param {Partial<typeof DEFAULTS>} [opts]
 * @returns {Promise<File>}
 */
export async function compressImage(file, opts = {}) {
  const cfg = { ...DEFAULTS, ...opts };

  if (!file.type.startsWith("image/") || file.size <= cfg.skipBelowBytes) {
    return file;
  }

  let img;
  try {
    img = await loadImage(file);
  } catch {
    return file; // fall back to the original on any decode issue
  }

  const { width, height } = img;
  const scale = Math.min(1, cfg.maxDimension / Math.max(width, height));
  const targetW = Math.round(width * scale);
  const targetH = Math.round(height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return file;
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", cfg.quality)
  );

  // Only use the compressed version if it's actually smaller.
  if (!blob || blob.size >= file.size) {
    return file;
  }

  const newName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([blob], newName, { type: "image/jpeg", lastModified: Date.now() });
}
