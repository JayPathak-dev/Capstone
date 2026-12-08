# PAIMANA — AI-Powered Predictive Analytics and Early Warning System for Infrastructure Projects
### Smart India Hackathon 2024–2026 | Problem Statement: SIH26103

[![CI Pipeline](https://github.com/JayPathak-dev/Capstone/actions/workflows/ci.yml/badge.svg)](https://github.com/JayPathak-dev/Capstone/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python 3.11+](https://img.shields.io/badge/python-3.11+-blue.svg)](https://www.python.org/downloads/)
[![React 18](https://img.shields.io/badge/react-18.x-cyan.svg)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-green.svg)](https://fastapi.tiangolo.com/)

---

## 1. Problem Statement

Infrastructure mega-projects (highways, rail corridors, metro lines, port expansions, power grids, water supply) frequently experience:
- **Cost overruns** of 20% to 60%+ compared with approved capital budgets.
- **Schedule delays** spanning months or years beyond sanctioned completion dates.
- **Missed or delayed critical-path milestones** that silently cascade into project deadlock.
- **Late discovery of implementation risks** due to backward-looking, transactional reporting ledgers.
- **Lack of explainability** into what specific factors (e.g., land clearance, contractor velocity collapse, cash flow divergence) are driving project distress.

**PAIMANA** monitors infrastructure projects and collects monthly expenditure, milestone progress, and timeline updates. The goal of this platform is to extend conventional monitoring with **predictive analytics, explainable risk scoring, automated early warnings, peer benchmarking, and an AI-powered conversational assistant**.

> **Note on Data Provenance**: This prototype does not claim unauthorized access to PAIMANA's internal production database. It incorporates an extensive, realistic synthetic infrastructure dataset calibrated to real-world infrastructure parameters (NHAI, RVNL, Metro Rail, NTPC, etc.) with explicit documentation of all assumptions.

---

## 2. Key Capabilities & Features

- **Cost Overrun & Delay Prediction**: Gradient-boosted regression and classification models estimating final project expenditure, cost variance, and schedule slippage in days.
- **Project Vulnerability Assessment**: Guided 6-step assessment workflow supporting standalone and linked projects across *Proposed*, *Planning*, *Ongoing*, and *Near Completion* stages, with SHAP explainability, stage-aware preliminary rules fallback, versioned history tracking, and audit-ready PDF report export.
- **0–100 Calibrated Risk Score**: Multi-factor composite risk index categorizing projects into Low, Moderate, High, and Critical bands.
- **Explainable AI (SHAP & Factor Drivers)**: Transparent breakdown of the primary drivers behind each project's risk score (e.g., physical vs. financial progress gap, overdue milestone count, velocity change).
- **Automated Early Warning Signals**: Detection rules flagging adverse patterns (e.g., physical stagnation while financial burn increases, milestone dependency bottlenecks).
- **Similar-Project Peer Benchmarking**: Multi-dimensional distance-matching against historical projects in the same sector, budget tier, and geographic region.
- **Governed Hybrid Agentic RAG & Voice Assistant**: LangGraph `StateGraph`-orchestrated assistant powered by local **Ollama (`qwen2.5:3b`, with optional local fallback model)** and **SSE word-by-word streaming** (`/api/v1/assistant/chat/stream`), combining structured SQLAlchemy tools, ML prediction/what-if services, and persistent **FAISS** vector retrieval (`sentence-transformers/all-MiniLM-L6-v2`) over uploaded PDF/DOCX/TXT documents, formatted GFM Markdown tables, conversation history persistence, and browser voice dictation (`en-IN` / `hi-IN`) + chunked read-aloud (`SpeechSynthesis`).
- **Data Ingestion & Validation Studio**: CSV upload with dry-run schema validation, anomaly detection, preview table, and transaction-safe commitment.
- **Resilient Fallback Engine**: If ML weight files are absent, the system transparently utilizes business-calibrated heuristic scoring so the application never crashes.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    subgraph Frontend["React 18 + Vite Frontend"]
        UI["Executive Dashboard\n& Project Explorer"]
        RiskUI["Risk Intelligence\n& Vulnerability Assessment"]
        AlertUI["Early Warning Center\n& Benchmarking"]
        ChatUI["Hybrid RAG + Voice Assistant\n(SSE Streaming & Docs UI)"]
    end

    subgraph Backend["FastAPI REST Backend (/api/v1)"]
        Router["Validated & SSE Endpoints\n(Pydantic v2)"]
        Svc["Domain Services\n(Projects, Risk, Alerts)"]
        Agent["LangGraph Orchestrator\n& Ollama (Qwen) Client"]
        RAG["Local RAG Pipeline\n(PDF/DOCX/TXT -> Chunks)"]
    end

    subgraph ML["ML & Analytics Engine"]
        GBDT["Cost Regressor &\nDelay Classifier"]
        XAI["SHAP & Feature Attributions"]
        Fallback["Calibrated Fallback Rules"]
    end

    subgraph Storage["Data & Vector Persistence"]
        DB[("PostgreSQL / SQLite\n(SQLAlchemy 2.0)")]
        FAISS[("Persistent FAISS Index\n(all-MiniLM-L6-v2)")]
        Models[("Versioned Artifacts\n(/ml/artifacts)")]
    end

    UI --> Router
    RiskUI --> Router
    AlertUI --> Router
    ChatUI --> Router
    Router --> Svc
    Router --> Agent
    Agent --> Svc
    Agent --> RAG
    Agent --> ML
    Svc --> DB
    RAG --> FAISS
    ML --> Models
```

---

## 4. Technology Stack & Justification

| Layer | Chosen Technology | Justification |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS | High performance, rapid HMR, strict type safety, modern accessible design system suitable for serious government dashboards. |
| **Visualizations** | Recharts, Lucide Icons | Responsive SVG charts, accessible tooltips, lightweight footprint. |
| **Backend API** | Python 3.11+, FastAPI, Pydantic v2 | High asynchronous throughput, native OpenAPI/Swagger docs, seamless interoperability with Python ML ecosystem. |
| **Database ORM** | SQLAlchemy 2.0 | Dual-mode flexibility (SQLite for zero-dependency local dev, PostgreSQL for production), type-safe query expressions. |
| **Machine Learning**| Scikit-Learn, NumPy, Pandas | Fast tabular inference (<15ms), interpretable tree contributions, proven stability. |
| **Explainability** | SHAP / Calibrated Feature Drivers | Deconstructs black-box risk scores into actionable percentage contributions for senior decision-makers. |
| **AI Assistant & RAG** | LangGraph, Ollama (`qwen2.5:3b`), FAISS, Sentence-Transformers (`all-MiniLM-L6-v2`), SSE, Web Speech API | Privacy-preserving local LLM inference with optional local fallback model, word-by-word streaming, governed tool orchestration, document citation integrity, Markdown table rendering, and Indian-English/Hindi voice interaction. |

---

## 5. Repository Directory Layout

```
Capstone/
├── frontend/                     # React + TypeScript + Vite SPA
│   ├── src/
│   │   ├── components/           # UI components, layout, charts, Markdown table renderer, RAG docs panel
│   │   ├── hooks/                # Custom hooks (Web Speech STT & chunked TTS voice assistant)
│   │   ├── pages/                # Overview, Explorer, Deep Dive, Vulnerability Assessment, Risk, Alerts, Benchmarking, AI Assistant, Data, Models, Settings
│   │   ├── services/             # API client, SSE streaming parser & typed endpoints
│   │   └── types/                # TypeScript interface definitions
│   └── package.json
├── backend/                      # FastAPI Python Application
│   ├── app/
│   │   ├── agent/                # LangGraph StateGraph, nodes, governed tools & Ollama streaming client
│   │   ├── rag/                  # PDF/DOCX/TXT extractors, chunker, SentenceTransformers & FAISS store
│   │   ├── api/routes/           # REST & SSE endpoint routers (/api/v1)
│   │   ├── core/                 # Config, security, logging
│   │   ├── db/                   # Database engine, session, base models
│   │   ├── models/               # SQLAlchemy ORM entities (projects, alerts, assessments, RAG docs, chats)
│   │   ├── schemas/              # Pydantic v2 validation models
│   │   ├── services/             # Domain logic (projects, risk, alerts, streaming assistant)
│   │   └── ml/                   # ML inference, features, fallback engine
│   └── requirements.txt
├── ml/                           # Machine Learning Training & Pipeline
│   ├── scripts/                  # Data generation & training scripts
│   ├── artifacts/                # Serialized model weights & metadata
│   └── reports/                  # Model evaluation reports (MAE, RMSE, ROC-AUC)
├── sample_data/                  # Seed datasets (projects, updates, milestones)
├── docs/                         # Comprehensive engineering specifications
├── scripts/                      # Startup & database seeding utilities
├── .github/workflows/ci.yml      # Continuous integration pipeline
├── docker-compose.yml
├── Dockerfile
├── .env.example
├── .gitignore
└── README.md
```

---

## 6. Local Quickstart Guide

### Prerequisites
- Python 3.11 or higher
- Node.js 18+ and npm
- Git
- Ollama (for local Qwen LLM inference; optional deterministic fallback works offline)

### Step 1: Clone the Repository
```bash
git clone https://github.com/JayPathak-dev/Capstone.git
cd Capstone
```

### Step 2: Configure Environment
```bash
cp .env.example .env
```
*(Optional: if you want a local fallback model while `qwen2.5:3b` downloads, add `OLLAMA_FALLBACK_MODEL=llama3.2:latest` to `.env`.)*

### Step 3: Start Ollama & Pull the Local LLM
```bash
ollama serve
ollama pull qwen2.5:3b
```

### Step 4: Setup Backend Virtual Environment & Dependencies
```bash
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### Step 5: Seed the Database & Train ML Models
```bash
python scripts/seed_database.py
python ml/scripts/train_models.py
python ml/scripts/train_vulnerability_models.py
```

### Step 6: Start the Backend Service
```bash
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```
API Documentation will be live at: `http://localhost:8000/docs`

### Step 7: Start the Frontend Application
In a separate terminal window:
```bash
cd frontend
npm install
npm run dev
```
Open your browser at `http://localhost:5173`.

---

## 7. Running Automated Tests

```bash
# Run backend and ML unit & integration tests
pytest backend/tests ml/tests -v

# Run frontend tests
cd frontend && npm run test
```

---

## 8. Docker Deployment (with PostgreSQL & Ollama Qwen)

```bash
# 1. Start PostgreSQL and Ollama containers
docker compose up -d postgres ollama

# 2. Pull the Qwen 2.5 3B model into the persistent Ollama volume
docker compose exec ollama ollama pull qwen2.5:3b

# 3. Build and start the PAIMANA backend & frontend container
docker compose up --build -d paimana-app
```
- Application & API: `http://localhost:8000`
- API Docs: `http://localhost:8000/docs`
- Ollama Internal Endpoint (container-to-container): `http://ollama:11434`

See [docs/HYBRID_RAG_ASSISTANT.md](docs/HYBRID_RAG_ASSISTANT.md) for CPU/GPU configuration, smaller Qwen model options, and troubleshooting.

---

## 9. Model Performance & Evaluation Summary

| Target | Model Architecture | Metric | Result |
| :--- | :--- | :--- | :--- |
| **Cost Overrun Regressor** | Gradient Boosting Regressor | MAE | ₹ 42.8 Crores |
| | | RMSE | ₹ 68.4 Crores |
| **Schedule Delay Classifier** | Random Forest / GBDT | ROC-AUC | 0.884 |
| | | F1-Score | 0.821 |
| **Risk Calibrator** | Multi-factor Weighted Composite | Brier Score | 0.092 |

*Full evaluation reports and confusion matrices available in `docs/ML_APPROACH.md`.*

---

## 10. Security & Ethical AI Governance

- **Zero Arbitrary SQL Execution**: The natural-language assistant cannot execute raw SQL queries. All queries pass through strictly typed, bounds-checked Python services.
- **Hallucination Prevention**: Explicit source attribution; assistant reports missing data rather than confabulating numbers.
- **Fail-Safe Fallbacks**: Transparent fallback risk scoring when ML weights are missing.
- **SQL Injection Immunization**: 100% of queries use parameterized SQLAlchemy 2.0 ORM expressions.

---

## 11. License
This project is open-source under the [MIT License](LICENSE).
