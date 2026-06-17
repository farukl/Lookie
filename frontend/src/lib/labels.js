/** Türkçe kategori etiketleri (backend İngilizce slug gönderir). */
export const CATEGORY_LABELS = {
  dress: "Elbise",
  hoodie: "Kapüşonlu",
  jacket: "Ceket",
  jeans: "Kot pantolon",
  knitwear: "Triko",
  pants: "Pantolon",
  polo: "Polo",
  shirt: "Gömlek",
  shoes: "Ayakkabı",
  shorts: "Şort",
  skirt: "Etek",
  tshirt: "Tişört",
  uncategorized: "Kategorisiz",
};

export function categoryLabel(slug) {
  if (!slug) return "";
  const key = String(slug).toLowerCase();
  return CATEGORY_LABELS[key] || slug;
}
