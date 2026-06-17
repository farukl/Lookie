"""MongoDB integration (Task 5).

Single responsibility: connect to the shared Loki database and (a) enrich the
existing scraped products with an embedding *reference* (never duplicating the
product data) and (b) fetch product fields to enrich search results.

All operations are best-effort: if Mongo is unavailable the AI pipeline still
works off the on-disk artifacts.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, Iterable, List, Optional

from config import CONFIG
from log_utils import get_logger

logger = get_logger("db")

# Fields we surface for search-result enrichment (no embedding vectors stored here).
_PRODUCT_FIELDS = {
    "_id": 0,
    "productId": 1,
    "title": 1,
    "category": 1,
    "price": 1,
    "currency": 1,
    "brand": 1,
    "imageUrl": 1,
    "localImagePath": 1,
    "sourceUrl": 1,
}


def _get_collection():
    """Returns the products collection, or None if Mongo can't be reached."""
    try:
        from pymongo import MongoClient

        client = MongoClient(CONFIG.mongo_uri, serverSelectionTimeoutMS=3000)
        # Force a round-trip so we fail fast when Mongo is down.
        client.admin.command("ping")
        db = client.get_default_database()
        if db is None:  # URI without a db path
            db = client["lookieDB"]
        return db[CONFIG.products_collection]
    except Exception as exc:  # noqa: BLE001 - best-effort connectivity
        logger.warning("MongoDB unavailable (%s). Skipping DB step.", exc)
        return None


def update_embedding_refs(
    metadata: List[dict],
    model_name: str,
    embedding_dim: int,
) -> int:
    """Extend each product doc with an embedding reference.

    `metadata` items: {productId, imagePath, category, position}. We only set an
    `embedding` sub-document; product fields are left untouched.
    Returns the number of documents updated.
    """
    collection = _get_collection()
    if collection is None:
        return 0

    try:
        from pymongo import UpdateOne
    except Exception as exc:  # noqa: BLE001
        logger.warning("pymongo not available (%s).", exc)
        return 0

    now = datetime.now(timezone.utc)
    operations = []
    for item in metadata:
        operations.append(
            UpdateOne(
                {"productId": item["productId"]},
                {
                    "$set": {
                        "embedding": {
                            "indexed": True,
                            "vectorPosition": item["position"],
                            "model": model_name,
                            "dim": embedding_dim,
                            "updatedAt": now,
                        }
                    }
                },
            )
        )

    if not operations:
        return 0

    try:
        result = collection.bulk_write(operations, ordered=False)
        updated = (result.modified_count or 0) + (result.upserted_count or 0)
        logger.info("Updated embedding refs on %d product documents.", updated)
        return updated
    except Exception as exc:  # noqa: BLE001
        logger.warning("Failed to update embedding refs: %s", exc)
        return 0


def fetch_products(product_ids: Iterable[str]) -> Dict[str, dict]:
    """Fetch product fields for the given ids -> {productId: {...}}."""
    collection = _get_collection()
    ids = list(product_ids)
    if collection is None or not ids:
        return {}
    try:
        cursor = collection.find(
            {"productId": {"$in": ids}}, projection=_PRODUCT_FIELDS
        )
        return {doc["productId"]: doc for doc in cursor}
    except Exception as exc:  # noqa: BLE001
        logger.warning("Failed to fetch products: %s", exc)
        return {}


def fetch_product(product_id: str) -> Optional[dict]:
    return fetch_products([product_id]).get(product_id)


def fetch_all_product_meta(product_ids: Iterable[str]) -> Dict[str, dict]:
    """Fetch product fields in batches (for fine-tune prompt enrichment)."""
    ids = list(dict.fromkeys(product_ids))
    if not ids:
        return {}
    merged: Dict[str, dict] = {}
    batch_size = 500
    for offset in range(0, len(ids), batch_size):
        merged.update(fetch_products(ids[offset : offset + batch_size]))
    return merged
