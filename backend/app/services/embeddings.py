import hashlib
import json
import math
import re
from collections import Counter
from typing import Optional

import httpx
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity as sk_cosine_similarity
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Embedding, SavedKnowledge

STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "your", "have", "are", "was", "were",
    "will", "would", "could", "should", "about", "into", "their", "there", "which", "when",
    "where", "what", "who", "how", "why", "can", "all", "any", "not", "but", "use", "using",
    "used", "also", "more", "most", "some", "such", "than", "then", "them", "they", "these",
    "those", "been", "being", "has", "had", "does", "did", "done", "each", "other", "only",
    "very", "just", "like", "make", "made", "many", "much", "over", "under", "between", "after",
    "before", "during", "through", "while", "because", "here", "find", "show", "saved", "notes",
    "note", "information", "previous", "explanation", "related", "entry", "entries", "response",
    "responses", "month", "week", "yesterday", "today", "last", "recent", "please", "give",
}

# Semantic concept clusters allow local embeddings to connect related vocabulary
# even when exact keywords differ (e.g., "machine learning" <-> "supervised" <-> "scikit-learn").
SEMANTIC_CONCEPTS: dict[str, set[str]] = {
    "concept_machine_learning": {
        "machine", "learning", "ml", "supervised", "unsupervised", "reinforcement", "classification",
        "regression", "clustering", "neural", "network", "deep", "gradient", "descent", "backpropagation",
        "overfitting", "regularization", "scikit", "sklearn", "pytorch", "tensorflow", "keras", "xgboost",
        "random", "forest", "svm", "decision", "tree", "feature", "training", "validation", "inference",
        "transformer", "embedding", "embeddings", "vector", "rag", "llm", "fine", "tuning", "prediction",
        "predictive", "model", "models", "dataset", "accuracy", "precision", "recall", "f1",
    },
    "concept_programming_web": {
        "react", "reactjs", "typescript", "javascript", "frontend", "component", "components", "hooks",
        "usestate", "useeffect", "redux", "nextjs", "vite", "tailwind", "css", "html", "dom", "spa",
        "props", "state", "jsx", "tsx", "browser", "web", "ui", "ux", "responsive", "router",
    },
    "concept_programming_backend": {
        "python", "fastapi", "django", "flask", "nodejs", "express", "api", "rest", "graphql", "backend",
        "server", "endpoint", "database", "sql", "postgresql", "postgres", "sqlite", "mongodb", "redis",
        "sqlalchemy", "orm", "authentication", "jwt", "oauth", "docker", "kubernetes", "microservice",
        "microservices", "architecture", "scalability", "caching", "async", "concurrency", "algorithm",
    },
    "concept_sports_analytics": {
        "cricket", "batting", "bowling", "wicket", "wickets", "innings", "overs", "strike", "rate",
        "economy", "ipl", "t20", "odi", "test", "match", "player", "pitch", "stadium", "run", "runs",
        "sports", "sport", "athlete", "team", "league", "score", "win", "probability", "expected",
        "sabermetrics", "telemetry", "fantasy", "football", "soccer", "basketball", "tennis",
    },
    "concept_data_analytics": {
        "analytics", "analysis", "data", "pandas", "numpy", "matplotlib", "plotly", "visualization",
        "dashboard", "statistics", "statistical", "correlation", "hypothesis", "bayesian", "metric",
        "metrics", "kpi", "forecasting", "timeseries", "etl", "pipeline", "warehouse", "bi", "insight",
    },
    "concept_business_strategy": {
        "business", "strategy", "strategic", "startup", "saas", "revenue", "pricing", "market",
        "marketing", "growth", "customer", "customers", "churn", "retention", "acquisition", "cac",
        "ltv", "arr", "mrr", "moat", "competitive", "positioning", "gtm", "sales", "funnel", "product",
        "roadmap", "monetization", "investor", "pitch", "swot", "okr", "leadership", "operations",
    },
    "concept_finance": {
        "finance", "financial", "investing", "investment", "portfolio", "equity", "stock", "stocks",
        "valuation", "dcf", "ebitda", "cashflow", "budget", "accounting", "tax", "risk", "compound",
        "interest", "inflation", "macroeconomics", "market", "capital", "fund",
    },
    "concept_science_research": {
        "physics", "chemistry", "biology", "neuroscience", "quantum", "genetics", "climate", "energy",
        "research", "paper", "experiment", "scientific", "theory", "equation", "mathematics", "calculus",
        "linear", "algebra", "probability", "entropy",
    },
    "concept_design_product": {
        "design", "figma", "typography", "layout", "wireframe", "prototype", "accessibility", "a11y",
        "minimalist", "palette", "contrast", "spacing", "hierarchy", "interaction", "usability",
        "interface", "system", "branding",
    },
    "concept_productivity_learning": {
        "study", "learning", "memory", "spaced", "repetition", "revision", "exam", "college", "project",
        "productivity", "habit", "habits", "focus", "workflow", "pkm", "zettelkasten", "knowledge",
        "writing", "summary", "notes", "time", "management",
    },
}

