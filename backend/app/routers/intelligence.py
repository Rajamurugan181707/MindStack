import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.database import get_db
from app.models import (
    AIComparison,
    AIPlatform,
    Favourite,
    SavedKnowledge,
    SearchHistory,
    User,
)
from app.routers.helpers import (
    get_or_create_tags,
    get_user_favourite_ids,
    log_activity,
    serialize_knowledge,
)
from app.schemas import (
    AssistantQueryRequest,
    AssistantResponse,
    CompareRequest,
    ComparisonOut,
    DuplicateMergeRequest,
    DuplicatePair,
    DuplicateScanResponse,
    KnowledgeGraphResponse,
    KnowledgeOut,
    SearchHistoryOut,
    SemanticSearchHit,
    SemanticSearchRequest,
    SemanticSearchResponse,
)
from app.services.comparator import compare_knowledge_entries
from app.services.connections import build_knowledge_connections
from app.services.duplicates import detect_duplicates
from app.services.embeddings import embedding_service
from app.services.rag import answer_from_knowledge, best_matching_excerpt

router = APIRouter(tags=["AI Intelligence"])


def _user_entries_query(db: Session, user_id: int, include_archived: bool = False):
    q = (
        db.query(SavedKnowledge)
        .options(
            joinedload(SavedKnowledge.platform),
            joinedload(SavedKnowledge.category),
            joinedload(SavedKnowledge.collection),
            joinedload(SavedKnowledge.tags),
        )
        .filter(SavedKnowledge.user_id == user_id)
    )
    if not include_archived:
        q = q.filter(SavedKnowledge.is_archived.is_(False))
    return q


# --- Semantic Search ---

