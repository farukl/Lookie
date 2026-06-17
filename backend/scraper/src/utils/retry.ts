import { logger } from "./logger";

export interface RetryOptions {
  /** Number of attempts beyond the first try. */
  retries: number;
  /** Base delay in ms; grows exponentially with each attempt. */
  backoffMs: number;
  /** Label used in logs to identify the operation. */
  label: string;
  /** Optional predicate; return false to stop retrying a given error. */
  shouldRetry?: (error: unknown) => boolean;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Runs an async operation with exponential backoff + jitter.
 *
 * Single responsibility: resilient execution of a single async task. It never
 * swallows the final error — after exhausting retries it rethrows so callers
 * can handle/aggregate failures (no silent failures).
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  const { retries, backoffMs, label, shouldRetry } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      if (shouldRetry && !shouldRetry(error)) {
        logger.warn(`[retry] "${label}" aborted (non-retryable error).`);
        break;
      }

      if (attempt === retries) {
        break;
      }

      const delay =
        backoffMs * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
      logger.warn(
        `[retry] "${label}" failed (attempt ${attempt + 1}/${
          retries + 1
        }). Retrying in ${delay}ms.`,
        error instanceof Error ? error.message : error
      );
      await sleep(delay);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Operation "${label}" failed: ${String(lastError)}`);
}
