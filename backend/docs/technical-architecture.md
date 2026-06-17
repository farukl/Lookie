# Lookie Backend Technical Architecture (v1)

## 1) Image Upload Pipeline

1. Client uploads image to `POST /api/upload`.
2. `multer` keeps image in memory and validates type/size.
3. `imageAnalysisService` extracts fashion attributes.
4. Attributes are converted into searchable semantic text.
5. Embedding is produced (OpenAI or deterministic fallback).
6. Similarity search runs on Pinecone, or Mongo fallback scoring if unavailable.
7. Session and results are persisted in MongoDB for traceability.

## 2) Service Responsibilities

- `services/ai/imageAnalysisService.js`: AI-based attribute extraction.
- `services/embedding.js`: query/product embedding generation.
- `services/vector.js`: vector upsert/query and fallback similarity.
- `services/upload/uploadPipelineService.js`: end-to-end orchestration.

## 3) Data Model

- `ClothingItem`: indexable fashion product with attributes, source and pricing.
- `ImageSearchSession`: uploaded image metadata, extracted attributes and ranked results.

## 4) API Surface

- `GET /api/health` - health check.
- `POST /api/upload` - image analysis and similarity results.
- `POST /api/products` - add/index product.
- `POST /api/search` - semantic text similarity search.
- Legacy compatibility: `POST /add-product`, `POST /search`.

## 5) Explainability Notes

- Every upload is persisted as a search session.
- Returned attributes and similarity scores are exposed to the UI.
- Fallback paths are deterministic, making failure behavior auditable.
