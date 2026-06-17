function hasPrice(product) {
  return typeof product?.price === "number" && Number.isFinite(product.price);
}

function compareByScore(a, b) {
  return (b.score ?? 0) - (a.score ?? 0);
}

function compareByPrice(a, b, direction) {
  const aHas = hasPrice(a);
  const bHas = hasPrice(b);
  if (!aHas && !bHas) return compareByScore(a, b);
  if (!aHas) return 1;
  if (!bHas) return -1;
  const diff = a.price - b.price;
  if (diff === 0) return compareByScore(a, b);
  return direction * diff;
}

const COMPARATORS = {
  relevance: compareByScore,
  price_asc: (a, b) => compareByPrice(a, b, 1),
  price_desc: (a, b) => compareByPrice(a, b, -1),
};

/**
 * Re-sorts search results client-side. Default order matches API (by score).
 */
export function sortProducts(products, sortBy = "relevance") {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }
  const compare = COMPARATORS[sortBy] || COMPARATORS.relevance;
  return [...products].sort(compare);
}

export const SORT_OPTIONS = [
  { value: "relevance", label: "Önerilen" },
  { value: "price_asc", label: "En ucuz" },
  { value: "price_desc", label: "En pahalı" },
];
