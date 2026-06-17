/**
 * Evaluation adapter for evaluate_accuracy.js.
 *
 * End-to-end retrieval: CLIP embed (Python bridge) -> FAISS search -> enriched hits.
 */
const {
  generateEmbedding,
  searchSimilarByImage,
} = require("../../src/services/ai/visualSearchBridge");

module.exports = {
  embedImage: generateEmbedding,
  searchSimilarByImage,
};
