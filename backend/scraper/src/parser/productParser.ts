/**
 * Generic, site-agnostic parsing helpers.
 *
 * Single responsibility: low-level extraction primitives (price parsing, image
 * resolution, URL normalization). Site-specific selector logic lives under
 * ./sites/* so these helpers stay reusable across retailers.
 */

/** Collapses whitespace and trims. */
export function normalizeText(input: string | undefined | null): string {
  if (!input) {
    return "";
  }
  return input.replace(/\s+/g, " ").trim();
}

/**
 * Parses a price string like "$19.99", "199,90 TL", "€ 29.95" into a number.
 * Returns null when no numeric value can be found.
 */
export function parsePrice(raw: string | undefined | null): number | null {
  if (!raw) {
    return null;
  }
  // Keep digits, separators and signs.
  const cleaned = raw.replace(/[^\d.,]/g, "").trim();
  if (!cleaned) {
    return null;
  }

  let normalized = cleaned;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    // Whichever separator is last is the decimal separator.
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    // Treat comma as decimal when it looks like one (e.g. "199,90").
    normalized = /,\d{1,2}$/.test(cleaned)
      ? cleaned.replace(",", ".")
      : cleaned.replace(/,/g, "");
  }

  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) ? value : null;
}

/**
 * Picks the highest-resolution image from a `srcset` attribute.
 * srcset format: "url1 320w, url2 640w, url3 1080w".
 */
export function pickHighestResFromSrcset(
  srcset: string | undefined | null
): string | null {
  if (!srcset) {
    return null;
  }
  const candidates = srcset
    .split(",")
    .map((part) => part.trim())
    .map((part) => {
      const [url, descriptor] = part.split(/\s+/);
      const width = descriptor ? Number.parseInt(descriptor, 10) : 0;
      return { url, width: Number.isFinite(width) ? width : 0 };
    })
    .filter((c) => Boolean(c.url));

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => b.width - a.width);
  return candidates[0].url;
}

/** Ensures a URL is absolute, resolving protocol-relative and relative paths. */
export function toAbsoluteUrl(
  url: string | undefined | null,
  base: string
): string | null {
  if (!url) {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  try {
    return new URL(trimmed, base).toString();
  } catch {
    return null;
  }
}
