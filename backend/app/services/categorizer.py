import re
from collections import Counter

from app.services.ai_provider import ai_provider
from app.services.embeddings import STOPWORDS, tokenize

CATEGORY_TAXONOMY: dict[str, dict] = {
    "Programming": {
        "color": "#6366F1",
        "keywords": {
            "react", "reactjs", "typescript", "javascript", "python", "java", "golang", "rust", "cpp",
            "fastapi", "django", "flask", "nodejs", "express", "nextjs", "tailwind", "css", "html",
            "api", "rest", "graphql", "sql", "postgresql", "database", "git", "github", "docker",
            "kubernetes", "algorithm", "algorithms", "recursion", "async", "hooks", "component",
            "components", "frontend", "backend", "debugging", "refactor", "microservice", "code",
            "programming", "software", "compiler", "linux", "bash", "vite", "webpack", "testing",
        },
    },
    "AI & Machine Learning": {
        "color": "#A855F7",
        "keywords": {
            "machine", "learning", "supervised", "unsupervised", "reinforcement", "neural", "network",
            "deep", "llm", "transformer", "attention", "rag", "embedding", "embeddings", "vector",
            "faiss", "pgvector", "pytorch", "tensorflow", "scikit", "sklearn", "gradient", "descent",
            "backpropagation", "classification", "regression", "clustering", "overfitting", "prompt",
            "fine-tuning", "agent", "agents", "chatgpt", "gemini", "claude", "perplexity", "nlp",
            "vision", "diffusion", "xgboost", "random forest", "hyperparameter", "inference",
        },
    },
    "Sports Analytics": {
        "color": "#10B981",
        "keywords": {
            "cricket", "ipl", "t20", "odi", "wicket", "wickets", "batting", "bowling", "innings",
            "strike rate", "economy", "overs", "pitch", "run rate", "match", "sports", "football",
            "soccer", "basketball", "tennis", "sabermetrics", "xg", "expected goals", "win probability",
            "player", "athlete", "stadium", "tournament", "fantasy", "draft", "analytics",
        },
    },
    "Data Science": {
        "color": "#06B6D4",
        "keywords": {
            "pandas", "numpy", "matplotlib", "seaborn", "plotly", "statistics", "statistical",
            "hypothesis", "bayesian", "distribution", "correlation", "variance", "p-value", "etl",
            "warehouse", "snowflake", "bigquery", "tableau", "powerbi", "timeseries", "forecasting",
            "visualization", "eda", "dataframe", "dataset", "metrics", "kpi",
        },
    },
    "Business": {
        "color": "#F59E0B",
        "keywords": {
            "business", "strategy", "strategies", "startup", "saas", "revenue", "pricing", "market",
            "marketing", "growth", "customer", "retention", "churn", "cac", "ltv", "arr", "mrr",
            "sales", "funnel", "gtm", "go-to-market", "moat", "competitive", "swot", "okr", "roadmap",
            "monetization", "enterprise", "b2b", "b2c", "leadership", "management", "pitch", "investor",
        },
    },
    "System Design & Cloud": {
        "color": "#3B82F6",
        "keywords": {
            "architecture", "scalability", "load balancer", "cdn", "sharding", "replication", "kafka",
            "queue", "redis", "caching", "aws", "gcp", "azure", "terraform", "ci/cd", "devops",
            "distributed", "consensus", "latency", "throughput", "availability", "fault", "security",
            "zero-trust", "encryption", "tls", "serverless", "cloud",
        },
    },
    "Finance & Economics": {
        "color": "#22C55E",
        "keywords": {
            "finance", "investing", "portfolio", "stock", "stocks", "equity", "valuation", "dcf",
            "ebitda", "cashflow", "dividend", "bond", "inflation", "interest", "macroeconomics",
            "gdp", "budget", "accounting", "tax", "compound", "risk", "hedge", "etf",
        },
    },
    "Design & UX": {
        "color": "#EC4899",
        "keywords": {
            "design", "ui", "ux", "figma", "typography", "wireframe", "prototype", "accessibility",
            "contrast", "spacing", "layout", "branding", "color", "palette", "usability", "interaction",
            "motion", "animation", "design system",
        },
    },
    "Science & Engineering": {
        "color": "#14B8A6",
        "keywords": {
            "physics", "chemistry", "biology", "quantum", "genetics", "neuroscience", "climate",
            "energy", "thermodynamics", "calculus", "linear algebra", "matrix", "eigenvalue",
            "research", "experiment", "hypothesis", "scientific", "engineering", "robotics",
        },
    },
    "Productivity & Learning": {
        "color": "#8B5CF6",
        "keywords": {
            "study", "revision", "spaced repetition", "exam", "college", "thesis", "habit", "habits",
            "focus", "deep work", "time management", "zettelkasten", "pkm", "note-taking", "workflow",
            "learning", "memory", "career", "interview", "resume",
        },
    },
}


