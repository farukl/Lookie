// Caches the last search result (Part 3) so a page refresh restores the most
// recent matches without re-running the search.

const KEY = "lookie:last-search";

export function saveLastSearch(data) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Storage may be unavailable (private mode / quota) — non-fatal.
  }
}

export function loadLastSearch() {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.data ?? null;
  } catch {
    return null;
  }
}

export function clearLastSearch() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
