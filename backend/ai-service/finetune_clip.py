"""Light CLIP fine-tuning on the Lookie fashion image dataset.

Trains only the last visual transformer block (+ projection) with a standard
image–text contrastive loss. Prompts combine category folder names with MongoDB
title/brand metadata when available, e.g.
  jeans + "Slim Fit Denim" + H&M  ->  "a photo of H&M jeans: Slim Fit Denim"

Run (quick smoke test):
    python finetune_clip.py --limit 256 --epochs 1

Run (light default — 3k images, 1 epoch):
    python finetune_clip.py

After training, rebuild search artifacts:
    python embed_dataset.py --force
    python vector_index.py build

Outputs:
    artifacts/checkpoints/clip-finetuned.pt
    artifacts/checkpoints/finetune_manifest.json
"""

from __future__ import annotations

import argparse
import json
import random
import time
from dataclasses import dataclass
from pathlib import Path
from typing import List, Sequence, Tuple

import numpy as np
import open_clip
import torch
import torch.nn.functional as F
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from tqdm import tqdm

import artifacts
from artifacts import ImageRecord
from config import CONFIG
from db import fetch_all_product_meta
from log_utils import get_logger

logger = get_logger("finetune")

# Light defaults: subset + single epoch keeps runtime reasonable on laptop CPU/MPS.
DEFAULT_LIMIT = 3000
DEFAULT_EPOCHS = 1
DEFAULT_BATCH_SIZE = 32
DEFAULT_LR = 5e-6
DEFAULT_UNFREEZE_BLOCKS = 1
DEFAULT_VAL_RATIO = 0.1


# CLIP context length is 77 tokens; keep prompts short.
_MAX_PROMPT_TITLE_CHARS = 72


def _clean_label(value: str | None) -> str:
    if not value:
        return ""
    return value.replace("_", " ").replace("-", " ").strip()


def product_prompt(
    category: str,
    title: str | None = None,
    brand: str | None = None,
) -> str:
    """Build a fashion-aware text prompt from category + optional Mongo metadata."""
    label = _clean_label(category) or "clothing"
    brand_label = _clean_label(brand)
    subject = f"{brand_label} {label}".strip() if brand_label else label
    if title:
        clean_title = " ".join(str(title).split())[:_MAX_PROMPT_TITLE_CHARS]
        return f"a photo of {subject}: {clean_title}"
    return f"a photo of {subject} clothing"


def freeze_visual_except_last_blocks(model: torch.nn.Module, unfreeze_blocks: int) -> int:
    """Freeze the full CLIP model, then unfreeze the last N visual transformer blocks."""
    for param in model.parameters():
        param.requires_grad = False

    visual = model.visual
    blocks = getattr(getattr(visual, "transformer", None), "resblocks", None)
    trainable = 0
    if blocks is not None and len(blocks) > 0:
        n = max(1, min(unfreeze_blocks, len(blocks)))
        for block in blocks[-n:]:
            for param in block.parameters():
                param.requires_grad = True
                trainable += param.numel()
    proj = getattr(visual, "proj", None)
    if proj is not None:
        if isinstance(proj, torch.nn.Parameter):
            proj.requires_grad = True
            trainable += proj.numel()
        else:
            for param in proj.parameters():
                param.requires_grad = True
                trainable += param.numel()

    if trainable == 0:
        raise RuntimeError("Could not find trainable visual layers to unfreeze.")
    return trainable


@dataclass(frozen=True)
class Sample:
    image_path: str
    category: str
    prompt: str


class FashionClipDataset(Dataset):
    def __init__(self, samples: Sequence[Sample], preprocess) -> None:
        self.samples = list(samples)
        self.preprocess = preprocess

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, index: int) -> Tuple[torch.Tensor, str]:
        sample = self.samples[index]
        with Image.open(sample.image_path) as img:
            tensor = self.preprocess(img.convert("RGB"))
        return tensor, sample.prompt