@router.post("/api/search/semantic", response_model=SemanticSearchResponse)
def semantic_search(
    payload: SemanticSearchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = _user_entries_query(db, current_user.id, include_archived=payload.include_archived)

    if payload.platform_slug:
        plat = db.query(AIPlatform).filter(AIPlatform.slug == payload.platform_slug.lower()).first()
        if plat:
            q = q.filter(SavedKnowledge.platform_id == plat.id)
    if payload.category_id is not None:
        q = q.filter(SavedKnowledge.category_id == payload.category_id)
    if payload.collection_id is not None:
        q = q.filter(SavedKnowledge.collection_id == payload.collection_id)

    candidates = q.all()
    ranked, provider = embedding_service.rank_entries(
        db=db,
        entries=candidates,
        query=payload.query,
        allow_external=not current_user.local_only_ai,
        limit=payload.limit,
    )

    fav_ids = get_user_favourite_ids(db, current_user.id)
    hits: list[SemanticSearchHit] = []
    for entry, score, matched_terms in ranked:
        if score < 0.08:
            continue
        hits.append(
            SemanticSearchHit(
                entry=serialize_knowledge(entry, fav_ids),
                similarity_score=score,
                matched_snippet=best_matching_excerpt(entry.original_response, payload.query, max_chars=260),
                matched_terms=matched_terms,
            )
        )

    top_sim = hits[0].similarity_score if hits else 0.0
    db.add(
        SearchHistory(
            user_id=current_user.id,
            query=payload.query.strip(),
            mode="semantic",
            result_count=len(hits),
            top_similarity=top_sim,
        )
    )
    db.commit()

    return SemanticSearchResponse(
        query=payload.query,
        embedding_provider=provider,
        total_candidates=len(candidates),
        results=hits,
    )


@router.get("/api/search/history", response_model=list[SearchHistoryOut])
def get_search_history(
    limit: int = Query(15, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(SearchHistory)
        .filter(SearchHistory.user_id == current_user.id)
        .order_by(SearchHistory.created_at.desc())
        .limit(limit)
        .all()
    )


@router.delete("/api/search/history")
def clear_search_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(SearchHistory).filter(SearchHistory.user_id == current_user.id).delete()
    db.commit()
    return {"message": "Search history cleared."}


# --- RAG Knowledge Assistant ---

@router.post("/api/assistant/ask", response_model=AssistantResponse)
def ask_assistant(
    payload: AssistantQueryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = _user_entries_query(db, current_user.id, include_archived=False)
    if payload.collection_id is not None:
        q = q.filter(SavedKnowledge.collection_id == payload.collection_id)
    if payload.platform_slug:
        plat = db.query(AIPlatform).filter(AIPlatform.slug == payload.platform_slug.lower()).first()
        if plat:
            q = q.filter(SavedKnowledge.platform_id == plat.id)

    entries = q.all()
    result = answer_from_knowledge(
        db=db,
        entries=entries,
        question=payload.question.strip(),
        top_k=payload.top_k,
        allow_external=not current_user.local_only_ai,
    )
    log_activity(
        db,
        current_user.id,
        "assistant_queried",
        "assistant",
        None,
        payload.question.strip()[:180],
        {"grounded": result["grounded"], "source_count": len(result["sources"])},
    )
    db.commit()
    return AssistantResponse(**result)


# --- Cross-AI Comparison ---

@router.post("/api/compare", response_model=ComparisonOut)
def compare_entries(
    payload: CompareRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    unique_ids = list(dict.fromkeys(payload.knowledge_ids))
    if len(unique_ids) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least 2 distinct saved knowledge entries to compare.",
        )

    entries = (
        _user_entries_query(db, current_user.id, include_archived=True)
        .filter(SavedKnowledge.id.in_(unique_ids))
        .all()
    )
    if len(entries) < 2:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more selected entries were not found in your vault.",
        )

    # Preserve selection ordering
    entry_by_id = {e.id: e for e in entries}
    ordered_entries = [entry_by_id[eid] for eid in unique_ids if eid in entry_by_id]

    comparison = compare_knowledge_entries(
        ordered_entries, allow_external=not current_user.local_only_ai
    )

    comp_title = (payload.title or "").strip() or (
        " vs ".join(
            f"{e.platform.name if e.platform else 'AI'} ({e.title[:28]})" for e in ordered_entries[:3]
        )
    )

    saved_comp: Optional[AIComparison] = None
    if payload.save_comparison:
        saved_comp = AIComparison(
            user_id=current_user.id,
            title=comp_title[:240],
            knowledge_ids_json=json.dumps([e.id for e in ordered_entries]),
            result_json=json.dumps(comparison),
            ai_mode=comparison["ai_mode"],
        )
        db.add(saved_comp)
        db.flush()
        log_activity(
            db,
            current_user.id,
            "comparison_created",
            "comparison",
            saved_comp.id,
            saved_comp.title,
            {"entry_count": len(ordered_entries)},
        )
        db.commit()
        db.refresh(saved_comp)

    fav_ids = get_user_favourite_ids(db, current_user.id)
    return ComparisonOut(
        id=saved_comp.id if saved_comp else None,
        title=comp_title,
        entries=[serialize_knowledge(e, fav_ids) for e in ordered_entries],
        ai_mode=comparison["ai_mode"],
        verification_notice=comparison["verification_notice"],
        summary=comparison["summary"],
        similarities=comparison["similarities"],
        differences=comparison["differences"],
        completeness=comparison["completeness"],
        missing_information=comparison["missing_information"],
        contradictions=comparison["contradictions"],
        accuracy_indicators=comparison["accuracy_indicators"],
        created_at=saved_comp.created_at if saved_comp else None,
    )


@router.get("/api/compare/history")
def list_comparison_history(
    limit: int = Query(15, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AIComparison)
        .filter(AIComparison.user_id == current_user.id)
        .order_by(AIComparison.created_at.desc())
        .limit(limit)
        .all()
    )
    output = []
    for row in rows:
        try:
            k_ids = json.loads(row.knowledge_ids_json or "[]")
            res = json.loads(row.result_json or "{}")
        except Exception:
            k_ids, res = [], {}
        output.append(
            {
                "id": row.id,
                "title": row.title,
                "knowledge_ids": k_ids,
                "ai_mode": row.ai_mode,
                "summary": res.get("summary", ""),
                "result": res,
                "created_at": row.created_at,
            }
        )
    return output


@router.delete("/api/compare/{comparison_id}")
def delete_comparison(
    comparison_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    comp = (
        db.query(AIComparison)
        .filter(AIComparison.id == comparison_id, AIComparison.user_id == current_user.id)
        .first()
    )
    if not comp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comparison not found.")
    db.delete(comp)
    db.commit()
    return {"message": "Comparison deleted."}


# --- Duplicate Detection & Merge ---

@router.get("/api/duplicates/scan", response_model=DuplicateScanResponse)
def scan_duplicates(
    threshold: float = Query(0.62, ge=0.35, le=0.98),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entries = _user_entries_query(db, current_user.id, include_archived=False).all()
    pairs_raw, provider = detect_duplicates(
        db=db,
        entries=entries,
        threshold=threshold,
        allow_external=not current_user.local_only_ai,
    )
    fav_ids = get_user_favourite_ids(db, current_user.id)
    pairs = [
        DuplicatePair(
            entry_a=serialize_knowledge(p["entry_a"], fav_ids),
            entry_b=serialize_knowledge(p["entry_b"], fav_ids),
            similarity_score=p["similarity_score"],
            common_information=p["common_information"],
            unique_to_a=p["unique_to_a"],
            unique_to_b=p["unique_to_b"],
        )
        for p in pairs_raw
    ]
    return DuplicateScanResponse(
        threshold=threshold,
        scanned_count=len(entries),
        embedding_provider=provider,
        pairs=pairs,
    )


@router.post("/api/duplicates/merge", response_model=KnowledgeOut)
def merge_duplicates(
    payload: DuplicateMergeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.primary_id == payload.secondary_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot merge an entry with itself.")

    primary = (
        _user_entries_query(db, current_user.id, include_archived=True)
        .filter(SavedKnowledge.id == payload.primary_id)
        .first()
    )
    secondary = (
        _user_entries_query(db, current_user.id, include_archived=True)
        .filter(SavedKnowledge.id == payload.secondary_id)
        .first()
    )
    if not primary or not secondary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or both entries were not found.")

    if payload.merged_title and payload.merged_title.strip():
        primary.title = payload.merged_title.strip()

    if payload.append_secondary_content:
        sec_plat = secondary.platform.name if secondary.platform else "Other AI"
        primary.original_response = (
            f"{primary.original_response.strip()}\n\n"
            f"---\n### Merged from {sec_plat}: {secondary.title}\n\n"
            f"{secondary.original_response.strip()}"
        )
        primary.word_count = len(primary.original_response.split())
        primary.summaries_json = "{}"

    if payload.combine_notes and secondary.user_notes.strip():
        if primary.user_notes.strip():
            primary.user_notes = f"{primary.user_notes.strip()}\n\n[Merged note]: {secondary.user_notes.strip()}"
        else:
            primary.user_notes = secondary.user_notes.strip()

    if payload.combine_tags:
        merged_tag_names = list({t.name for t in primary.tags} | {t.name for t in secondary.tags})
        primary.tags = get_or_create_tags(db, current_user.id, merged_tag_names)

    # Preserve favourite status if secondary was favourited
    sec_fav = (
        db.query(Favourite)
        .filter(Favourite.user_id == current_user.id, Favourite.knowledge_id == secondary.id)
        .first()
    )
    prim_fav = (
        db.query(Favourite)
        .filter(Favourite.user_id == current_user.id, Favourite.knowledge_id == primary.id)
        .first()
    )
    if sec_fav and not prim_fav:
        db.add(Favourite(user_id=current_user.id, knowledge_id=primary.id))

    secondary_title = secondary.title
    db.delete(secondary)
    db.flush()
    db.refresh(primary)

    embedding_service.upsert_entry_embedding(
        db, primary, allow_external=(not current_user.local_only_ai) and (not primary.is_private)
    )
    log_activity(
        db,
        current_user.id,
        "duplicates_merged",
        "knowledge",
        primary.id,
        primary.title,
        {"merged_removed_title": secondary_title},
    )
    db.commit()

    refreshed = (
        _user_entries_query(db, current_user.id, include_archived=True)
        .filter(SavedKnowledge.id == primary.id)
        .first()
    )
    fav_ids = get_user_favourite_ids(db, current_user.id)
    return serialize_knowledge(refreshed, fav_ids)


# --- Connected Knowledge Map ---

@router.get("/api/connections/graph", response_model=KnowledgeGraphResponse)
def get_knowledge_connections(
    threshold: float = Query(0.28, ge=0.10, le=0.90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entries = _user_entries_query(db, current_user.id, include_archived=False).all()
    graph_data = build_knowledge_connections(
        db=db,
        entries=entries,
        threshold=threshold,
        allow_external=not current_user.local_only_ai,
    )
    return KnowledgeGraphResponse(**graph_data)
