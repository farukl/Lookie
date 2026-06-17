const { getOpenAIClient } = require("../../config/openai");

function safeJsonParse(content) {
  try {
    return JSON.parse(content);
  } catch (error) {
    return null;
  }
}

function getFallbackAttributes(fileName = "") {
  const tokenized = fileName.toLowerCase();
  const tokens = tokenized.split(/[^a-z0-9]+/).filter(Boolean);
  const category =
    tokens.find((token) =>
      ["shirt", "tshirt", "jean", "dress", "jacket", "shoe", "sneaker", "pant", "skirt"].includes(
        token
      )
    ) || "unknown";

  return {
    productType: category,
    category,
    dominantColors: [],
    style: "casual",
    texture: "unknown",
    fashionTags: tokens.slice(0, 5),
    summary: "Fallback analysis generated from filename due unavailable AI provider.",
  };
}

async function analyzeImageWithAI({ fileBuffer, mimeType, fileName }) {
  const openai = getOpenAIClient();
  if (!openai) {
    return getFallbackAttributes(fileName);
  }

  const imageAsBase64 = fileBuffer.toString("base64");
  const dataUrl = `data:${mimeType};base64,${imageAsBase64}`;

  const prompt = [
    "You are a fashion vision classifier.",
    "Analyze this image and return strict JSON with fields:",
    "productType, category, dominantColors (array), style, texture, fashionTags (array), summary.",
    "No markdown, no extra text.",
  ].join(" ");

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      temperature: 0.2,
      messages: [
        { role: "system", content: "Return JSON only." },
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    });

    const content = completion.choices?.[0]?.message?.content || "";
    const parsed = safeJsonParse(content);
    if (!parsed) {
      return getFallbackAttributes(fileName);
    }

    return {
      productType: parsed.productType || "unknown",
      category: parsed.category || "unknown",
      dominantColors: Array.isArray(parsed.dominantColors) ? parsed.dominantColors : [],
      style: parsed.style || "unknown",
      texture: parsed.texture || "unknown",
      fashionTags: Array.isArray(parsed.fashionTags) ? parsed.fashionTags : [],
      summary: parsed.summary || "",
    };
  } catch (error) {
    return getFallbackAttributes(fileName);
  }
}

module.exports = { analyzeImageWithAI };