def _records_to_samples(records: List[ImageRecord]) -> List[Sample]:
    meta_by_id = fetch_all_product_meta(r.product_id for r in records)
    if meta_by_id:
        logger.info("Enriched %d/%d samples with MongoDB title/brand.", len(meta_by_id), len(records))
    return [
        Sample(
            image_path=r.image_path,
            category=r.category,
            prompt=product_prompt(
                r.category,
                title=(meta_by_id.get(r.product_id) or {}).get("title"),
                brand=(meta_by_id.get(r.product_id) or {}).get("brand"),
            ),
        )
        for r in records
    ]


def _split_train_val(
    samples: List[Sample], val_ratio: float, seed: int
) -> Tuple[List[Sample], List[Sample]]:
    rng = random.Random(seed)
    shuffled = samples[:]
    rng.shuffle(shuffled)
    val_count = max(1, int(len(shuffled) * val_ratio)) if len(shuffled) > 10 else 1
    val = shuffled[:val_count]
    train = shuffled[val_count:]
    if not train:
        train, val = shuffled, []
    return train, val


def _clip_contrastive_loss(
    model: torch.nn.Module,
    images: torch.Tensor,
    texts: List[str],
    tokenizer,
    device: str,
) -> torch.Tensor:
    tokens = tokenizer(texts).to(device)
    image_features = model.encode_image(images)
    with torch.no_grad():
        text_features = model.encode_text(tokens)
    image_features = image_features / image_features.norm(dim=-1, keepdim=True)
    text_features = text_features / text_features.norm(dim=-1, keepdim=True)
    logit_scale = model.logit_scale.exp()
    logits = logit_scale * image_features @ text_features.T
    labels = torch.arange(images.shape[0], device=device)
    loss_i = F.cross_entropy(logits, labels)
    loss_t = F.cross_entropy(logits.T, labels)
    return (loss_i + loss_t) / 2


@torch.no_grad()
def _evaluate(
    model: torch.nn.Module,
    loader: DataLoader,
    tokenizer,
    device: str,
) -> float:
    if len(loader.dataset) == 0:  # type: ignore[arg-type]
        return 0.0
    model.eval()
    total = 0.0
    batches = 0
    for images, texts in loader:
        images = images.to(device)
        loss = _clip_contrastive_loss(model, images, list(texts), tokenizer, device)
        total += float(loss.item())
        batches += 1
    return total / max(batches, 1)


