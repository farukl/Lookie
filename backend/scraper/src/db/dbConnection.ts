import mongoose from "mongoose";
import { config } from "../config/env";
import { logger } from "../utils/logger";

/**
 * Single responsibility: own the MongoDB connection lifecycle for the scraper.
 * Kept isolated from scraping/parsing logic so the DB can be swapped or mocked.
 */

let connected = false;

export async function connectDatabase(): Promise<typeof mongoose> {
  if (connected) {
    return mongoose;
  }

  mongoose.connection.on("error", (err) => {
    logger.error("MongoDB connection error.", err);
  });

  await mongoose.connect(config.mongoUri);
  connected = true;
  logger.info(`Connected to MongoDB at ${config.mongoUri}`);
  return mongoose;
}

export async function disconnectDatabase(): Promise<void> {
  if (!connected) {
    return;
  }
  await mongoose.disconnect();
  connected = false;
  logger.info("Disconnected from MongoDB.");
}
