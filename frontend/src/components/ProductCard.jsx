import { useState } from "react";
import { categoryLabel } from "../lib/labels";
import { postClickFeedback, getSessionId } from "../lib/api";

function formatPrice(price, currency) {
  if (price === null || price === undefined || Number.isNaN(price)) {
    return "—";
  }
  const symbol = { USD: "$", EUR: "€", GBP: "£", TRY: "₺" }[currency] || "";
  return symbol ? `${symbol}${price}` : `${price} ${currency || ""}`.trim();
}

export default function ProductCard({ product, position = null }) {
  const [imgFailed, setImgFailed] = useState(false);
  const scorePct = Math.round((product.score ?? 0) * 100);
  const [feedbackState, setFeedbackState] = useState(null); // 'ok' | 'err' | null

  const card = (
    <article className="card">
      <div className="card__media">
        {product.imageUrl && !imgFailed ? (
          <img
            src={product.imageUrl}
            alt={product.title || "Moda ürünü"}
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="card__media-fallback" aria-hidden="true">
            <span>Görsel yok</span>
          </div>
        )}
        <span className="card__score" title="Benzerlik oranı">
          {scorePct}%
        </span>
      </div>

      <div className="card__body">
        <h3 className="card__title" title={product.title || ""}>
          {product.title || "İsimsiz ürün"}
        </h3>
        <div className="card__meta">
          {product.category && (
            <span className="badge">{categoryLabel(product.category)}</span>
          )}
          <span className="card__price">
            {formatPrice(product.price, product.currency)}
          </span>
        </div>
        <div className="card__actions">
          <button
            type="button"
            className="btn btn--small"
            onClick={async (e) => {
              e.preventDefault();
              setFeedbackState(null);
              try {
                await postClickFeedback({
                  sessionId: getSessionId(),
                  productId: product.productId,
                  position,
                  rankingMode: "frontend_ui",
                });
                setFeedbackState("ok");
                setTimeout(() => setFeedbackState(null), 1200);
              } catch (err) {
                setFeedbackState("err");
                setTimeout(() => setFeedbackState(null), 1600);
              }
            }}
            aria-label="Bu sonuç benzer"
          >
            👍
          </button>
          <button
            type="button"
            className="btn btn--small"
            onClick={async (e) => {
              e.preventDefault();
              setFeedbackState(null);
              try {
                await postClickFeedback({
                  sessionId: getSessionId(),
                  productId: product.productId,
                  position,
                  rankingMode: "frontend_ui_negative",
                });
                setFeedbackState("ok");
                setTimeout(() => setFeedbackState(null), 1200);
              } catch (err) {
                setFeedbackState("err");
                setTimeout(() => setFeedbackState(null), 1600);
              }
            }}
            aria-label="Bu sonuç benzer değil"
          >
            👎
          </button>
          {feedbackState === "ok" && <span className="feedback-success">Teşekkürler</span>}
          {feedbackState === "err" && <span className="feedback-error">Hata</span>}
        </div>
      </div>
    </article>
  );

  if (product.sourceUrl) {
    return (
      <a
        className="card__link"
        href={product.sourceUrl}
        target="_blank"
        rel="noreferrer"
      >
        {card}
      </a>
    );
  }
  return card;
}