def _save_checkpoint(
    model: torch.nn.Module,
    epoch: int,
    train_loss: float,
    val_loss: float,
    args: argparse.Namespace,
    categories: List[str],
) -> Path:
    CONFIG.checkpoints_dir.mkdir(parents=True, exist_ok=True)
    path = CONFIG.finetune_checkpoint_path
    payload = {
        "model_name": CONFIG.clip_model,
        "pretrained": CONFIG.clip_pretrained,
        "state_dict": model.state_dict(),
        "epoch": epoch,
        "train_loss": train_loss,
        "val_loss": val_loss,
        "categories": categories,
        "args": {
            "limit": args.limit,
            "epochs": args.epochs,
            "batch_size": args.batch_size,
            "lr": args.lr,
            "unfreeze_blocks": args.unfreeze_blocks,
        },
    }
    torch.save(payload, path)
    manifest = {
        "checkpoint": str(path),
        "model_name": CONFIG.clip_model,
        "pretrained": CONFIG.clip_pretrained,
        "epoch": epoch,
        "train_loss": train_loss,
        "val_loss": val_loss,
        "num_categories": len(categories),
        "saved_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    with CONFIG.finetune_manifest_path.open("w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
    return path


def finetune(args: argparse.Namespace) -> dict:
    records = artifacts.discover_images()
    if not records:
        raise SystemExit(f"No images under {CONFIG.images_dir}. Run the scraper first.")

    if args.limit is not None:
        rng = random.Random(args.seed)
        shuffled_records = records[:]
        rng.shuffle(shuffled_records)
        records = shuffled_records[: args.limit]

    samples = _records_to_samples(records)
    train_samples, val_samples = _split_train_val(samples, args.val_ratio, args.seed)
    categories = sorted({s.category for s in samples})

    device = args.device or _resolve_device()
    logger.info(
        "Fine-tune: %d train / %d val images, %d categories, device=%s",
        len(train_samples),
        len(val_samples),
        len(categories),
        device,
    )

    model, _, preprocess = open_clip.create_model_and_transforms(
        CONFIG.clip_model, pretrained=CONFIG.clip_pretrained
    )
    trainable_params = freeze_visual_except_last_blocks(model, args.unfreeze_blocks)
    model.to(device)
    tokenizer = open_clip.get_tokenizer(CONFIG.clip_model)

    train_loader = DataLoader(
        FashionClipDataset(train_samples, preprocess),
        batch_size=args.batch_size,
        shuffle=True,
        num_workers=args.num_workers,
        pin_memory=device.startswith("cuda"),
    )
    val_loader = (
        DataLoader(
            FashionClipDataset(val_samples, preprocess),
            batch_size=args.batch_size,
            shuffle=False,
            num_workers=args.num_workers,
        )
        if val_samples
        else None
    )

    optimizer = torch.optim.AdamW(
        [p for p in model.parameters() if p.requires_grad],
        lr=args.lr,
        weight_decay=1e-4,
    )

    logger.info("Trainable parameters: %s", f"{trainable_params:,}")

    best_val = float("inf")
    last_train_loss = 0.0
    last_val_loss = 0.0

    for epoch in range(1, args.epochs + 1):
        model.train()
        running = 0.0
        steps = 0
        pbar = tqdm(train_loader, desc=f"epoch {epoch}/{args.epochs}", file=None)
        for images, texts in pbar:
            images = images.to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = _clip_contrastive_loss(model, images, list(texts), tokenizer, device)
            loss.backward()
            optimizer.step()
            running += float(loss.item())
            steps += 1
            pbar.set_postfix(loss=f"{loss.item():.4f}")

        last_train_loss = running / max(steps, 1)
        last_val_loss = (
            _evaluate(model, val_loader, tokenizer, device) if val_loader else last_train_loss
        )
        logger.info(
            "Epoch %d/%d — train_loss=%.4f val_loss=%.4f",
            epoch,
            args.epochs,
            last_train_loss,
            last_val_loss,
        )
        if last_val_loss < best_val:
            best_val = last_val_loss

    ckpt_path = _save_checkpoint(
        model,
        args.epochs,
        last_train_loss,
        last_val_loss,
        args,
        categories,
    )
    logger.info("Saved checkpoint to %s", ckpt_path)
    logger.info("Next: python embed_dataset.py --force && python vector_index.py build")
    return {
        "checkpoint": str(ckpt_path),
        "train_loss": last_train_loss,
        "val_loss": last_val_loss,
        "train_images": len(train_samples),
        "val_images": len(val_samples),
    }


def _resolve_device() -> str:
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Light CLIP fine-tune on Lookie images.")
    parser.add_argument(
        "--limit",
        type=int,
        default=DEFAULT_LIMIT,
        help=f"Max images to use (default {DEFAULT_LIMIT}; full dataset if 0).",
    )
    parser.add_argument("--epochs", type=int, default=DEFAULT_EPOCHS)
    parser.add_argument("--batch-size", type=int, default=DEFAULT_BATCH_SIZE)
    parser.add_argument("--lr", type=float, default=DEFAULT_LR)
    parser.add_argument(
        "--unfreeze-blocks",
        type=int,
        default=DEFAULT_UNFREEZE_BLOCKS,
        help="Number of last ViT blocks to train (default 1).",
    )
    parser.add_argument("--val-ratio", type=float, default=DEFAULT_VAL_RATIO)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--device", type=str, default="")
    parser.add_argument("--num-workers", type=int, default=CONFIG.num_workers)
    return parser.parse_args()


def main() -> None:
    args = _parse_args()
    if args.limit == 0:
        args.limit = None
    summary = finetune(args)
    logger.info("Done. %s", summary)


if __name__ == "__main__":
    main()
