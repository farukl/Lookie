"""CLIP model wrapper (Task 1).

Loads pretrained (or fine-tuned) CLIP weights and produces L2-normalized
float32 embeddings. Training lives in finetune_clip.py.
"""

from __future__ import annotations

from pathlib import Path
from typing import List, Sequence, Union

# Import config first so its OpenMP env mitigation is set before torch loads.
from config import CONFIG
from log_utils import get_logger

import numpy as np
import open_clip
import torch
from PIL import Image

logger = get_logger("clip")

PathLike = Union[str, Path]


def load_checkpoint_weights(model: torch.nn.Module, checkpoint_path: PathLike) -> dict:
    """Load a fine-tuned state dict saved by finetune_clip.py."""
    path = Path(checkpoint_path)
    if not path.is_file():
        raise FileNotFoundError(f"CLIP checkpoint not found: {path}")
    payload = torch.load(path, map_location="cpu", weights_only=True)
    state = payload.get("state_dict", payload)
    model.load_state_dict(state, strict=True)
    return payload if isinstance(payload, dict) else {}


def _resolve_device(preferred: str) -> str:
    if preferred:
        return preferred
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


class ClipEmbedder:
    """Loads a pretrained CLIP model lazily and produces normalized embeddings."""

    def __init__(
        self,
        model_name: str | None = None,
        pretrained: str | None = None,
        device: str | None = None,
    ) -> None:
        self.model_name = model_name or CONFIG.clip_model
        self.pretrained = pretrained or CONFIG.clip_pretrained
        self.device = _resolve_device(device if device is not None else CONFIG.clip_device)
        self._model = None
        self._preprocess = None
        self._tokenizer = None
        self._embedding_dim: int | None = None
        self._checkpoint_meta: dict | None = None

    @property
    def uses_finetuned_weights(self) -> bool:
        return CONFIG.finetune_checkpoint_path.is_file()

    def load(self) -> None:
        if self._model is not None:
            return
        logger.info(
            "Loading CLIP model=%s pretrained=%s on device=%s",
            self.model_name,
            self.pretrained,
            self.device,
        )
        model, _, preprocess = open_clip.create_model_and_transforms(
            self.model_name, pretrained=self.pretrained
        )
        checkpoint_path = CONFIG.finetune_checkpoint_path
        if checkpoint_path.is_file():
            meta = load_checkpoint_weights(model, checkpoint_path)
            self._checkpoint_meta = meta
            logger.info(
                "Applied fine-tuned checkpoint %s (epoch=%s val_loss=%s)",
                checkpoint_path,
                meta.get("epoch"),
                meta.get("val_loss"),
            )
        model.eval()
        model.to(self.device)
        self._model = model
        self._preprocess = preprocess
        self._tokenizer = open_clip.get_tokenizer(self.model_name)
        with torch.no_grad():
            self._embedding_dim = int(model.visual.output_dim)
        logger.info("CLIP loaded. embedding_dim=%d", self._embedding_dim)

    @property
    def embedding_dim(self) -> int:
        if self._embedding_dim is None:
            self.load()
        assert self._embedding_dim is not None
        return self._embedding_dim

    def _load_image(self, path: PathLike) -> Image.Image:
        with Image.open(path) as img:
            return img.convert("RGB")

    @torch.no_grad()
    def encode_images(self, paths: Sequence[PathLike]) -> np.ndarray:
        """Encode a batch of image paths -> (N, D) float32, L2-normalized.

        Unreadable images raise; callers (embed_dataset) filter beforehand.
        """
        self.load()
        assert self._model is not None and self._preprocess is not None

        tensors: List[torch.Tensor] = []
        for path in paths:
            image = self._load_image(path)
            tensors.append(self._preprocess(image))

        batch = torch.stack(tensors).to(self.device)
        features = self._model.encode_image(batch)
        features = features / features.norm(dim=-1, keepdim=True)
        return features.cpu().numpy().astype(np.float32)

    @torch.no_grad()
    def encode_image(self, path: PathLike) -> np.ndarray:
        """Encode a single image -> (D,) float32, L2-normalized."""
        return self.encode_images([path])[0]

    @torch.no_grad()
    def encode_text(self, queries: Sequence[str]) -> np.ndarray:
        """Encode text queries -> (N, D) float32 (enables future text search)."""
        self.load()
        assert self._model is not None and self._tokenizer is not None
        tokens = self._tokenizer(list(queries)).to(self.device)
        features = self._model.encode_text(tokens)
        features = features / features.norm(dim=-1, keepdim=True)
        return features.cpu().numpy().astype(np.float32)


_DEFAULT_EMBEDDER: ClipEmbedder | None = None


def get_embedder() -> ClipEmbedder:
    """Process-wide singleton so the model is loaded only once."""
    global _DEFAULT_EMBEDDER
    if _DEFAULT_EMBEDDER is None:
        _DEFAULT_EMBEDDER = ClipEmbedder()
    return _DEFAULT_EMBEDDER
