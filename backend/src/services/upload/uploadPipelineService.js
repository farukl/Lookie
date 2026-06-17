const { randomUUID } = require("crypto");
const ClothingItem = require("../../models/ClothingItem");
const ImageSearchSession = require("../../models/ImageSearchSession");
const { analyzeImageWithAI } = require("../ai/imageAnalysisService");
const { composeSearchableText, createEmbedding } = require("../embedding");
const { queryVectors, queryFromMongoFallback } = require("../vector");

function formatSimilarityResults(matches) {
  return matches.map((match) => ({
    itemId: match.metadata?.itemId || null,
    score: Number(match.score || 0),
    title: match.metadata?.title || "Unknown item",
    price: match.metadata?.price ?? null,
    currency: match.metadata?.currency || "TRY",
    sourceUrl: match.metadata?.sourceUrl || "",
  }));
}

async function runImageUploadPipeline(file) {
  const attributes = await analyzeImageWithAI({
    fileBuffer: file.buffer,
    mimeType: file.mimetype,
    fileName: file.originalname,
  });

  const searchableText = composeSearchableText({
    title: file.originalname,
    ...attributes,
  });

  const queryEmbedding = await createEmbedding(searchableText);
  const vectorResult = await queryVectors({ vector: queryEmbedding, topK: 10 });
  const matches =
    vectorResult.matches && vectorResult.matches.length > 0
      ? vectorResult.matches
      : await queryFromMongoFallback({ embedding: queryEmbedding, topK: 10 });

  const similarityResults = formatSimilarityResults(matches);

  const searchSession = await ImageSearchSession.create({
    fileName: file.originalname,
    mimeType: file.mimetype,
    fileSize: file.size,
    extractedAttributes: attributes,
    similarityResults,
  });

  return {
    sessionId: String(searchSession._id),
    attributes,
    similarityResults,
    analytics: {
      vectorProvider: vectorResult.matches?.length ? "pinecone" : "mongodb-fallback",
      queryId: randomUUID(),
    },
  };
}

async function createProductForIndexing(payload) {
  const searchableText = composeSearchableText(payload);
  const item = await ClothingItem.create({
    title: payload.title,
    description: payload.description || "",
    productType: payload.productType || "unknown",
    category: payload.category || "unknown",
    colorPalette: payload.dominantColors || [],
    styleTags: payload.style ? [payload.style] : [],
    texture: payload.texture || "unknown",
    fashionTags: payload.fashionTags || [],
    pricing: {
      amount: payload.price ?? null,
      currency: payload.currency || "TRY",
    },
    source: {
      marketplace: payload.marketplace || "internal",
      sourceUrl: payload.sourceUrl || "",
    },
    searchableText,
  });

  return item;
}

module.exports = {
  runImageUploadPipeline,
  createProductForIndexing,
};
