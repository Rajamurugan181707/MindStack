# MindStack — AI Knowledge Management Platform

**MindStack** is a full-stack, production-quality AI Knowledge Management Platform built to unify, organize, semantically search, compare, connect, and query knowledge saved across multiple AI platforms (**ChatGPT**, **Google Gemini**, **Claude**, **Perplexity**, and other AI models) in one centralized, privacy-first workspace.

---

## Core Capabilities

1. **Unified AI Knowledge Vault** — Save responses via manual copy-paste, Markdown/text import, or validated PDF/TXT/MD/JSON document upload. Supports CRUD, archive, favourites, filters, sorting, and personal notes.
2. **AI Smart Categorisation** — Automatically classifies saved content into domains (e.g., *Programming*, *AI & Machine Learning*, *Sports Analytics*, *Business*) and generates concise tags, with full manual override support.
3. **Vector Semantic Search** — Embeds every entry into dense semantic vectors for natural-language retrieval by meaning, paired with persistent search history.
4. **RAG Knowledge Assistant** — Retrieves relevant entries strictly from your vault, synthesizes combined answers, and cites the exact original sources used. Never fabricates saved sources—explicitly tells you when information is unavailable.
5. **Cross-AI Comparison** — Compare 2–5 saved AI responses side-by-side on similarities, differences, completeness indicators, missing information, potential contradictions, and accuracy indicators (transparently distinguishing AI assessments from independently verified facts).
6. **Semantic Duplicate Detection & Merge** — Finds overlapping/duplicate saved entries via embedding cosine similarity, displays common vs. unique points, and allows clean merging or keeping separate.
7. **AI Summarisation** — Converts lengthy responses into Short Summary, Bullet Notes, Key Takeaways, Important Concepts, and Revision Notes while preserving the original response untouched.
8. **Connected Knowledge Map** — Discovers semantic relationships and connected knowledge clusters via graph analysis (`networkx`), visualized in an interactive SVG knowledge map with 1-click "Save as Collection".
9. **Collections, Analytics & Privacy Controls** — Curated collections, visual analytics dashboards, bcrypt + JWT auth with strict user-level data isolation, Local-Only AI privacy mode, and full JSON export.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS, Framer Motion, Lucide Icons, Recharts, Vite
- **Backend:** Python, FastAPI, SQLAlchemy 2.x, Pydantic v2, PyJWT, bcrypt, pypdf, scikit-learn, NumPy, NetworkX
- **Database:** PostgreSQL (+ `pgvector` via `docker-compose.yml`) with zero-config local SQLite persistence for immediate development
- **AI & Embeddings:** Supports Gemini, OpenAI, and Anthropic APIs + `sentence-transformers` / `faiss-cpu`, with a transparent built-in local semantic embedding & extractive NLP fallback when external keys are not configured.

---

## Quick Start (Local Development)

### 1. Backend Setup

```bash
cd MindStack/backend
cp .env.example .env   # Optional: add GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, or PostgreSQL DATABASE_URL
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### 2. Frontend Setup

```bash
cd MindStack/frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Production Deployment with PostgreSQL + pgvector (Docker Compose)

```bash
cd MindStack
docker compose up --build -d
```

This launches:
- **PostgreSQL 16 + pgvector** on port `5432`
- **FastAPI Backend** on port `8000`
- **Nginx + React Frontend** on port `5173`

---

## Environment Variables (`backend/.env`)

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL (`postgresql+psycopg://...`) or SQLite URL | `sqlite:///./mindstack.db` |
| `JWT_SECRET_KEY` | Secret signing key for JWT sessions | dev default (change in prod) |
| `AI_PROVIDER` | `auto`, `gemini`, `openai`, or `anthropic` | `auto` |
| `GEMINI_API_KEY` | Optional Google Gemini API key (server-side only) | *(empty → transparent local fallback)* |
| `OPENAI_API_KEY` | Optional OpenAI API key (server-side only) | *(empty)* |
| `ANTHROPIC_API_KEY` | Optional Anthropic Claude API key (server-side only) | *(empty)* |
| `EMBEDDING_PROVIDER` | `auto`, `sentence-transformers`, `gemini`, `openai`, `local` | `auto` |
| `MAX_UPLOAD_SIZE_MB` | Maximum document upload size | `10` |

> **Security & Transparency:** API keys are stored strictly in backend environment variables and are never exposed to frontend code. When no external LLM key is provided (or when a user enables **Local-Only AI Privacy Mode**), MindStack transparently displays its active local engine status rather than pretending external AI calls succeeded.

---

## Running Automated Tests

```bash
cd MindStack/backend
pytest -v
```
