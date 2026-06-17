"""Central configuration for the Loki AI service.

Single responsibility: resolve paths, model settings and env-driven options so
every other module shares one source of truth.
"""

from __future__ import annotations

import os

# macOS mitigation: PyTorch and FAISS each ship their own OpenMP (libomp),
# which abort the process ("OMP: Error #15") when loaded together. Setting this
# before torch/faiss import is the documented workaround. Must stay at the very
# top so importing `config` first (done by all modules) applies it in time.
os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")

from dataclasses import dataclass, field  # noqa: E402
from pathlib import Path  # noqa: E402

from dotenv import load_dotenv  # noqa: E402

load_dotenv()

# ai-service/  ->  backend/  ->  <repo root>
_THIS_DIR = Path(__file__).resolve().parent
_REPO_ROOT = _THIS_DIR.parents[1]


def _env(name: str, default: str = "") -> str:
    value = os.getenv(name)
    return value if value not in (None, "") else default


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw in (None, ""):
        return default
    try:
        return int(raw)
    except ValueError:
        return default


@dataclass(frozen=True)
class Config:
    mongo_uri: str = field(
        default_factory=lambda: _env(
            "MONGO_URI", "mongodb://127.0.0.1:27017/lookieDB"
        )
    )
    products_collection: str = field(
        default_factory=lambda: _env("PRODUCTS_COLLECTION", "scrapedproducts")
    )

    # QuickGELU is the activation the OpenAI CLIP weights were trained with.
    clip_model: str = field(
        default_factory=lambda: _env("CLIP_MODEL", "ViT-B-32-quickgelu")
    )
    clip_pretrained: str = field(
        default_factory=lambda: _env("CLIP_PRETRAINED", "openai")
    )
    clip_device: str = field(default_factory=lambda: _env("CLIP_DEVICE", ""))
    # When set (or when the default checkpoint file exists), load fine-tuned weights.
    clip_checkpoint: str = field(default_factory=lambda: _env("CLIP_CHECKPOINT", ""))

    images_dir: Path = field(
        default_factory=lambda: Path(
            _env("IMAGES_DIR", str(_REPO_ROOT / "data" / "images"))
        )
    )
    artifacts_dir: Path = field(
        default_factory=lambda: Path(
            _env("ARTIFACTS_DIR", str(_THIS_DIR / "artifacts"))
        )
    )

    batch_size: int = field(default_factory=lambda: _env_int("EMBED_BATCH_SIZE", 32))
    num_workers: int = field(default_factory=lambda: _env_int("NUM_WORKERS", 4))

    # Artifact file names (kept stable so Node + Python agree).
    embeddings_file: str = "embeddings.npy"
    image_ids_file: str = "image_ids.json"
    metadata_file: str = "metadata.json"
    index_file: str = "faiss.index"
    manifest_file: str = "manifest.json"
    finetune_checkpoint_name: str = "clip-finetuned.pt"
    finetune_manifest_name: str = "finetune_manifest.json"

    @property
    def checkpoints_dir(self) -> Path:
        return self.artifacts_dir / "checkpoints"

    @property
    def finetune_checkpoint_path(self) -> Path:
        if self.clip_checkpoint:
            return Path(self.clip_checkpoint).expanduser().resolve()
        return self.checkpoints_dir / self.finetune_checkpoint_name

    @property
    def finetune_manifest_path(self) -> Path:
        return self.checkpoints_dir / self.finetune_manifest_name

    @property
    def embeddings_path(self) -> Path:
        return self.artifacts_dir / self.embeddings_file

    @property
    def image_ids_path(self) -> Path:
        return self.artifacts_dir / self.image_ids_file

    @property
    def metadata_path(self) -> Path:
        return self.artifacts_dir / self.metadata_file

    @property
    def index_path(self) -> Path:
        return self.artifacts_dir / self.index_file

    @property
    def manifest_path(self) -> Path:
        return self.artifacts_dir / self.manifest_file

    def ensure_artifacts_dir(self) -> None:
        self.artifacts_dir.mkdir(parents=True, exist_ok=True)


CONFIG = Config()

# Supported image extensions for dataset discovery.
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif"}
