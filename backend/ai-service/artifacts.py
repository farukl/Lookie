"""Artifact discovery + I/O.

Single responsibility: dataset image discovery and reading/writing the on-disk
embedding artifacts (embeddings.npy, image_ids.json, metadata.json, manifest).
Keeps file-format knowledge in one place so every module stays consistent.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from config import CONFIG, IMAGE_EXTENSIONS


@dataclass(frozen=True)
class ImageRecord:
    """One discovered dataset image."""

    product_id: str
    image_path: str
    category: str


def discover_images(images_dir: Optional[Path] = None) -> List[ImageRecord]:
    """Walk the dataset and return records in a DETERMINISTIC order.

    Layout produced by the Phase 1 scraper:
        data/images/{category}/{productId}.{ext}
    """
    base = images_dir or CONFIG.images_dir
    if not base.exists():
        return []

    records: List[ImageRecord] = []
    for path in base.rglob("*"):
        if not path.is_file():
            continue
        if path.suffix.lower() not in IMAGE_EXTENSIONS:
            continue
        rel_parent = path.parent.relative_to(base)
        category = rel_parent.parts[0] if rel_parent.parts else "uncategorized"
        records.append(
            ImageRecord(
                product_id=path.stem,
                image_path=str(path.resolve()),
                category=category,
            )
        )

    # Deterministic ordering: (category, productId, path).
    records.sort(key=lambda r: (r.category, r.product_id, r.image_path))
    return records


def load_embeddings() -> Optional[np.ndarray]:
    if CONFIG.embeddings_path.exists():
        return np.load(CONFIG.embeddings_path).astype(np.float32)
    return None


def load_image_ids() -> List[str]:
    if CONFIG.image_ids_path.exists():
        with CONFIG.image_ids_path.open("r", encoding="utf-8") as fh:
            return json.load(fh)
    return []


def load_metadata() -> List[dict]:
    if CONFIG.metadata_path.exists():
        with CONFIG.metadata_path.open("r", encoding="utf-8") as fh:
            return json.load(fh)
    return []


def save_artifacts(
    embeddings: np.ndarray,
    image_ids: List[str],
    metadata: List[dict],
) -> None:
    CONFIG.ensure_artifacts_dir()
    np.save(CONFIG.embeddings_path, embeddings.astype(np.float32))
    with CONFIG.image_ids_path.open("w", encoding="utf-8") as fh:
        json.dump(image_ids, fh, ensure_ascii=False, indent=2)
    with CONFIG.metadata_path.open("w", encoding="utf-8") as fh:
        json.dump(metadata, fh, ensure_ascii=False, indent=2)


def load_existing() -> Tuple[Optional[np.ndarray], List[str], List[dict]]:
    """Loads current artifacts together (for incremental embedding)."""
    return load_embeddings(), load_image_ids(), load_metadata()


def build_id_to_meta(metadata: List[dict]) -> Dict[str, dict]:
    return {item["productId"]: item for item in metadata}
