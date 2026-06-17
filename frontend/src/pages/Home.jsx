import { useEffect, useMemo, useState } from "react";
import Dropzone from "../components/Dropzone";
import ResultsGrid from "../components/ResultsGrid";
import { useImageSearch } from "../hooks/useImageSearch";
import { SORT_OPTIONS, sortProducts } from "../lib/sortProducts";

const GENDER_OPTIONS = [
  { value: "all", label: "Tümü" },
  { value: "men", label: "Erkek" },
  { value: "women", label: "Kadın" },
];

export default function Home() {
  const [gender, setGender] = useState("all");
  const [sortBy, setSortBy] = useState("relevance");
  const { status, results, meta, error, run } = useImageSearch();
  const isLoading = status === "loading";

  useEffect(() => {
    if (isLoading) {
      setSortBy("relevance");
    }
  }, [isLoading]);

  const displayedResults = useMemo(
    () => sortProducts(results, sortBy),
    [results, sortBy]
  );

  return (
    <div className="app">
      <header className="hero">
        <div className="hero__brand">Lookie</div>
      </header>

      <main className="container">
        <section className="panel">
          <div className="gender-filter" role="group" aria-label="Katalog filtresi">
            {GENDER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`gender-filter__btn${
                  gender === opt.value ? " gender-filter__btn--active" : ""
                }`}
                aria-pressed={gender === opt.value}
                disabled={isLoading}
                onClick={() => setGender(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <Dropzone
            onSearch={(file) => run(file, { gender })}
            isLoading={isLoading}
          />
        </section>

        {error && (
          <div className="state state--error" role="alert">
            <div className="state__icon" aria-hidden="true">⚠️</div>
            <h3>Arama başarısız</h3>
            <p>{error}</p>
          </div>
        )}

        {(status === "success" || isLoading) && (
          <section className="results">
            <div className="results__header">
              <h2>
                {isLoading
                  ? "Eşleşmeler aranıyor…"
                  : `En iyi ${results.length} eşleşme`}
              </h2>
              {meta?.latency?.totalMs != null && !isLoading && (
                <span className="results__latency">
                  {meta.latency.totalMs} ms
                  {meta.latency.reranked ? " · yeniden sıralandı" : ""}
                  {meta.fromCache ? " · önbellek" : ""}
                </span>
              )}
            </div>
            {!isLoading && results.length > 0 && (
              <div
                className="sort-filter"
                role="group"
                aria-label="Sonuçları sırala"
              >
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`sort-filter__btn${
                      sortBy === opt.value ? " sort-filter__btn--active" : ""
                    }`}
                    aria-pressed={sortBy === opt.value}
                    onClick={() => setSortBy(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
            {!isLoading && meta?.metrics && (
              <div className="insights" aria-label="Arama öngörüleri">
                <span className="insights__chip">
                  Ort. benzerlik {Math.round((meta.metrics.faissAvg ?? 0) * 100)}%
                </span>
                <span className="insights__chip">
                  Çeşitlilik {Math.round((meta.metrics.diversityScore ?? 0) * 100)}%
                </span>
                <span className="insights__chip">
                  Kategori eşleşmesi{" "}
                  {Math.round((meta.metrics.categoryMatchRatio ?? 0) * 100)}%
                </span>
              </div>
            )}
            <ResultsGrid status={status} results={displayedResults} />
          </section>
        )}
      </main>

      <footer className="footer">
        <span>Lookie</span>
      </footer>
    </div>
  );
}
