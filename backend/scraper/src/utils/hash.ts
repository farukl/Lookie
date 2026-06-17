import crypto from "crypto";

/**
 * Hashing / id helpers used for deduplication and stable identifiers.
 * Single responsibility: deterministic string -> hash transforms.
 */

/** Short, stable hash of an arbitrary string (hex, 16 chars). */
export function shortHash(input: string): string {
  return crypto.createHash("sha1").update(input).digest("hex").slice(0, 16);
}

/** Full SHA-256 hex digest of binary content (used for image dedup). */
export function hashBuffer(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/**
 * Builds a unique productId. Prefers the source's native id; falls back to a
 * URL-derived hash so every product is still uniquely addressable.
 */
export function buildProductId(
  source: string,
  nativeId: string | null | undefined,
  sourceUrl: string
): string {
  const base = nativeId && nativeId.trim().length > 0 ? nativeId.trim() : shortHash(sourceUrl);
  return `${source}-${base}`;
}
