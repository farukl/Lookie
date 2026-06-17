import { useCallback, useEffect, useRef, useState } from "react";
import { searchByImage } from "../lib/api";
import { compressImage } from "../lib/compressImage";
import { loadLastSearch, saveLastSearch } from "../lib/cache";

// Minimum gap between submissions to prevent spam requests (Part 3 debounce).
const MIN_REQUEST_INTERVAL_MS = 1200;

/**
 * Owns the visual-search lifecycle: compression -> request -> state, with
 * in-flight cancellation, simple debounce, and last-result caching.
 */
export function useImageSearch() {
  const [status, setStatus] = useState("idle"); // idle | loading | success | error
  const [results, setResults] = useState([]);
  const [meta, setMeta] = useState(null); // { count, latency, queryImage }
  const [error, setError] = useState("");

  const abortRef = useRef(null);
  const lastRunRef = useRef(0);

  // Restore the last search (if any) on first mount.
  useEffect(() => {
    const cached = loadLastSearch();
    if (cached?.results?.length) {
      setResults(cached.results);
      setMeta({
        count: cached.count,
        latency: cached.latency,
        metrics: cached.metrics || null,
        queryImage: cached.queryImage,
        fromCache: true,
      });
      setStatus("success");
    }
  }, []);

  const run = useCallback(async (file, options = {}) => {
    if (!file) return;

    const now = Date.now();
    if (now - lastRunRef.current < MIN_REQUEST_INTERVAL_MS) {
      return; // debounce: ignore rapid repeat submissions
    }
    lastRunRef.current = now;

    // Cancel any in-flight request.
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus("loading");
    setError("");

    try {
      const prepared = await compressImage(file);
      const data = await searchByImage(prepared, {
        topK: options.topK ?? 12,
        gender: options.gender ?? "all",
        signal: controller.signal,
      });

      setResults(data.results || []);
      setMeta({
        count: data.count,
        latency: data.latency,
        metrics: data.metrics || null,
        queryImage: data.queryImage,
      });
      setStatus("success");
      saveLastSearch(data);
    } catch (err) {
      if (err.name === "AbortError") {
        return; // superseded by a newer request; keep current UI
      }
      setError(err.message || "Arama sırasında bir hata oluştu.");
      setStatus("error");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, []);

  const reset = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setStatus("idle");
    setResults([]);
    setMeta(null);
    setError("");
  }, []);

  return { status, results, meta, error, run, reset };
}
