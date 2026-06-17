const { randomUUID } = require("crypto");
const { successResponse } = require("../utils/apiResponse");
const { createEmbedding } = require("../services/embedding");
const { upsertVector, queryVectors, queryFromMongoFallback } = require("../services/vector");
const { createProductForIndexing } = require("../services/upload/uploadPipelineService");

async function addProduct(req, res) {
  const { title, description } = req.body;

  if (!title || !description) {
    const error = new Error("title and description are required.");
    error.statusCode = 400;
    throw error;
  }

  const item = await createProductForIndexing(req.body);
  const embedding = await createEmbedding(`${title} ${description}`);
  const vectorId = req.body.id || `product-${randomUUID()}`;

  const vectorUpsertResult = await upsertVector({
    id: vectorId,
    values: embedding,
    metadata: {
      itemId: String(item._id),
      title: item.title,
      price: item.pricing?.amount,
      currency: item.pricing?.currency || "TRY",
      sourceUrl: item.source?.sourceUrl || "",
      category: item.category,
    },
  });

  if (vectorUpsertResult.ok) {
    item.vectorId = vectorId;
    await item.save();
  }

  res.status(201).json(
    successResponse(
      {
        id: item._id,
        vectorIndexed: vectorUpsertResult.ok,
      },
      "Product indexed successfully."
    )
  );
}

async function searchProducts(req, res) {
  const { text } = req.body;
  if (!text) {
    const error = new Error("Search text cannot be empty.");
    error.statusCode = 400;
    throw error;
  }

  const embedding = await createEmbedding(text);
  const result = await queryVectors({ vector: embedding, topK: 10 });
  const matches =
    result.matches && result.matches.length > 0
      ? result.matches
      : await queryFromMongoFallback({ embedding, topK: 10 });

  res
    .status(200)
    .json(successResponse({ matches }, "Similarity search completed successfully."));
}

module.exports = {
  addProduct,
  searchProducts,
};
