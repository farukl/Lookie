# Loki AI Service — Visual Search Engine (Phase 2)

The "visual brain" of Loki: a **CLIP + FAISS** powered fashion similarity
engine. It turns the Phase 1 scraped image dataset into image embeddings,
builds a FAISS vector index, and answers _"given an image, find the top-K
visually similar products"_.

> Isolated by design. This service does **not** modify the Phase 1 scraper or
> the Node backend. It reads images from `data/images/` and the shared MongoDB,
> and exposes a thin bridge for Node to call.

---

## Pipeline overview

```
data/images/{category}/{productId}.{ext}
        │
        ▼
 embed_dataset.py ──► artifacts/embeddings.npy   (float32 (N, D), normalized)
                      artifacts/image_ids.json   (row i  -> productId)
                      artifacts/metadata.json    (productId, imagePath, category, position)
        │
        ▼
 vector_index.py ──► artifacts/faiss.index       (cosine / inner-product)
        │
        ▼
 bridge.py        ──► generate_embedding(image) / search_similar(embedding)
                      (CLI prints JSON for Node child_process)
```

## Modules

| File              | Responsibility                                                        |
| ----------------- | --------------------------------------------------------------------- |
| `config.py`       | Paths, model + performance settings (env-driven)                      |
| `clip_model.py`   | Load pretrained CLIP (`open_clip`); batch image/text embeddings        |
| `artifacts.py`    | Dataset discovery + embedding artifact I/O                            |
| `embed_dataset.py`| Task 2 — batch embed dataset, dedup, deterministic order, progress/ETA |
| `vector_index.py` | Task 3 — build/load FAISS index + `search(query, top_k)`              |
| `db.py`           | Task 5 — Mongo embedding refs + product enrichment (no duplication)   |
| `bridge.py`       | Task 4 — `generate_embedding` / `search_similar` + JSON CLI for Node  |
| `finetune_clip.py`| Optional — light CLIP fine-tune on `data/images/` (category prompts) |

---

## Setup

```bash
cd backend/ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # adjust if needed
```

The first run downloads the pretrained CLIP weights (~350 MB for ViT-B-32).

---

## Usage

### 0. (Optional) Light fine-tune CLIP on your dataset

Trains only the last visual ViT block (+ projection) with image–text contrastive
loss. Category folder names become prompts (`jeans` → `"a photo of jeans clothing"`).

```bash
python finetune_clip.py                  # default: 3000 images, 1 epoch
python finetune_clip.py --limit 0        # full dataset (slower)
python finetune_clip.py --limit 256 --epochs 1   # quick smoke test
```

Writes `artifacts/checkpoints/clip-finetuned.pt`. `clip_model.py` loads it
automatically when present (override with `CLIP_CHECKPOINT=`).

After fine-tuning, rebuild embeddings and the FAISS index (step 1–2 below).

### 1. Generate embeddings for the dataset

```bash
python embed_dataset.py                 # incremental (skips already-embedded)
python embed_dataset.py --batch-size 64 # tune throughput
python embed_dataset.py --force         # recompute everything
python embed_dataset.py --no-db         # skip MongoDB enrichment
```

Outputs `artifacts/embeddings.npy`, `image_ids.json`, `metadata.json` and
updates each product doc in MongoDB with an `embedding` reference.

### 2. Build the FAISS index

```bash
python vector_index.py build
python vector_index.py info
```

### 3. Search (the visual brain)

```bash
# End-to-end: image -> top 10 similar products (clean JSON on stdout)
python bridge.py search --image /path/to/query.jpg --top-k 10

# Just the embedding for an image
python bridge.py embed --image /path/to/query.jpg
```

---

## Node ↔ Python integration

The bridge prints a single JSON object on **stdout** (logs go to stderr), so
Node can call it with `child_process` — no extra service to run:

```js
const { execFile } = require("child_process");

function searchSimilar(imagePath, topK = 10) {
  return new Promise((resolve, reject) => {
    execFile(
      "python",
      ["bridge.py", "search", "--image", imagePath, "--top-k", String(topK)],
      { cwd: __dirname /* ai-service dir */ },
      (err, stdout) => {
        if (err) return reject(err);
        resolve(JSON.parse(stdout));
      }
    );
  });
}
```

A ready-made helper is provided at
`backend/src/services/ai/visualSearchBridge.js` (not wired into any route yet).

---

## Performance & design notes

- **Pretrained by default** — optional light fine-tune via `finetune_clip.py`.
- **Batching** — `EMBED_BATCH_SIZE` controls throughput; scales to 10k+ images.
- **No recompute** — already-embedded products are skipped; `--force` to rebuild.
- **Deterministic ordering** — images sorted by `(category, productId)`; existing
  rows are preserved and new ones appended, keeping FAISS positions stable.
- **Cosine similarity** — embeddings are L2-normalized, so `IndexFlatIP` ==
  cosine. Flat index is exact and fine for 10k–100k; switch to IVF for millions.
- **No data duplication** — products live in MongoDB; we only add an `embedding`
  reference sub-document.
