/** Normalizes client gender values for search filtering. */
function normalizeGender(value) {
  if (value === undefined || value === null || value === "") {
    return "all";
  }
  const g = String(value).toLowerCase().trim();
  if (g === "men" || g === "man" || g === "male") {
    return "men";
  }
  if (g === "women" || g === "woman" || g === "female") {
    return "women";
  }
  if (g === "all" || g === "any") {
    return "all";
  }
  return "all";
}

/** How many FAISS neighbours to retrieve before gender post-filtering. */
function faissCandidateCount(topK, gender) {
  if (gender === "all") {
    return Math.min(Math.max(topK * 4, 48), 160);
  }
  return Math.min(Math.max(topK * 14, 100), 240);
}

/** How many items to keep through rerank before gender filtering. */
function rerankPoolSize(topK, gender) {
  if (gender === "all") {
    return Math.min(Math.max(topK * 3, 36), 80);
  }
  return Math.min(Math.max(topK * 10, 80), 150);
}

function filterResultsByGender(results, gender) {
  if (gender === "all") {
    return results;
  }
  return results.filter((item) => (item.gender || "men") === gender);
}

module.exports = {
  normalizeGender,
  faissCandidateCount,
  rerankPoolSize,
  filterResultsByGender,
};
