/**
 * Demo seeder: upserts a ScrapedProduct document for every image already on
 * disk under data/images/{category}/{productId}.{ext}.
 *
 * productId == filename stem (matches what embed_dataset.py derives), so the
 * FAISS index, the image files, and MongoDB all agree.
 *
 * Usage: node scripts/seedFromImages.js
 */
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const ScrapedProduct = require("../src/models/ScrapedProduct");
const { mongoUri } = require("../src/config/env");

const IMAGES_DIR =
  process.env.IMAGES_DIR || path.resolve(__dirname, "../../data/images");
const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif"]);

const PRICE_BY_CATEGORY = {
  tshirt: 19.99,
  shirt: 24.99,
  jacket: 89.99,
  pants: 49.99,
  shoes: 79.99,
  slipper: 14.99,
  socks: 6.99,
  gloves: 12.99,
  tie: 17.99,
};

function titleFor(category, idx) {
  const label = category.charAt(0).toUpperCase() + category.slice(1);
  return `Demo ${label} #${idx}`;
}

async function main() {
  if (!fs.existsSync(IMAGES_DIR)) {
    console.error(`No images dir at ${IMAGES_DIR}. Run the demo setup first.`);
    process.exit(1);
  }

  await mongoose.connect(mongoUri);

  let seeded = 0;
  const categories = fs
    .readdirSync(IMAGES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory());

  for (const dir of categories) {
    const category = dir.name;
    const files = fs
      .readdirSync(path.join(IMAGES_DIR, category))
      .filter((f) => IMAGE_EXT.has(path.extname(f).toLowerCase()))
      .sort();

    let idx = 1;
    for (const file of files) {
      const productId = path.parse(file).name; // stem == embed_dataset productId
      await ScrapedProduct.updateOne(
        { productId },
        {
          $set: {
            productId,
            title: titleFor(category, idx),
            category,
            price: PRICE_BY_CATEGORY[category] ?? 29.99,
            currency: "USD",
            brand: "DemoBrand",
            imageUrl: "",
            localImagePath: path.join(IMAGES_DIR, category, file),
            sourceUrl: "",
          },
        },
        { upsert: true }
      );
      seeded += 1;
      idx += 1;
    }
  }

  const total = await ScrapedProduct.countDocuments();
  console.log(`Seeded/updated ${seeded} products. Collection total: ${total}.`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