DIM = 256


def tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-zA-Z0-9][a-zA-Z0-9+#._-]*", text.lower())
    cleaned: list[str] = []
    for tok in tokens:
        t = tok.strip("._-")
        if len(t) >= 2 and t not in STOPWORDS:
            cleaned.append(t)
    return cleaned


def stem_token(token: str) -> str:
    for suffix in ("ingly", "edly", "ation", "tion", "ment", "ness", "ities", "ity", "ing", "ied", "ies", "ers", "ed", "es", "s"):
        if len(token) > len(suffix) + 3 and token.endswith(suffix):
            return token[: -len(suffix)]
    return token


def extract_key_terms(text: str, top_n: int = 12) -> list[str]:
    tokens = tokenize(text)
    counts = Counter(tokens)
    return [word for word, _ in counts.most_common(top_n)]


class EmbeddingService:
    """
    Multi-backend semantic embedding engine:
    1. SentenceTransformers (if installed and enabled)
    2. Gemini / OpenAI Embedding API (if configured and allowed)
    3. Local deterministic Semantic Concept + Subword Hashing Vectorizer (256-d)
       paired with corpus TF-IDF hybrid similarity for accurate local semantic retrieval.
    """

    def __init__(self) -> None:
        self.settings = get_settings()
        self._st_model = None
        self._st_checked = False
        self._faiss_available = False
        try:
            import faiss  # type: ignore  # noqa: F401
            self._faiss_available = True
        except Exception:
            self._faiss_available = False

    def _try_load_sentence_transformer(self):
        if self._st_checked:
            return self._st_model
        self._st_checked = True
        pref = (self.settings.embedding_provider or "auto").lower()
        if pref not in ("auto", "sentence-transformers"):
            return None
        try:
            from sentence_transformers import SentenceTransformer  # type: ignore
            self._st_model = SentenceTransformer(self.settings.sentence_transformer_model)
        except Exception:
            self._st_model = None
        return self._st_model

    def active_backend(self, allow_external: bool = True) -> tuple[str, str]:
        pref = (self.settings.embedding_provider or "auto").lower()
        if pref in ("auto", "sentence-transformers"):
            if self._try_load_sentence_transformer() is not None:
                return "sentence-transformers", self.settings.sentence_transformer_model

        if allow_external:
            if pref in ("auto", "gemini") and self.settings.gemini_api_key.strip():
                return "gemini-embedding", "text-embedding-004"
            if pref in ("auto", "openai") and self.settings.openai_api_key.strip():
                return "openai-embedding", "text-embedding-3-small"

        index_label = "faiss" if self._faiss_available else "numpy-cosine"
        return f"local-semantic ({index_label})", "mindstack-concept-vector-256d"

    def content_hash(self, text: str) -> str:
        return hashlib.sha256(text.encode("utf-8")).hexdigest()

    def build_document_text(self, entry: SavedKnowledge) -> str:
        parts = [entry.title or ""]
        if entry.category and entry.category.name:
            parts.append(f"Category: {entry.category.name}")
        if entry.platform and entry.platform.name:
            parts.append(f"Platform: {entry.platform.name}")
        if entry.tags:
            parts.append("Tags: " + ", ".join(t.name for t in entry.tags))
        if entry.source_prompt:
            parts.append(entry.source_prompt)
        parts.append(entry.original_response or "")
        if entry.user_notes:
            parts.append(entry.user_notes)
        return "\n".join(p for p in parts if p).strip()

    def _embed_local_concept_vector(self, text: str) -> list[float]:
        vec = np.zeros(DIM, dtype=np.float32)
        tokens = tokenize(text)
        if not tokens:
            return vec.tolist()

        # First 40 dimensions reserved for semantic domain concepts (gives strong cross-vocabulary similarity)
        concept_keys = list(SEMANTIC_CONCEPTS.keys())
        token_set = set(tokens)
        stemmed_set = {stem_token(t) for t in tokens}

        for idx, concept in enumerate(concept_keys):
            vocab = SEMANTIC_CONCEPTS[concept]
            overlap = len(token_set & vocab) + 0.6 * len(stemmed_set & vocab)
            if overlap > 0:
                vec[idx] += float(math.log1p(overlap) * 2.2)

        # Remaining dimensions [40..255]: signed feature hashing of tokens, stems, bigrams & char 4-grams
        bucket_space = DIM - 40
        tf = Counter(tokens)
        for token, count in tf.items():
            weight = 1.0 + math.log(count)
            self._hash_add(vec, f"w:{token}", weight * 1.4, 40, bucket_space)
            stem = stem_token(token)
            if stem != token:
                self._hash_add(vec, f"s:{stem}", weight * 1.0, 40, bucket_space)
            # Subword char n-grams for morphological similarity
            if len(token) >= 4:
                for i in range(len(token) - 3):
                    self._hash_add(vec, f"c:{token[i:i+4]}", weight * 0.25, 40, bucket_space)

        # Bigrams for phrase semantics
        for i in range(len(tokens) - 1):
            bigram = f"b:{tokens[i]}_{tokens[i+1]}"
            self._hash_add(vec, bigram, 1.15, 40, bucket_space)

        norm = float(np.linalg.norm(vec))
        if norm > 1e-9:
            vec /= norm
        return vec.tolist()

    @staticmethod
    def _hash_add(vec: np.ndarray, key: str, weight: float, offset: int, size: int) -> None:
        digest = hashlib.blake2b(key.encode("utf-8"), digest_size=8).digest()
        val = int.from_bytes(digest, "little")
        bucket = offset + (val % size)
        sign = 1.0 if ((val >> 8) & 1) == 0 else -1.0
        vec[bucket] += sign * weight

    def embed_text(self, text: str, allow_external: bool = True) -> tuple[list[float], str, str]:
        provider, model = self.active_backend(allow_external=allow_external)

        if provider == "sentence-transformers" and self._st_model is not None:
            try:
                emb = self._st_model.encode([text], normalize_embeddings=True)[0]
                return emb.tolist(), provider, model
            except Exception:
                pass

        if provider == "gemini-embedding" and allow_external:
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:embedContent"
                payload = {"model": f"models/{model}", "content": {"parts": [{"text": text[:6000]}]}}
                with httpx.Client(timeout=15.0) as client:
                    resp = client.post(url, params={"key": self.settings.gemini_api_key.strip()}, json=payload)
                    resp.raise_for_status()
                    values = resp.json().get("embedding", {}).get("values")
                    if values:
                        arr = np.array(values, dtype=np.float32)
                        norm = float(np.linalg.norm(arr))
                        if norm > 1e-9:
                            arr /= norm
                        return arr.tolist(), provider, model
            except Exception:
                pass

        if provider == "openai-embedding" and allow_external:
            try:
                url = "https://api.openai.com/v1/embeddings"
                headers = {"Authorization": f"Bearer {self.settings.openai_api_key.strip()}"}
                payload = {"model": model, "input": text[:8000]}
                with httpx.Client(timeout=15.0) as client:
                    resp = client.post(url, headers=headers, json=payload)
                    resp.raise_for_status()
                    values = resp.json()["data"][0]["embedding"]
                    arr = np.array(values, dtype=np.float32)
                    norm = float(np.linalg.norm(arr))
                    if norm > 1e-9:
                        arr /= norm
                    return arr.tolist(), provider, model
            except Exception:
                pass

        index_label = "faiss" if self._faiss_available else "numpy-cosine"
        return (
            self._embed_local_concept_vector(text),
            f"local-semantic ({index_label})",
            "mindstack-concept-vector-256d",
        )

    def upsert_entry_embedding(self, db: Session, entry: SavedKnowledge, allow_external: bool = True) -> Embedding:
        doc_text = self.build_document_text(entry)
        doc_hash = self.content_hash(doc_text)
        existing = db.query(Embedding).filter(Embedding.knowledge_id == entry.id).first()
        if existing and existing.content_hash == doc_hash:
            return existing

        vec, provider, model = self.embed_text(doc_text, allow_external=allow_external and not entry.is_private)
        vec_json = json.dumps([round(float(x), 6) for x in vec])
        if existing:
            existing.provider = provider
            existing.model_name = model
            existing.dimensions = len(vec)
            existing.vector_json = vec_json
            existing.content_hash = doc_hash
            db.flush()
            return existing

        emb = Embedding(
            knowledge_id=entry.id,
            user_id=entry.user_id,
            provider=provider,
            model_name=model,
            dimensions=len(vec),
            vector_json=vec_json,
            content_hash=doc_hash,
        )
        db.add(emb)
        db.flush()
        return emb

    def get_entry_vectors(
        self, db: Session, entries: list[SavedKnowledge], allow_external: bool = True
    ) -> tuple[dict[int, np.ndarray], str]:
        if not entries:
            provider, _ = self.active_backend(allow_external=allow_external)
            return {}, provider

        ids = [e.id for e in entries]
        existing_map = {
            emb.knowledge_id: emb
            for emb in db.query(Embedding).filter(Embedding.knowledge_id.in_(ids)).all()
        }

        vectors: dict[int, np.ndarray] = {}
        provider_used = ""
        dirty = False

        for entry in entries:
            emb = existing_map.get(entry.id)
            if not emb:
                emb = self.upsert_entry_embedding(db, entry, allow_external=allow_external)
                dirty = True
            provider_used = emb.provider
            arr = np.array(json.loads(emb.vector_json), dtype=np.float32)
            norm = float(np.linalg.norm(arr))
            if norm > 1e-9:
                arr /= norm
            vectors[entry.id] = arr

        if dirty:
            db.commit()

        return vectors, provider_used

    def rank_entries(
        self,
        db: Session,
        entries: list[SavedKnowledge],
        query: str,
        allow_external: bool = True,
        limit: int = 12,
    ) -> tuple[list[tuple[SavedKnowledge, float, list[str]]], str]:
        if not entries:
            provider, _ = self.active_backend(allow_external=allow_external)
            return [], provider

        vectors, provider_used = self.get_entry_vectors(db, entries, allow_external=allow_external)
        q_vec_list, q_provider, _ = self.embed_text(query, allow_external=allow_external)
        q_vec = np.array(q_vec_list, dtype=np.float32)
        q_norm = float(np.linalg.norm(q_vec))
        if q_norm > 1e-9:
            q_vec /= q_norm

        # Also compute corpus TF-IDF cosine similarity for crisp lexical+phrase precision
        doc_texts = [self.build_document_text(e) for e in entries]
        tfidf_scores = np.zeros(len(entries), dtype=np.float32)
        try:
            vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True)
            matrix = vectorizer.fit_transform(doc_texts + [query])
            sims = sk_cosine_similarity(matrix[-1], matrix[:-1])[0]
            tfidf_scores = sims.astype(np.float32)
        except Exception:
            pass

        query_tokens = set(tokenize(query))
        query_stems = {stem_token(t) for t in query_tokens}

        scored: list[tuple[SavedKnowledge, float, list[str]]] = []
        for idx, entry in enumerate(entries):
            e_vec = vectors.get(entry.id)
            vec_sim = 0.0
            if e_vec is not None and e_vec.shape == q_vec.shape:
                vec_sim = max(0.0, float(np.dot(e_vec, q_vec)))
            elif e_vec is not None:
                # Re-embed locally if dimensions differed (e.g., provider switched)
                local_e = np.array(self._embed_local_concept_vector(doc_texts[idx]), dtype=np.float32)
                local_q = np.array(self._embed_local_concept_vector(query), dtype=np.float32)
                vec_sim = max(0.0, float(np.dot(local_e, local_q)))

            tfidf_sim = float(tfidf_scores[idx])
            # Hybrid semantic score combining dense concept/neural vector similarity + TF-IDF
            if provider_used.startswith("local-semantic"):
                combined = 0.62 * vec_sim + 0.38 * tfidf_sim
            else:
                combined = 0.78 * vec_sim + 0.22 * tfidf_sim

            # Title & tag semantic alignment boost
            title_tokens = set(tokenize(entry.title or ""))
            tag_tokens = {t.name.lower() for t in entry.tags}
            matched = sorted(
                (query_tokens & (title_tokens | tag_tokens | set(tokenize(entry.original_response))))
                | {t for t in query_tokens if stem_token(t) in {stem_token(x) for x in title_tokens}}
            )
            if query_tokens and (query_tokens & title_tokens or query_stems & {stem_token(t) for t in title_tokens}):
                combined = min(0.99, combined + 0.12)

            scored.append((entry, round(float(combined), 4), matched[:8]))

        scored.sort(key=lambda item: item[1], reverse=True)
        return scored[:limit], provider_used or q_provider

    def pairwise_similarity_matrix(
        self, db: Session, entries: list[SavedKnowledge], allow_external: bool = True
    ) -> tuple[np.ndarray, str]:
        n = len(entries)
        if n == 0:
            provider, _ = self.active_backend(allow_external=allow_external)
            return np.zeros((0, 0), dtype=np.float32), provider

        vectors, provider_used = self.get_entry_vectors(db, entries, allow_external=allow_external)
        doc_texts = [self.build_document_text(e) for e in entries]

        # Build dense matrix (aligning dimensions safely)
        first_dim = next(iter(vectors.values())).shape[0]
        aligned = []
        for idx, e in enumerate(entries):
            v = vectors[e.id]
            if v.shape[0] != first_dim:
                v = np.array(self._embed_local_concept_vector(doc_texts[idx]), dtype=np.float32)
                if v.shape[0] != first_dim:
                    v = np.resize(v, first_dim)
            aligned.append(v)

        mat = np.vstack(aligned)
        vec_sim = np.clip(mat @ mat.T, 0.0, 1.0)

        try:
            vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True)
            tfidf_mat = vectorizer.fit_transform(doc_texts)
            tfidf_sim = np.clip(sk_cosine_similarity(tfidf_mat), 0.0, 1.0)
            if provider_used.startswith("local-semantic"):
                sim = 0.58 * vec_sim + 0.42 * tfidf_sim
            else:
                sim = 0.78 * vec_sim + 0.22 * tfidf_sim
        except Exception:
            sim = vec_sim

        np.fill_diagonal(sim, 1.0)
        return sim.astype(np.float32), provider_used


embedding_service = EmbeddingService()
