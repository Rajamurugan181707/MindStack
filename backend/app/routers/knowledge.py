import json
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.database import get_db
from app.models import AIPlatform, Collection, Favourite, SavedKnowledge, Tag, User
from app.routers.helpers import (
    get_or_create_category,
    get_or_create_tags,
    get_user_favourite_ids,
    log_activity,
    resolve_platform,
    serialize_knowledge,
)
from app.schemas import (
    CategorizePreviewRequest,
    CategorizePreviewResponse,
    KnowledgeCreate,
    KnowledgeOut,
    KnowledgeUpdate,
    SummarizeRequest,
    SummarizeResponse,
)
from app.services.categorizer import categorize_content
from app.services.documents import extract_uploaded_document
from app.services.embeddings import embedding_service
from app.services.summarizer import generate_summaries

router = APIRouter(prefix="/api/knowledge", tags=["Knowledge Vault"])


def _base_query(db: Session, user_id: int):
    return (
        db.query(SavedKnowledge)
        .options(
            joinedload(SavedKnowledge.platform),
            joinedload(SavedKnowledge.category),
            joinedload(SavedKnowledge.collection),
            joinedload(SavedKnowledge.tags),
        )
        .filter(SavedKnowledge.user_id == user_id)
    )


@router.get("", response_model=list[KnowledgeOut])
def list_knowledge(
    q: Optional[str] = Query(None, max_length=200),
    platform: Optional[str] = Query(None),
    category_id: Optional[int] = Query(None),
    collection_id: Optional[int] = Query(None),
    tag: Optional[str] = Query(None),
    favourites_only: bool = Query(False),
    archived: str = Query("active", pattern="^(active|archived|all)$"),
    sort: str = Query("newest", pattern="^(newest|oldest|most_viewed|recently_accessed|title)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = _base_query(db, current_user.id)

    if archived == "active":
        query = query.filter(SavedKnowledge.is_archived.is_(False))
    elif archived == "archived":
        query = query.filter(SavedKnowledge.is_archived.is_(True))

    if platform:
        plat = db.query(AIPlatform).filter(AIPlatform.slug == platform.lower()).first()
        if plat:
            query = query.filter(SavedKnowledge.platform_id == plat.id)

    if category_id is not None:
        query = query.filter(SavedKnowledge.category_id == category_id)

    if collection_id is not None:
        query = query.filter(SavedKnowledge.collection_id == collection_id)

    if tag:
        query = query.join(SavedKnowledge.tags).filter(Tag.name == tag.strip().lower())

    fav_ids = get_user_favourite_ids(db, current_user.id)
    if favourites_only:
        if not fav_ids:
            return []
        query = query.filter(SavedKnowledge.id.in_(fav_ids))

    if q and q.strip():
        like_pat = f"%{q.strip()}%"
        query = query.filter(
            or_(
                SavedKnowledge.title.ilike(like_pat),
                SavedKnowledge.original_response.ilike(like_pat),
                SavedKnowledge.user_notes.ilike(like_pat),
            )
        )

    if sort == "oldest":
        query = query.order_by(SavedKnowledge.created_at.asc())
    elif sort == "most_viewed":
        query = query.order_by(SavedKnowledge.view_count.desc(), SavedKnowledge.created_at.desc())
    elif sort == "recently_accessed":
        query = query.order_by(SavedKnowledge.last_accessed_at.desc(), SavedKnowledge.created_at.desc())
    elif sort == "title":
        query = query.order_by(SavedKnowledge.title.asc())
    else:
        query = query.order_by(SavedKnowledge.created_at.desc())

    entries = query.all()
    return [serialize_knowledge(e, fav_ids) for e in entries]


@router.post("/categorize-preview", response_model=CategorizePreviewResponse)
def preview_categorization(
    payload: CategorizePreviewRequest,
    current_user: User = Depends(get_current_user),
):
    result = categorize_content(
        title=payload.title,
        content=payload.content,
        allow_external=not current_user.local_only_ai,
    )
    return CategorizePreviewResponse(**result)


@router.post("/upload-extract")
async def upload_and_extract(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    extracted = await extract_uploaded_document(file)
    cat_preview = categorize_content(
        title=extracted["suggested_title"],
        content=extracted["extracted_text"],
        allow_external=not current_user.local_only_ai,
    )
    return {
        **extracted,
        "suggested_category": cat_preview["category"],
        "suggested_tags": cat_preview["tags"],
        "ai_mode": cat_preview["ai_mode"],
    }


@router.post("", response_model=KnowledgeOut, status_code=status.HTTP_201_CREATED)
def create_knowledge(
    payload: KnowledgeCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    platform = resolve_platform(db, payload.platform_slug)

    if payload.collection_id is not None:
        col = (
            db.query(Collection)
            .filter(Collection.id == payload.collection_id, Collection.user_id == current_user.id)
            .first()
        )
        if not col:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")

    ai_categorized = False
    ai_confidence = 0.0
    category_name = (payload.category_name or "").strip()
    tag_names = list(payload.tags or [])

    should_auto = payload.auto_categorize and current_user.auto_categorize
    if should_auto and (not category_name or not tag_names):
        cat_result = categorize_content(
            title=payload.title,
            content=payload.original_response,
            allow_external=(not current_user.local_only_ai) and (not payload.is_private),
        )
        if not category_name:
            category_name = cat_result["category"]
            ai_categorized = True
            ai_confidence = cat_result["confidence"]
        if not tag_names:
            tag_names = cat_result["tags"]

    category = get_or_create_category(
        db, current_user.id, category_name or "General Knowledge", is_ai_generated=ai_categorized
    )
    tags = get_or_create_tags(db, current_user.id, tag_names)

    entry = SavedKnowledge(
        user_id=current_user.id,
        title=payload.title.strip(),
        original_response=payload.original_response.strip(),
        source_prompt=payload.source_prompt.strip(),
        platform_id=platform.id if platform else None,
        category_id=category.id,
        collection_id=payload.collection_id,
        source_url=payload.source_url.strip(),
        user_notes=payload.user_notes.strip(),
        source_type=payload.source_type,
        source_filename=payload.source_filename.strip(),
        is_private=payload.is_private,
        ai_categorized=ai_categorized,
        ai_confidence=ai_confidence,
        word_count=len(payload.original_response.split()),
        tags=tags,
    )
    db.add(entry)
    db.flush()

    # Load relationships so embedding includes category/platform/tags
    db.refresh(entry)
    embedding_service.upsert_entry_embedding(
        db, entry, allow_external=(not current_user.local_only_ai) and (not entry.is_private)
    )
    log_activity(
        db,
        current_user.id,
        "knowledge_saved",
        "knowledge",
        entry.id,
        entry.title,
        {"platform": platform.name if platform else "Other AI", "category": category.name},
    )
    db.commit()

    saved = _base_query(db, current_user.id).filter(SavedKnowledge.id == entry.id).first()
    fav_ids = get_user_favourite_ids(db, current_user.id)
    return serialize_knowledge(saved, fav_ids)


@router.get("/{entry_id}", response_model=KnowledgeOut)
def get_knowledge(
    entry_id: int,
    track_view: bool = Query(True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = _base_query(db, current_user.id).filter(SavedKnowledge.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge entry not found.")

    if track_view:
        entry.view_count = (entry.view_count or 0) + 1
        entry.last_accessed_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(entry)

    fav_ids = get_user_favourite_ids(db, current_user.id)
    return serialize_knowledge(entry, fav_ids)


@router.patch("/{entry_id}", response_model=KnowledgeOut)
def update_knowledge(
    entry_id: int,
    payload: KnowledgeUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = _base_query(db, current_user.id).filter(SavedKnowledge.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge entry not found.")

    reembed = False
    if payload.title is not None:
        entry.title = payload.title.strip()
        reembed = True
    if payload.original_response is not None:
        entry.original_response = payload.original_response.strip()
        entry.word_count = len(entry.original_response.split())
        entry.summaries_json = "{}"  # invalidate cached summaries when source text changes
        reembed = True
    if payload.source_prompt is not None:
        entry.source_prompt = payload.source_prompt.strip()
        reembed = True
    if payload.platform_slug is not None:
        plat = resolve_platform(db, payload.platform_slug)
        entry.platform_id = plat.id if plat else None
    if payload.category_name is not None:
        cat = get_or_create_category(db, current_user.id, payload.category_name, is_ai_generated=False)
        entry.category_id = cat.id
        entry.ai_categorized = False
        reembed = True
    if payload.clear_collection:
        entry.collection_id = None
    elif payload.collection_id is not None:
        col = (
            db.query(Collection)
            .filter(Collection.id == payload.collection_id, Collection.user_id == current_user.id)
            .first()
        )
        if not col:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
        entry.collection_id = col.id
    if payload.tags is not None:
        entry.tags = get_or_create_tags(db, current_user.id, payload.tags)
        reembed = True
    if payload.source_url is not None:
        entry.source_url = payload.source_url.strip()
    if payload.user_notes is not None:
        entry.user_notes = payload.user_notes.strip()
        reembed = True
    if payload.is_archived is not None:
        entry.is_archived = payload.is_archived
    if payload.is_private is not None:
        entry.is_private = payload.is_private

    db.flush()
    if reembed:
        db.refresh(entry)
        embedding_service.upsert_entry_embedding(
            db, entry, allow_external=(not current_user.local_only_ai) and (not entry.is_private)
        )

    log_activity(db, current_user.id, "knowledge_updated", "knowledge", entry.id, entry.title)
    db.commit()

    updated = _base_query(db, current_user.id).filter(SavedKnowledge.id == entry.id).first()
    fav_ids = get_user_favourite_ids(db, current_user.id)
    return serialize_knowledge(updated, fav_ids)


@router.delete("/{entry_id}")
def delete_knowledge(
    entry_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = (
        db.query(SavedKnowledge)
        .filter(SavedKnowledge.id == entry_id, SavedKnowledge.user_id == current_user.id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge entry not found.")

    title = entry.title
    db.delete(entry)
    log_activity(db, current_user.id, "knowledge_deleted", "knowledge", entry_id, title)
    db.commit()
    return {"message": "Knowledge entry deleted."}


@router.post("/{entry_id}/favourite")
def toggle_favourite(
    entry_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = (
        db.query(SavedKnowledge)
        .filter(SavedKnowledge.id == entry_id, SavedKnowledge.user_id == current_user.id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge entry not found.")

    existing = (
        db.query(Favourite)
        .filter(Favourite.user_id == current_user.id, Favourite.knowledge_id == entry_id)
        .first()
    )
    if existing:
        db.delete(existing)
        is_fav = False
    else:
        db.add(Favourite(user_id=current_user.id, knowledge_id=entry_id))
        is_fav = True
        log_activity(db, current_user.id, "knowledge_favourited", "knowledge", entry.id, entry.title)

    db.commit()
    return {"knowledge_id": entry_id, "is_favourite": is_fav}


@router.post("/{entry_id}/archive")
def toggle_archive(
    entry_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = (
        db.query(SavedKnowledge)
        .filter(SavedKnowledge.id == entry_id, SavedKnowledge.user_id == current_user.id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge entry not found.")

    entry.is_archived = not entry.is_archived
    log_activity(
        db,
        current_user.id,
        "knowledge_archived" if entry.is_archived else "knowledge_restored",
        "knowledge",
        entry.id,
        entry.title,
    )
    db.commit()
    return {"knowledge_id": entry_id, "is_archived": entry.is_archived}


@router.post("/{entry_id}/summarize", response_model=SummarizeResponse)
def summarize_knowledge(
    entry_id: int,
    payload: SummarizeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = _base_query(db, current_user.id).filter(SavedKnowledge.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge entry not found.")

    existing_summaries = {}
    try:
        existing_summaries = json.loads(entry.summaries_json or "{}")
    except Exception:
        existing_summaries = {}

    if not payload.force_refresh and existing_summaries and "short_summary" in existing_summaries:
        ai_mode = existing_summaries.get("ai_mode", "cached")
        return SummarizeResponse(
            knowledge_id=entry.id,
            mode=payload.mode,
            summaries=existing_summaries,
            ai_mode=ai_mode,
            preserved_original=True,
        )

    summaries, ai_mode = generate_summaries(
        entry=entry,
        mode=payload.mode,
        allow_external=(not current_user.local_only_ai) and (not entry.is_private),
    )
    entry.summaries_json = json.dumps(summaries)
    log_activity(db, current_user.id, "knowledge_summarized", "knowledge", entry.id, entry.title)
    db.commit()

    return SummarizeResponse(
        knowledge_id=entry.id,
        mode=payload.mode,
        summaries=summaries,
        ai_mode=ai_mode,
        preserved_original=True,
    )


@router.get("/{entry_id}/similar")
def find_similar_entries(
    entry_id: int,
    limit: int = Query(5, ge=1, le=12),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target = _base_query(db, current_user.id).filter(SavedKnowledge.id == entry_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Knowledge entry not found.")

    others = (
        _base_query(db, current_user.id)
        .filter(SavedKnowledge.id != entry_id, SavedKnowledge.is_archived.is_(False))
        .all()
    )
    if not others:
        return {"items": []}

    ranked, provider = embedding_service.rank_entries(
        db=db,
        entries=others,
        query=f"{target.title} {target.original_response[:800]}",
        allow_external=not current_user.local_only_ai,
        limit=limit,
    )
    fav_ids = get_user_favourite_ids(db, current_user.id)
    return {
        "embedding_provider": provider,
        "items": [
            {
                "entry": serialize_knowledge(e, fav_ids).model_dump(mode="json"),
                "similarity_score": score,
                "matched_terms": terms,
            }
            for e, score, terms in ranked
            if score >= 0.14
        ],
    }
