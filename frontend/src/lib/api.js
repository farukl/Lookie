// API layer for the Lookie visual search backend.
// Uses the native fetch API (no extra deps). In dev, Vite proxies /api to the
// backend (see vite.config.js); in prod set VITE_API_URL.

const API_BASE = import.meta.env.VITE_API_URL || "";

/**
 * Upload an image to the visual search endpoint and return ranked products.
 * @param {File|Blob} imageFile
 * @param {{ topK?: number, gender?: string, signal?: AbortSignal }} [options]
 * @returns {Promise<{ queryImage: string, count: number, results: Array, latency: object }>}
 */
export async function searchByImage(imageFile, options = {}) {
  const { topK = 12, gender = "all", signal } = options;

  const formData = new FormData();
  // Preserve a filename so the backend's extension check passes.
  const filename = imageFile.name || "upload.jpg";
  formData.append("image", imageFile, filename);
  if (gender && gender !== "all") {
    formData.append("gender", gender);
  }

  const params = new URLSearchParams({ topK: String(topK) });
  if (gender && gender !== "all") {
    params.set("gender", gender);
  }
  const url = `${API_BASE}/api/search/image?${params.toString()}`;

  let response;
  try {
    response = await fetch(url, { method: "POST", body: formData, signal });
  } catch (networkError) {
    if (networkError.name === "AbortError") {
      throw networkError;
    }
    throw new Error(
      "Arama servisine ulaşılamadı. Backend çalışıyor mu?"
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    const message =
      payload?.message || `Arama başarısız (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return payload.data;
}

/** Simple client-side session id helper (persistent in localStorage). */
export function getSessionId() {
  try {
    let sid = localStorage.getItem("lookie:sessionId");
    if (!sid) {
      sid = `anon:${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem("lookie:sessionId", sid);
    }
    return sid;
  } catch {
    return null;
  }
}

/** Post a click feedback to the backend. */
export async function postClickFeedback({ sessionId, productId, position, dwellTime, rankingMode } = {}) {
  const sid = sessionId || getSessionId();
  const url = `${API_BASE}/api/feedback/click`;
  const body = { sessionId: sid, productId, position, dwellTime, rankingMode };

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  let payload = null;
  try {
    payload = await resp.json();
  } catch {
    payload = null;
  }

  if (!resp.ok) {
    throw new Error(payload?.message || `Feedback failed (HTTP ${resp.status})`);
  }
  return payload;
}
