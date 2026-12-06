import io
import os
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.seed import seed_default_platforms


@pytest.fixture(scope="module")
def client():
    tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp_db.close()
    engine = create_engine(f"sqlite:///{tmp_db.name}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    seed_default_platforms(db)
    db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c

    app.dependency_overrides.clear()
    engine.dispose()
    try:
        os.unlink(tmp_db.name)
    except OSError:
        pass


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_full_mindstack_workflow(client: TestClient):
    # 1. Health check
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    # 2. Register User A & User B
    reg_a = client.post(
        "/api/auth/register",
        json={"full_name": "Raja Test", "email": "raja@example.com", "password": "StrongPassword123"},
    )
    assert reg_a.status_code == 201
    token_a = reg_a.json()["access_token"]
    headers_a = auth_headers(token_a)

    reg_b = client.post(
        "/api/auth/register",
        json={"full_name": "Other User", "email": "other@example.com", "password": "StrongPassword456"},
    )
    assert reg_b.status_code == 201
    token_b = reg_b.json()["access_token"]
    headers_b = auth_headers(token_b)

    # Duplicate registration fails
    dup_reg = client.post(
        "/api/auth/register",
        json={"full_name": "Dup", "email": "raja@example.com", "password": "StrongPassword123"},
    )
    assert dup_reg.status_code == 409

    # Login succeeds
    login_a = client.post(
        "/api/auth/login",
        json={"email": "raja@example.com", "password": "StrongPassword123"},
    )
    assert login_a.status_code == 200

    # 3. Create Collection
    col_resp = client.post(
        "/api/collections",
        headers=headers_a,
        json={"name": "AI Research", "description": "Core ML & AI study notes", "color": "#6366F1"},
    )
    assert col_resp.status_code == 201
    collection_id = col_resp.json()["id"]

    # 4. AI Smart Categorisation checks (React -> Programming, Cricket -> Sports Analytics, Business -> Business)
    react_entry = client.post(
        "/api/knowledge",
        headers=headers_a,
        json={
            "title": "React Hooks & Component State Patterns",
            "original_response": (
                "In React, useState and useEffect manage component state and side effects. "
                "Prefer custom hooks for reusable frontend logic and TypeScript interfaces for props. "
                "Memoize expensive computations with useMemo only when profiling confirms a bottleneck."
            ),
            "platform_slug": "chatgpt",
            "auto_categorize": True,
        },
    )
    assert react_entry.status_code == 201
    assert react_entry.json()["category"]["name"] == "Programming"
    assert len(react_entry.json()["tags"]) >= 2

    cricket_entry = client.post(
        "/api/knowledge",
        headers=headers_a,
        json={
            "title": "Cricket Match Prediction Models & Strike Rate Analytics",
            "original_response": (
                "Cricket analytics uses batting strike rate, bowling economy, wicket probability, "
                "and pitch telemetry across IPL and T20 innings. Machine learning classification "
                "models like XGBoost and logistic regression predict win probability ball by ball."
            ),
            "platform_slug": "perplexity",
            "source_url": "https://www.perplexity.ai/search/cricket-analytics",
            "auto_categorize": True,
        },
    )
    assert cricket_entry.status_code == 201
    assert cricket_entry.json()["category"]["name"] == "Sports Analytics"

    business_entry = client.post(
        "/api/knowledge",
        headers=headers_a,
        json={
            "title": "SaaS Pricing & Go-To-Market Business Strategies",
            "original_response": (
                "Effective SaaS business strategies balance customer acquisition cost (CAC) against "
                "lifetime value (LTV). Usage-based pricing and tiered enterprise monetization reduce churn "
                "while building a defensible competitive moat and recurring revenue growth."
            ),
            "platform_slug": "gemini",
            "auto_categorize": True,
        },
    )
    assert business_entry.status_code == 201
    assert business_entry.json()["category"]["name"] == "Business"

    # 5. Add ML entries from ChatGPT & Claude for RAG, Cross-AI Comparison, Duplicates, and Connections
    ml_chatgpt = client.post(
        "/api/knowledge",
        headers=headers_a,
        json={
            "title": "Supervised Learning Fundamentals Explained",
            "original_response": (
                "Supervised learning trains machine learning models on labeled datasets where each input "
                "maps to a known target output. Common tasks include classification (spam detection, image recognition) "
                "and regression (house price prediction). Key algorithms include linear regression, decision trees, "
                "random forests, and neural networks. Always split data into training and validation sets to prevent overfitting."
            ),
            "platform_slug": "chatgpt",
            "collection_id": collection_id,
            "user_notes": "Great overview for ML exam revision.",
            "auto_categorize": True,
        },
    )
    assert ml_chatgpt.status_code == 201
    ml_id_1 = ml_chatgpt.json()["id"]

    ml_claude = client.post(
        "/api/knowledge",
        headers=headers_a,
        json={
            "title": "Supervised Learning & Python ML Libraries",
            "original_response": (
                "Supervised learning uses labeled input-output training pairs to learn a predictive mapping. "
                "In Python, scikit-learn provides clean APIs for regression, classification, cross-validation, "
                "and regularization, while PyTorch and TensorFlow excel at deep neural networks. "
                "For example, `model.fit(X_train, y_train)` trains an estimator while k-fold cross-validation evaluates generalization."
            ),
            "platform_slug": "claude",
            "collection_id": collection_id,
            "source_url": "https://claude.ai/chat/example",
            "auto_categorize": True,
        },
    )
    assert ml_claude.status_code == 201
    ml_id_2 = ml_claude.json()["id"]

    # Near-duplicate entry for duplicate detection & merge test
    ml_dup = client.post(
        "/api/knowledge",
        headers=headers_a,
        json={
            "title": "Supervised Learning Basics Copy",
            "original_response": (
                "Supervised learning trains machine learning models on labeled datasets where each input "
                "maps to a known target output. Common tasks include classification and regression. "
                "Key algorithms include linear regression, decision trees, random forests, and neural networks. "
                "Use gradient descent and cross-validation to avoid overfitting."
            ),
            "platform_slug": "gemini",
            "auto_categorize": True,
        },
    )
    assert ml_dup.status_code == 201
    ml_dup_id = ml_dup.json()["id"]

    # 6. Strict User-Level Isolation: User B cannot read or delete User A's entry
    iso_get = client.get(f"/api/knowledge/{ml_id_1}", headers=headers_b)
    assert iso_get.status_code == 404
    iso_del = client.delete(f"/api/knowledge/{ml_id_1}", headers=headers_b)
    assert iso_del.status_code == 404
    iso_list = client.get("/api/knowledge", headers=headers_b)
    assert iso_list.status_code == 200
    assert len(iso_list.json()) == 0

    # 7. View tracking, Favourite, Edit, Archive
    detail = client.get(f"/api/knowledge/{ml_id_1}", headers=headers_a)
    assert detail.status_code == 200
    assert detail.json()["view_count"] == 1

    fav = client.post(f"/api/knowledge/{ml_id_1}/favourite", headers=headers_a)
    assert fav.status_code == 200
    assert fav.json()["is_favourite"] is True

    # 8. AI Summarisation (preserves original_response)
    original_text = detail.json()["original_response"]
    summ = client.post(
        f"/api/knowledge/{ml_id_1}/summarize",
        headers=headers_a,
        json={"mode": "all"},
    )
    assert summ.status_code == 200
    s_data = summ.json()["summaries"]
    assert s_data["short_summary"]
    assert len(s_data["bullet_notes"]) >= 1
    assert len(s_data["key_takeaways"]) >= 1
    assert len(s_data["important_concepts"]) >= 1
    assert len(s_data["revision_notes"]) >= 1

    detail_after = client.get(f"/api/knowledge/{ml_id_1}?track_view=false", headers=headers_a)
    assert detail_after.json()["original_response"] == original_text

    # 9. Semantic Search
    search = client.post(
        "/api/search/semantic",
        headers=headers_a,
        json={"query": "Find the explanation about machine learning supervised classification I saved"},
    )
    assert search.status_code == 200
    hits = search.json()["results"]
    assert len(hits) >= 2
    top_titles = [h["entry"]["title"] for h in hits[:3]]
    assert any("Supervised Learning" in t for t in top_titles)

    # 10. RAG Knowledge Assistant (grounded answer + honest refusal for unknown topic)
    rag_ok = client.post(
        "/api/assistant/ask",
        headers=headers_a,
        json={"question": "Compare the explanations of supervised learning from my saved AI responses"},
    )
    assert rag_ok.status_code == 200
    assert rag_ok.json()["grounded"] is True
    assert len(rag_ok.json()["sources"]) >= 2

    rag_missing = client.post(
        "/api/assistant/ask",
        headers=headers_a,
        json={"question": "What are my medieval underwater origami recipes from 1402?"},
    )
    assert rag_missing.status_code == 200
    assert rag_missing.json()["grounded"] is False
    assert rag_missing.json()["sources"] == []

    # 11. Cross-AI Comparison
    comp = client.post(
        "/api/compare",
        headers=headers_a,
        json={"knowledge_ids": [ml_id_1, ml_id_2], "save_comparison": True},
    )
    assert comp.status_code == 200
    comp_data = comp.json()
    assert len(comp_data["similarities"]) >= 1
    assert len(comp_data["differences"]) >= 1
    assert len(comp_data["completeness"]) == 2
    assert len(comp_data["accuracy_indicators"]) == 2
    assert "NOT independently fact-checked" in comp_data["verification_notice"]

    # 12. Knowledge Connections Graph
    graph = client.get("/api/connections/graph?threshold=0.20", headers=headers_a)
    assert graph.status_code == 200
    g_data = graph.json()
    assert len(g_data["nodes"]) == 6
    assert len(g_data["edges"]) >= 2
    assert len(g_data["clusters"]) >= 1

    # 13. Duplicate Detection & Merge
    dup_scan = client.get("/api/duplicates/scan?threshold=0.55", headers=headers_a)
    assert dup_scan.status_code == 200
    pairs = dup_scan.json()["pairs"]
    assert len(pairs) >= 1
    assert any(
        {p["entry_a"]["id"], p["entry_b"]["id"]} == {ml_id_1, ml_dup_id}
        for p in pairs
    )

    merged = client.post(
        "/api/duplicates/merge",
        headers=headers_a,
        json={"primary_id": ml_id_1, "secondary_id": ml_dup_id},
    )
    assert merged.status_code == 200
    assert "Merged from" in merged.json()["original_response"]
    assert client.get(f"/api/knowledge/{ml_dup_id}", headers=headers_a).status_code == 404

    # 14. Document Upload Validation & Extraction
    txt_upload = client.post(
        "/api/knowledge/upload-extract",
        headers=headers_a,
        files={"file": ("react_notes.md", io.BytesIO(b"# React Patterns\nUse hooks and TypeScript for clean React apps."), "text/markdown")},
    )
    assert txt_upload.status_code == 200
    assert txt_upload.json()["suggested_category"] == "Programming"

    bad_ext = client.post(
        "/api/knowledge/upload-extract",
        headers=headers_a,
        files={"file": ("malware.exe", io.BytesIO(b"MZ..."), "application/octet-stream")},
    )
    assert bad_ext.status_code == 400

    fake_pdf = client.post(
        "/api/knowledge/upload-extract",
        headers=headers_a,
        files={"file": ("fake.pdf", io.BytesIO(b"not a real pdf"), "application/pdf")},
    )
    assert fake_pdf.status_code == 400

    # 15. Dashboard, Analytics & Export
    dash = client.get("/api/dashboard/summary", headers=headers_a)
    assert dash.status_code == 200
    assert dash.json()["stats"]["total_saved"] == 5

    analytics = client.get("/api/analytics", headers=headers_a)
    assert analytics.status_code == 200
    assert analytics.json()["overview"]["total_active"] == 5

    exported = client.get("/api/auth/export", headers=headers_a)
    assert exported.status_code == 200
    assert len(exported.json()["knowledge_entries"]) == 5
