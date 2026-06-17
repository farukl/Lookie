# Lookie backend image.
# Bundles Node (API) + Python (CLIP/FAISS AI bridge invoked via child_process),
# since Phase 2's bridge runs the Python service in-process from this container.
FROM node:20-bookworm-slim AS base

ENV NODE_ENV=production \
    PYTHONUNBUFFERED=1

WORKDIR /app

# System deps: Python for the AI service + CA certs for HTTPS.
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-venv python3-pip ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# ---- Node dependencies (cached layer) ----
COPY package*.json ./
RUN npm ci --omit=dev

# ---- Python AI-service dependencies in the venv the Node bridge expects ----
COPY ai-service/requirements.txt ./ai-service/requirements.txt
RUN python3 -m venv ai-service/.venv \
 && ai-service/.venv/bin/pip install --no-cache-dir --upgrade pip \
 && ai-service/.venv/bin/pip install --no-cache-dir -r ai-service/requirements.txt

# ---- Application source ----
COPY . .

EXPOSE 5001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:5001/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "app.js"]
