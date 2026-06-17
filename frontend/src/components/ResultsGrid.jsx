import ProductCard from "./ProductCard";

function SkeletonCard() {
  return (
    <div className="card card--skeleton" aria-hidden="true">
      <div className="card__media skeleton" />
      <div className="card__body">
        <div className="skeleton skeleton__line" />
        <div className="skeleton skeleton__line skeleton__line--short" />
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="state state--empty">
      <div className="state__icon" aria-hidden="true">🔍</div>
      <h3>Benzer ürün bulunamadı</h3>
      <p>
        Düz bir arka planda tek bir kıyafetin daha net bir fotoğrafını deneyin.
      </p>
    </div>
  );
}

export default function ResultsGrid({ status, results }) {
  if (status === "loading") {
    return (
      <div className="grid" aria-busy="true" aria-label="Aranıyor">
        {Array.from({ length: 8 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  }

  if (status === "success" && results.length === 0) {
    return <EmptyState />;
  }

  if (results.length === 0) {
    return null;
  }

  return (
    <div className="grid">
      {results.map((product, idx) => (
        <ProductCard key={product.productId} product={product} position={idx + 1} />
      ))}
    </div>
  );
}
