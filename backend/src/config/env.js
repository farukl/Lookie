const dotenv = require("dotenv");

dotenv.config();

function getEnv(name, fallback = undefined) {
  const value = process.env[name];
  if (value === undefined || value === "") {
    return fallback;
  }
  return value;
}

function getNumber(name, fallback) {
  const raw = getEnv(name);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function getList(name, fallback = []) {
  const raw = getEnv(name);
  if (!raw) return fallback;
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const nodeEnv = getEnv("NODE_ENV", "development");
const isProd = nodeEnv === "production";

// JWT secret: must be explicitly provided in production.
const jwtSecret = getEnv("JWT_SECRET", isProd ? undefined : "dev-insecure-secret-change-me");
if (isProd && !jwtSecret) {
  throw new Error("JWT_SECRET must be set in production.");
}

module.exports = {
  nodeEnv,
  isProd,
  port: Number(getEnv("PORT", 5001)),
  mongoUri: getEnv("MONGO_URI", "mongodb://127.0.0.1:27017/lookieDB"),
  openAiApiKey: getEnv("OPENAI_API_KEY"),
  pineconeApiKey: getEnv("PINECONE_API_KEY"),
  pineconeIndex: getEnv("PINECONE_INDEX"),

  // ---- Auth ----
  jwtSecret,
  jwtExpiresIn: getEnv("JWT_EXPIRES_IN", "7d"),
  bcryptRounds: getNumber("BCRYPT_ROUNDS", 10),

  // ---- CORS ----
  // In production, only these origins are allowed (comma-separated).
  // In development, all origins are allowed.
  corsOrigins: getList("CORS_ORIGINS", []),

  // ---- Rate limiting ----
  rateLimit: {
    windowMs: getNumber("RATE_LIMIT_WINDOW_MS", 15 * 60 * 1000),
    max: getNumber("RATE_LIMIT_MAX", 300),
    authMax: getNumber("RATE_LIMIT_AUTH_MAX", 20),
    searchMax: getNumber("RATE_LIMIT_SEARCH_MAX", 60),
  },
};
