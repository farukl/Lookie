const { getPineconeIndex } = require("../config/pinecone");
const ClothingItem = require("../models/ClothingItem");
const { cosineSimilarity, createHashedVector } = require("../utils/vector");

async function upsertVector({ id, values, metadata }) {
  const index = getPineconeIndex();
  if (!index) {
    return { ok: false, reason: "Pinecone not configured" };
  }

  await index.upsert([
    {
      id,
      values,
      metadata,
    },
  ]);

  return { ok: true };
}

async function queryVectors({ vector, topK = 5 }) {
  const index = getPineconeIndex();
  if (!index) {
    return { matches: [] };
  }

  const result = await index.query({
    vector,
    topK,
    includeMetadata: true,
  });

  return { matches: result.matches || [] };
}

function calculateFallbackScore(embedding, candidateText) {
  const candidateVector = createHashedVector(candidateText);
  return cosineSimilarity(embedding, candidateVector);
}

async function queryFromMongoFallback({ embedding, topK = 5 }) {
  const candidates = await ClothingItem.find({})
    .sort({ createdAt: -1 })
    .limit(150)
    .lean();

  const scored = candidates
    .map((item) => {
      const score = calculateFallbackScore(embedding, item.searchableText || item.title);
      return {
        id: String(item._id),
        score,
        metadata: {
          itemId: String(item._id),
          title: item.title,
          price: item.pricing?.amount,
          currency: item.pricing?.currency || "TRY",
          sourceUrl: item.source?.sourceUrl || "",
        },
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, topK);

  return scored;
}

module.exports = {
  upsertVector,
  queryVectors,
  queryFromMongoFallback,
};