def get_category_color(category_name: str) -> str:
    if category_name in CATEGORY_TAXONOMY:
        return CATEGORY_TAXONOMY[category_name]["color"]
    palette = ["#6366F1", "#8B5CF6", "#06B6D4", "#10B981", "#F59E0B", "#EC4899", "#3B82F6", "#14B8A6"]
    return palette[sum(ord(c) for c in category_name) % len(palette)]


def categorize_content(title: str, content: str, allow_external: bool = True) -> dict:
    """
    Uses configured LLM if available & allowed; falls back transparently to
    semantic taxonomy matching + TF-based tag extraction.
    """
    sample = f"Title: {title}\n\nContent:\n{content[:3500]}"
    category_list = ", ".join(CATEGORY_TAXONOMY.keys())

    if allow_external:
        result, mode = ai_provider.generate_json(
            system_prompt=(
                "You are MindStack's AI Smart Categoriser. Classify the saved AI response into one "
                f"concise topic category (preferring from: {category_list}, or a clear 1-3 word domain "
                "name if none fit) and generate 3 to 6 concise lowercase tags.\n"
                'Output JSON schema: {"category": "string", "tags": ["tag1", ...], "confidence": 0.0-1.0, "reasoning": "short sentence"}'
            ),
            user_prompt=sample,
            allow_external=allow_external,
            max_tokens=300,
        )
        if isinstance(result, dict) and result.get("category"):
            raw_tags = result.get("tags") or []
            clean_tags = [
                re.sub(r"[^a-z0-9+# -]", "", str(t).strip().lower()).strip()
                for t in raw_tags
                if str(t).strip()
            ][:6]
            return {
                "category": str(result["category"]).strip()[:100],
                "tags": list(dict.fromkeys([t for t in clean_tags if t])),
                "confidence": max(0.5, min(0.99, float(result.get("confidence", 0.88)))),
                "ai_mode": mode,
                "reasoning": str(result.get("reasoning", "Categorized using connected LLM.")),
            }

    # Local intelligent taxonomy & keyword extraction fallback
    full_text = f"{title} {title} {content}".lower()
    tokens = tokenize(full_text)
    token_counts = Counter(tokens)

    scores: dict[str, tuple[float, list[str]]] = {}
    for cat_name, spec in CATEGORY_TAXONOMY.items():
        score = 0.0
        matched_kw: list[str] = []
        for kw in spec["keywords"]:
            if " " in kw:
                if kw in full_text:
                    score += 3.5
                    matched_kw.append(kw)
            else:
                cnt = token_counts.get(kw, 0)
                if cnt > 0:
                    score += min(3.0, 1.2 + 0.5 * cnt)
                    matched_kw.append(kw)
        if score > 0:
            scores[cat_name] = (score, matched_kw)

    if scores:
        # Boost Sports Analytics if cricket/sports signals are present alongside ML/analytics
        if "Sports Analytics" in scores and any(k in full_text for k in ("cricket", "ipl", "batting", "bowling", "sports", "football")):
            s_val, s_kw = scores["Sports Analytics"]
            scores["Sports Analytics"] = (s_val * 1.45, s_kw)

        ranked = sorted(scores.items(), key=lambda item: item[1][0], reverse=True)
        best_cat, (best_score, matched_kw) = ranked[0]
        second_score = ranked[1][1][0] if len(ranked) > 1 else 0.0
        margin = best_score / (best_score + second_score + 1.5)
        confidence = round(min(0.94, max(0.58, 0.55 + margin * 0.42)), 2)
        reasoning = (
            f"Matched domain signals ({', '.join(matched_kw[:4])}) using local taxonomy classifier."
        )
    else:
        best_cat = "General Knowledge"
        matched_kw = []
        confidence = 0.52
        reasoning = "No specialized domain keywords exceeded threshold; assigned to General Knowledge."

    # Generate clean, relevant tags from matched domain keywords + high-frequency informative terms
    candidate_tags: list[str] = []
    for kw in matched_kw:
        if len(kw) >= 2 and kw not in candidate_tags:
            candidate_tags.append(kw)

    for word, _ in token_counts.most_common(15):
        if len(word) >= 3 and word not in STOPWORDS and not word.isdigit() and word not in candidate_tags:
            candidate_tags.append(word)
        if len(candidate_tags) >= 5:
            break

    return {
        "category": best_cat,
        "tags": candidate_tags[:5],
        "confidence": confidence,
        "ai_mode": "local-nlp-fallback",
        "reasoning": reasoning,
    }
