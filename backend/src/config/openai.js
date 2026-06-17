const OpenAI = require("openai");
const { openAiApiKey } = require("./env");

let openaiClient = null;

function getOpenAIClient() {
  if (!openAiApiKey) {
    return null;
  }

  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: openAiApiKey,
    });
  }

  return openaiClient;
}

module.exports = { getOpenAIClient };
