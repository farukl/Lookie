const { getOpenAIClient } = require("../config/openai");
const { createHashedVector } = require("../utils/vector");

function composeSearchableText(input = {}) {
  const segments = [
    input.title,
    input.description,
    input.productType,
    input.category,
    input.style,
    input.texture,
    ...(input.dominantColors || []),
    ...(input.fashionTags || []),
  ].filter(Boolean);

  return segments.join(" ").trim();
}

async function createEmbedding(text) {
  const safeText = String(text || "").trim();
  const openai = getOpenAIClient();

  if (!openai || !safeText) {
    return createHashedVector(safeText);
  }

  try {
    const embeddingResponse = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: safeText,
    });

    return embeddingResponse.data[0].embedding;
  } catch (error) {
    return createHashedVector(safeText);
  }
}

async function embedText(text) {
  const embedding = await createEmbedding(text);
  return {
    success: true,
    message: "Embedding generated",
    embedding,
  };
}

module.exports = {
  composeSearchableText,
  createEmbedding,
  embedText,
};
