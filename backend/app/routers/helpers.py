import json
from typing import Optional
from sqlalchemy.orm import Session

from app.models import (
    AIPlatform,
    ActivityLog,
    Category,
    Favourite,
    SavedKnowledge,
    Tag,
)
from app.schemas import CategoryOut, KnowledgeOut, PlatformOut
from app.seed import slugify
from app.services.categorizer import get_category_color


def log_activity(
    db: Session,
    user_id: int,
    action: str,
    entity_type: str,
    entity_id: Optional[int] = None,
    entity_title: str = "",
    details: Optional[dict] = None,
) -> None:
    db.add(
        ActivityLog(
            user_id=user_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            entity_title=entity_title[:240],
            details_json=json.dumps(details or {}),
        )
    )


def get_or_create_category(
    db: Session, user_id: int, name: str, is_ai_generated: bool = False
) -> Category:
    clean_name = name.strip()[:100] or "General Knowledge"
    slug = slugify(clean_name)
    existing = (
        db.query(Category)
        .filter(Category.user_id == user_id, Category.slug == slug)
        .first()
    )
    if existing:
        return existing
    cat = Category(
        user_id=user_id,
        name=clean_name,
        slug=slug,
        color=get_category_color(clean_name),
        description="",
        is_ai_generated=is_ai_generated,
    )
    db.add(cat)
    db.flush()
    return cat


def get_or_create_tags(db: Session, user_id: int, tag_names: list[str]) -> list[Tag]:
    tags: list[Tag] = []
    seen_slugs: set[str] = set()
    for raw in tag_names:
        clean = raw.strip()[:64]
        if not clean:
            continue
        slug = slugify(clean)
        if slug in seen_slugs:
            continue
        seen_slugs.add(slug)
        existing = db.query(Tag).filter(Tag.user_id == user_id, Tag.slug == slug).first()
        if existing:
            tags.append(existing)
        else:
            tag = Tag(user_id=user_id, name=clean.lower(), slug=slug)
            db.add(tag)
            db.flush()
            tags.append(tag)
    return tags


def resolve_platform(db: Session, slug: str) -> AIPlatform:
    target = (slug or "other").strip().lower()
    plat = db.query(AIPlatform).filter(AIPlatform.slug == target).first()
    if plat:
        return plat
    fallback = db.query(AIPlatform).filter(AIPlatform.slug == "other").first()
    if fallback:
        return fallback
    return db.query(AIPlatform).first()


def serialize_knowledge(entry: SavedKnowledge, fav_ids: set[int]) -> KnowledgeOut:
    try:
        summaries = json.loads(entry.summaries_json or "{}")
        if not isinstance(summaries, dict):
            summaries = {}
    except Exception:
        summaries = {}

    plat_out = PlatformOut.model_validate(entry.platform) if entry.platform else None
    cat_out = (
        CategoryOut(
            id=entry.category.id,
            name=entry.category.name,
            slug=entry.category.slug,
            color=entry.category.color,
            description=entry.category.description,
            is_ai_generated=entry.category.is_ai_generated,
            entry_count=0,
        )
        if entry.category
        else None
    )

    return KnowledgeOut(
        id=entry.id,
        title=entry.title,
        original_response=entry.original_response,
        source_prompt=entry.source_prompt,
        platform=plat_out,
        category=cat_out,
        collection_id=entry.collection_id,
        collection_name=entry.collection.name if entry.collection else None,
        tags=[t.name for t in entry.tags],
        source_url=entry.source_url,
        user_notes=entry.user_notes,
        source_type=entry.source_type,
        source_filename=entry.source_filename,
        is_archived=entry.is_archived,
        is_private=entry.is_private,
        is_favourite=entry.id in fav_ids,
        ai_categorized=entry.ai_categorized,
        ai_confidence=entry.ai_confidence,
        view_count=entry.view_count,
        word_count=entry.word_count,
        summaries=summaries,
        last_accessed_at=entry.last_accessed_at,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
    )


def get_user_favourite_ids(db: Session, user_id: int) -> set[int]:
    rows = db.query(Favourite.knowledge_id).filter(Favourite.user_id == user_id).all()
    return {r[0] for r in rows}
