#!/usr/bin/env node

/**
 * Build a stratified evaluation dataset from ai-service metadata.json.
 *
 * Each sample uses the indexed product image as query; ground truth is the
 * same productId (exact match) and category (category-level match fallback).
 */

const fs = require('fs/promises');
const path = require('path');

function parseArgs(argv) {
  const args = {};
  for (const token of argv) {
    const trimmed = token.replace(/^--/, '');
    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) {
      args[trimmed] = true;
      continue;
    }
    const key = trimmed.slice(0, separatorIndex);
    const value = trimmed.slice(separatorIndex + 1);
    args[key] = value;
  }
  return args;
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const metadataPath =
    args.metadata ||
    path.join('ai-service/artifacts/metadata.json');
  const outputPath = args.output || path.join('data/eval/dataset.json');
  const perCategory = Number(args['per-category'] || args.perCategory || 10);
  const seed = Number(args.seed || 42);

  const absoluteMetadataPath = path.resolve(process.cwd(), metadataPath);
  const absoluteOutputPath = path.resolve(process.cwd(), outputPath);

  const raw = await fs.readFile(absoluteMetadataPath, 'utf8');
  const metadata = JSON.parse(raw);
  if (!Array.isArray(metadata)) {
    throw new Error(`Expected metadata array: ${absoluteMetadataPath}`);
  }

  const byCategory = new Map();
  for (const row of metadata) {
    if (!row?.imagePath || !row?.productId) {
      continue;
    }
    const category = String(row.category || 'unknown').toLowerCase();
    if (!byCategory.has(category)) {
      byCategory.set(category, []);
    }
    byCategory.get(category).push(row);
  }

  // Deterministic shuffle per category using seed offset.
  const samples = [];
  let offset = seed;
  for (const [category, rows] of byCategory.entries()) {
    const picked = shuffle(rows).slice(0, perCategory);
    for (const row of picked) {
      samples.push({
        imagePath: row.imagePath,
        trueProductId: row.productId,
        trueCategory: category,
        _seed: offset,
      });
    }
    offset += 1;
  }

  const dataset = shuffle(samples).map(({ _seed, ...sample }) => sample);

  await fs.mkdir(path.dirname(absoluteOutputPath), { recursive: true });
  await fs.writeFile(absoluteOutputPath, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');

  console.log(`Wrote ${dataset.length} evaluation samples to ${absoluteOutputPath}`);
  console.log(`Categories: ${byCategory.size}, per-category cap: ${perCategory}`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
