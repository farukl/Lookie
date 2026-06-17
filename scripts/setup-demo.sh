#!/usr/bin/env bash
#
# Lookie demo setup (no ScrapingBee needed).
#
# Builds a small catalog from the real clothing images already in
# backend-python/dataset/train, generates CLIP embeddings + FAISS index, and
# seeds MongoDB so you can immediately try the visual search end-to-end.
#
# Prereqs: MongoDB running on $MONGO_URI, and backend/ai-service/.venv set up.
#
# Usage:  bash scripts/setup-demo.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/backend-python/dataset/train"
DEST="$ROOT/data/images"
PER_CAT="${PER_CAT:-12}"
CATS="${CATS:-tshirt jacket pants shoes}"

echo "==> 1/4 Building demo catalog from real images (per category: $PER_CAT)"
for cat in $CATS; do
  [ -d "$SRC/$cat" ] || { echo "   skip $cat (no source)"; continue; }
  mkdir -p "$DEST/$cat"
  i=1
  for f in "$SRC/$cat"/*; do
    [ -f "$f" ] || continue
    ext="${f##*.}"
    cp -f "$f" "$DEST/$cat/${cat}-${i}.${ext}"
    i=$((i+1))
    [ "$i" -gt "$PER_CAT" ] && break
  done
  echo "   $cat: $((i-1)) images"
done

echo "==> 2/4 Generating CLIP embeddings"
cd "$ROOT/backend/ai-service"
# shellcheck disable=SC1091
source .venv/bin/activate
python embed_dataset.py --no-db --force
echo "==> 3/4 Building FAISS index"
python vector_index.py build
deactivate

echo "==> 4/4 Seeding MongoDB products"
cd "$ROOT/backend"
node scripts/seedFromImages.js

echo ""
echo "Demo ready. Now start the servers:"
echo "  Terminal 1:  cd backend  && node app.js"
echo "  Terminal 2:  cd frontend && npm install && npm run dev"
echo "Then open the Vite URL and upload an image (e.g. backend-python/dataset/demo_user/user1.png)."
