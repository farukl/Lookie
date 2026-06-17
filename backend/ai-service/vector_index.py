"""FAISS vector search engine (Task 3).

Single responsibility: build / load a FAISS index over the CLIP embeddings and
answer nearest-neighbour queries.

Similarity: cosine. Because embeddings are L2-normalized at generation time,
inner product (IndexFlatIP) is equivalent to cosine similarity. Flat index is
exact and comfortably handles 10k+ vectors; we expose a helper to switch to an
IVF index for much larger corpora.

Run:
    python vector_index.py build          # build + save faiss.index
    python vector_index.py info            # print index stats
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from typing import List, Optional, Tuple

# Import config first so its OpenMP env mitigation is set before faiss loads.
from config import CONFIG
from log_utils import get_logger

import numpy as np
import faiss

import artifacts

logger = get_logger("index")

# Single FAISS worker avoids OpenMP oversubscription/conflicts alongside torch.
# Negligible cost for flat indexes; revisit for very large IVF indexes.
faiss.omp_set_num_threads(1)


@dataclass
class SearchHit:
    product_id: str
    score: float
    position: int


def build_index(embeddings: np.ndarray) -> faiss.Index:
    """Builds an exact cosine-similarity (inner-product) flat index."""
    if embeddings.ndim != 2 or embeddings.shape[0] == 0:
        raise ValueError("Cannot build an index from empty embeddings.")
    dim = embeddings.shape[1]
    vectors = np.ascontiguousarray(embeddings, dtype=np.float32)
    # Ensure normalization (idempotent if already normalized).
    faiss.normalize_L2(vectors)
    index = faiss.IndexFlatIP(dim)
    index.add(vectors)
    logger.info("Built IndexFlatIP: ntotal=%d dim=%d", index.ntotal, dim)
    return index


def build_and_save() -> faiss.Index:
    embeddings = artifacts.load_embeddings()
    if embeddings is None or embeddings.size == 0:
        raise FileNotFoundError(
            f"No embeddings found at {CONFIG.embeddings_path}. "
            "Run embed_dataset.py first."
        )
    index = build_index(embeddings)
    CONFIG.ensure_artifacts_dir()
    faiss.write_index(index, str(CONFIG.index_path))
    logger.info("Saved FAISS index to %s", CONFIG.index_path)
    return index


class VectorIndex:
    """Loads the FAISS index + id mapping and provides search()."""

    def __init__(self) -> None:
        self._index: Optional[faiss.Index] = None
        self._image_ids: List[str] = []

    def load(self) -> None:
        if self._index is not None:
            return
        if not CONFIG.index_path.exists():
            raise FileNotFoundError(
                f"FAISS index not found at {CONFIG.index_path}. "
                "Run: python vector_index.py build"
            )
        self._index = faiss.read_index(str(CONFIG.index_path))
        self._image_ids = artifacts.load_image_ids()
        if self._index.ntotal != len(self._image_ids):
            logger.warning(
                "Index size (%d) != image_ids (%d). Rebuild to stay consistent.",
                self._index.ntotal,
                len(self._image_ids),
            )
        logger.info("Loaded FAISS index with %d vectors.", self._index.ntotal)

    @property
    def size(self) -> int:
        self.load()
        assert self._index is not None
        return self._index.ntotal

    def search(
        self, query_embedding: np.ndarray, top_k: int = 10
    ) -> List[SearchHit]:
        """Returns the top_k most similar items as SearchHit(productId, score)."""
        self.load()
        assert self._index is not None

        query = np.ascontiguousarray(query_embedding, dtype=np.float32).reshape(1, -1)
        faiss.normalize_L2(query)
        k = min(top_k, self._index.ntotal)
        if k == 0:
            return []
        scores, indices = self._index.search(query, k)

        hits: List[SearchHit] = []
        for score, idx in zip(scores[0], indices[0]):
            if idx < 0 or idx >= len(self._image_ids):
                continue
            hits.append(
                SearchHit(
                    product_id=self._image_ids[idx],
                    score=float(score),
                    position=int(idx),
                )
            )
        return hits


_DEFAULT_INDEX: Optional[VectorIndex] = None


def get_index() -> VectorIndex:
    """Process-wide singleton index."""
    global _DEFAULT_INDEX
    if _DEFAULT_INDEX is None:
        _DEFAULT_INDEX = VectorIndex()
    return _DEFAULT_INDEX


def search(query_embedding: np.ndarray, top_k: int = 10) -> List[Tuple[str, float]]:
    """Convenience: (productId, score) tuples for the top_k neighbours."""
    hits = get_index().search(query_embedding, top_k)
    return [(h.product_id, h.score) for h in hits]


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build / inspect the FAISS index.")
    parser.add_argument("command", choices=["build", "info"], help="Action to run.")
    return parser.parse_args()


def main() -> None:
    args = _parse_args()
    if args.command == "build":
        build_and_save()
    elif args.command == "info":
        index = get_index()
        logger.info("Index vectors: %d", index.size)


if __name__ == "__main__":
    main()
