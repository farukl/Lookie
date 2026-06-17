const { Pinecone } = require("@pinecone-database/pinecone");
const { pineconeApiKey, pineconeIndex } = require("./env");

let pineconeIndexClient = null;

function getPineconeIndex() {
  if (!pineconeApiKey || !pineconeIndex) {
    return null;
  }

  if (!pineconeIndexClient) {
    const pinecone = new Pinecone({ apiKey: pineconeApiKey });
    pineconeIndexClient = pinecone.index(pineconeIndex);
  }

  return pineconeIndexClient;
}

module.exports = { getPineconeIndex };
