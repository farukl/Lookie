"""Dataset embedding pipeline (Task 2).

Reads every image under data/images/, generates CLIP embeddings in batches and
writes:
    artifacts/embeddings.npy   - float32 (N, D) matrix (L2-normalized)
    artifacts/image_ids.json   - ordered list: row i -> productId
    artifacts/metadata.json    - ordered list: {productId, imagePath, category, position}

Design points:
- DETERMINISTIC ordering (sorted discovery; existing rows kept, new appended).
- Incremental: already-embedded products are skipped (no recompute) unless --force.
- Progress logging: processed count, batch size and ETA.
- Scales to 10k+ images via batching.

Run:
    python embed_dataset.py
    python embed_dataset.py --batch-size 64
    python embed_dataset.py --force            # recompute everything
    python embed_dataset.py --no-db            # skip Mongo enrichment
    python embed_dataset.py --limit 100        # quick test on a subset
"""

from __future__ import annotations

import argparse
import time
from typing import List

import numpy as np

import artifacts
from artifacts import ImageRecord
from clip_model import get_embedder
from config import CONFIG
from db import update_embedding_refs
from log_utils import get_logger

logger = get_logger("embed")


def _format_eta(seconds: float) -> str:
    seconds = max(0, int(seconds))
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    if h:
        return f"{h}h{m:02d}m{s:02d}s"
    if m:
        return f"{m}m{s:02d}s"
    return f"{s}s"


def _select_new_records(
    records: List[ImageRecord], existing_ids: List[str], force: bool
) -> List[ImageRecord]:
    if force:
        return records
    known = set(existing_ids)
    return [r for r in records if r.product_id not in known]


def embed_dataset(
    batch_size: int,
    force: bool,
    update_db: bool,
    limit: int | None,
) -> dict:
    records = artifacts.discover_images()
    if limit is not None:
        records = records[:limit]

    if not records:
        logger.warning(
            "No images found under %s. Run the Phase 1 scraper first.",
            CONFIG.images_dir,
        )
        return {"embedded": 0, "total": 0}

    existing_emb, existing_ids, existing_meta = artifacts.load_existing()
    if force:
        existing_emb, existing_ids, existing_meta = None, [], []

    to_embed = _select_new_records(records, existing_ids, force)
    logger.info(
        "Discovered %d images; %d new to embed (batch_size=%d, force=%s).",
        len(records),
        len(to_embed),
        batch_size,
        force,
    )

    embedder = get_embedder()
    new_vectors: List[np.ndarray] = []
    new_ids: List[str] = []
    new_meta: List[dict] = []

    processed = 0
    start = time.time()
    total = len(to_embed)

    for batch_start in range(0, total, batch_size):
        batch = to_embed[batch_start : batch_start + batch_size]
        ok_records: List[ImageRecord] = list(batch)
        ok_paths = [r.image_path for r in batch]

        try:
            vectors = embedder.encode_images(ok_paths)
        except Exception as exc:  # noqa: BLE001
            # Fall back to one-by-one so a single bad file can't kill the batch.
            logger.warning(
                "Batch encode failed (%s); retrying images individually.", exc
            )
            vectors_list = []
            kept_records = []
            for record, path in zip(ok_records, ok_paths):
                try:
                    vectors_list.append(embedder.encode_image(path))
                    kept_records.append(record)
                except Exception as inner:  # noqa: BLE001
                    logger.warning("Skipping unreadable image %s (%s)", path, inner)
            ok_records = kept_records
            vectors = (
                np.stack(vectors_list).astype(np.float32)
                if vectors_list
                else np.empty((0, embedder.embedding_dim), dtype=np.float32)
            )

        for record, vector in zip(ok_records, vectors):
            new_vectors.append(vector)
            new_ids.append(record.product_id)
            new_meta.append(
                {
                    "productId": record.product_id,
                    "imagePath": record.image_path,
                    "category": record.category,
                }
            )

        processed += len(batch)
        elapsed = time.time() - start
        rate = processed / elapsed if elapsed > 0 else 0.0
        eta = (total - processed) / rate if rate > 0 else 0.0
        logger.info(
            "Progress: %d/%d (%.1f%%) | batch=%d | %.1f img/s | ETA %s",
            processed,
            total,
            100.0 * processed / total,
            len(batch),
            rate,
            _format_eta(eta),
        )

    # ---- Merge existing + new (existing order preserved -> stable positions) ----
    if existing_emb is not None and existing_emb.size > 0:
        all_ids = list(existing_ids)
        all_meta = list(existing_meta)
        if new_vectors:
            merged = np.vstack([existing_emb, np.stack(new_vectors)]).astype(np.float32)
        else:
            merged = existing_emb
        all_ids.extend(new_ids)
        all_meta.extend(new_meta)
    else:
        merged = (
            np.stack(new_vectors).astype(np.float32)
            if new_vectors
            else np.empty((0, embedder.embedding_dim), dtype=np.float32)
        )
        all_ids = new_ids
        all_meta = new_meta

    # Assign stable positions matching FAISS row indices.
    for position, item in enumerate(all_meta):
        item["position"] = position

    artifacts.save_artifacts(merged, all_ids, all_meta)
    logger.info(
        "Saved %d embeddings (dim=%d) to %s",
        merged.shape[0],
        merged.shape[1] if merged.ndim == 2 else 0,
        CONFIG.embeddings_path,
    )

    if update_db and new_meta:
        update_embedding_refs(all_meta, embedder.model_name, embedder.embedding_dim)

    return {
        "embedded": len(new_ids),
        "total": merged.shape[0],
        "dim": int(merged.shape[1]) if merged.ndim == 2 else 0,
    }


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Embed the Loki image dataset with CLIP.")
    parser.add_argument("--batch-size", type=int, default=CONFIG.batch_size)
    parser.add_argument(
        "--force", action="store_true", help="Recompute all embeddings from scratch."
    )
    parser.add_argument(
        "--no-db", action="store_true", help="Do not write embedding refs to MongoDB."
    )
    parser.add_argument(
        "--limit", type=int, default=None, help="Embed only the first N images."
    )
    return parser.parse_args()


def main() -> None:
    args = _parse_args()
    summary = embed_dataset(
        batch_size=args.batch_size,
        force=args.force,
        update_db=not args.no_db,
        limit=args.limit,
    )
    logger.info("Done. %s", summary)


if __name__ == "__main__":
    main()
