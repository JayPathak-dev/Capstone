# PAIMANA Hybrid Agentic RAG & Voice Assistant Architecture

## 1. Overview
The PAIMANA AI Assistant combines three governed intelligence layers orchestrated by a **LangGraph `StateGraph`** and powered locally by **Ollama (`qwen2.5:3b`)**:
1. **Structured Database Intelligence**: Parameterized SQLAlchemy 2.0 queries for budgets, expenditure, physical/financial progress, milestones, early-warning alerts, and saved vulnerability assessments.
2. **Document RAG Pipeline**: Local ingestion of `.pdf`, `.docx`, and `.txt` files (DPRs, inspection reports, environmental clearances, tender documents), chunked via `RecursiveCharacterTextSplitter`, embedded locally with `sentence-transformers/all-MiniLM-L6-v2`, and indexed in a persistent **FAISS** vector store with access-control filtering.
3. **ML Prediction Integration**: Direct controlled calls to the existing PAIMANA gradient-boosted cost/delay models and what-if deadline extension simulations.

## 2. Docker & Ollama Setup

### Start PostgreSQL, Ollama, and PAIMANA App
```bash
docker compose up -d postgres ollama
docker compose exec ollama ollama pull qwen2.5:3b
docker compose up --build -d paimana-app
```
Or run the idempotent init container:
```bash
docker compose up -d
```

### CPU vs. GPU Notes
- **CPU Deployment (Default)**: Works out of the box with `qwen2.5:3b` (approx. 2.0 GB model weight). For lower-memory systems, set `OLLAMA_MODEL=qwen2.5:1.5b` or `qwen2.5:0.5b` in `.env`.
- **NVIDIA GPU Deployment**: Uncomment the `deploy.resources.reservations.devices` block under `ollama` in `docker-compose.yml`.

### Shutdown
```bash
docker compose down
```
To preserve model weights (`ollama_data`), PostgreSQL data (`postgres_data`), and uploaded RAG documents/vectors (`paimana_rag_storage`), omit `-v`.

## 3. Local Development (Outside Docker)
1. Install Ollama locally and pull the model:
   ```bash
   ollama serve
   ollama pull qwen2.5:3b
   ```
2. Configure `.env`:
   ```env
   LLM_PROVIDER=ollama
   OLLAMA_BASE_URL=http://localhost:11434
   OLLAMA_MODEL=qwen2.5:3b
   ```
3. Note: Browser voice input (`SpeechRecognition`) and read-aloud (`SpeechSynthesis`) rely on Web Speech APIs supported in modern Chromium/Edge/Safari browsers and device voices; unsupported browsers fall back gracefully to text input and display clear status messages.
