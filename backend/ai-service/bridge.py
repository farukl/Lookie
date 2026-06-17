"""Node <-> Python bridge (Task 4).

Single responsibility: expose the two operations Node needs and provide a thin
CLI that prints **clean JSON to stdout** (all logs go to stderr) so the Node
backend can call this via child_process. We deliberately avoid standing up a
microservice — child_process + JSON is the simplest stable integration.

Programmatic API:
    generate_embedding(image_path) -> List[float]
    search_similar(image_embedding, top_k) -> List[result dict]
    search_by_image(image_path, top_k)     -> List[result dict]

CLI (consumed by Node):
    python bridge.py embed  --image /path/to.jpg
    python bridge.py search --image /path/to.jpg --top-k 10
"""

from __future__ import annotations

import argparse
import json
import sys
from typing import List, Sequence, Union

import numpy as np

from clip_model import get_embedder
from db import fetch_products
from log_utils import get_logger
from vector_index import get_index

logger = get_logger("bridge")


def generate_embedding(image_path: str) -> List[float]:
    """Embed a single image and return a plain float list (JSON-serializable)."""
    vector = get_embedder().encode_image(image_path)
    return vector.astype(np.float32).tolist()


def search_similar(
    image_embedding: Union[Sequence[float], np.ndarray],
    top_k: int = 10,
) -> List[dict]:
    """Given a query embedding, return enriched top_k similar products.

    Each result: productId, score, plus product fields from MongoDB when
    available (title/category/price/imageUrl/...), falling back to local
    metadata otherwise. Product data is never duplicated here.
    """
    query = np.asarray(image_embedding, dtype=np.float32)
    hits = get_index().search(query, top_k)

    product_ids = [h.product_id for h in hits]
    products = fetch_products(product_ids)

    # Local metadata fallback (category/imagePath) when Mongo is unavailable.
    from artifacts import build_id_to_meta, load_metadata

    meta_by_id = build_id_to_meta(load_metadata())

    results: List[dict] = []
    for rank, hit in enumerate(hits, start=1):
        doc = products.get(hit.product_id, {})
        meta = meta_by_id.get(hit.product_id, {})
        results.append(
            {
                "rank": rank,
                "productId": hit.product_id,
                "score": round(hit.score, 6),
                "title": doc.get("title"),
                "category": doc.get("category") or meta.get("category"),
                "price": doc.get("price"),
                "currency": doc.get("currency"),
                "brand": doc.get("brand"),
                "imageUrl": doc.get("imageUrl"),
                "localImagePath": doc.get("localImagePath") or meta.get("imagePath"),
                "sourceUrl": doc.get("sourceUrl"),
            }
        )
    return results


def search_by_image(image_path: str, top_k: int = 10) -> List[dict]:
    """Convenience end-to-end: image file -> top_k similar products."""
    embedding = get_embedder().encode_image(image_path)
    return search_similar(embedding, top_k)


def _print_json(payload: object) -> None:
    """Emit a single clean JSON line on stdout for Node to parse."""
    sys.stdout.write(json.dumps(payload, ensure_ascii=False))
    sys.stdout.write("\n")
    sys.stdout.flush()


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Loki AI bridge for Node.")
    sub = parser.add_subparsers(dest="command", required=True)

    embed_p = sub.add_parser("embed", help="Generate an embedding for an image.")
    embed_p.add_argument("--image", required=True)

    search_p = sub.add_parser("search", help="Find similar products for an image.")
    search_p.add_argument("--image", required=True)
    search_p.add_argument("--top-k", type=int, default=10)

    return parser.parse_args()


def main() -> None:
    args = _parse_args()
    try:
        if args.command == "embed":
            embedding = generate_embedding(args.image)
            _print_json({"ok": True, "embedding": embedding, "dim": len(embedding)})
        elif args.command == "search":
            results = search_by_image(args.image, args.top_k)
            _print_json({"ok": True, "count": len(results), "results": results})
    except Exception as exc:  # noqa: BLE001 - surface a structured error to Node
        logger.exception("Bridge command failed.")
        _print_json({"ok": False, "error": str(exc)})
        sys.exit(1)


if __name__ == "__main__":
    main()
