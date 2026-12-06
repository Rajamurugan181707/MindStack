from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import AIPlatform, Category, Collection, SavedKnowledge, Tag, User, knowledge_tags
from app.routers.helpers import log_activity
from app.schemas import (
    CategoryCreate,
    CategoryOut,
    CollectionCreate,
    CollectionOut,
    CollectionUpdate,
    PlatformOut,
    TagOut,
)
from app.seed import slugify

router = APIRouter(tags=["Collections, Categories & Platforms"])


@router.get("/api/platforms", response_model=list[PlatformOut])
def list_platforms(db: Session = Depends(get_db)):
    return db.query(AIPlatform).order_by(AIPlatform.id.asc()).all()


@router.get("/api/categories", response_model=list[CategoryOut])
def list_categories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Category, func.count(SavedKnowledge.id).label("cnt"))
        .outerjoin(
            SavedKnowledge,
            (SavedKnowledge.category_id == Category.id) & (SavedKnowledge.user_id == current_user.id),
        )
        .filter(Category.user_id == current_user.id)
        .group_by(Category.id)
        .order_by(func.count(SavedKnowledge.id).desc(), Category.name.asc())
        .all()
    )
    return [
        CategoryOut(
            id=cat.id,
            name=cat.name,
            slug=cat.slug,
            color=cat.color,
            description=cat.description,
            is_ai_generated=cat.is_ai_generated,
            entry_count=cnt,
        )
        for cat, cnt in rows
    ]


@router.post("/api/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    slug = slugify(payload.name)
    exists = db.query(Category).filter(Category.user_id == current_user.id, Category.slug == slug).first()
    if exists:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Category already exists.")
    cat = Category(
        user_id=current_user.id,
        name=payload.name.strip(),
        slug=slug,
        color=payload.color,
        description=payload.description.strip(),
        is_ai_generated=False,
    )
    db.add(cat)
    db.flush()
    log_activity(db, current_user.id, "category_created", "category", cat.id, cat.name)
    db.commit()
    db.refresh(cat)
    return CategoryOut(
        id=cat.id,
        name=cat.name,
        slug=cat.slug,
        color=cat.color,
        description=cat.description,
        is_ai_generated=cat.is_ai_generated,
        entry_count=0,
    )


@router.delete("/api/categories/{category_id}")
def delete_category(
    category_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cat = db.query(Category).filter(Category.id == category_id, Category.user_id == current_user.id).first()
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")
    db.delete(cat)
    db.commit()
    return {"message": "Category deleted."}


@router.get("/api/collections", response_model=list[CollectionOut])
def list_collections(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Collection, func.count(SavedKnowledge.id).label("cnt"))
        .outerjoin(
            SavedKnowledge,
            (SavedKnowledge.collection_id == Collection.id) & (SavedKnowledge.user_id == current_user.id),
        )
        .filter(Collection.user_id == current_user.id)
        .group_by(Collection.id)
        .order_by(Collection.updated_at.desc())
        .all()
    )
    return [
        CollectionOut(
            id=col.id,
            name=col.name,
            description=col.description,
            color=col.color,
            icon=col.icon,
            entry_count=cnt,
            created_at=col.created_at,
            updated_at=col.updated_at,
        )
        for col, cnt in rows
    ]


@router.post("/api/collections", response_model=CollectionOut, status_code=status.HTTP_201_CREATED)
def create_collection(
    payload: CollectionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    exists = (
        db.query(Collection)
        .filter(Collection.user_id == current_user.id, func.lower(Collection.name) == payload.name.strip().lower())
        .first()
    )
    if exists:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A collection with this name already exists.")

    col = Collection(
        user_id=current_user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        color=payload.color,
        icon=payload.icon,
    )
    db.add(col)
    db.flush()
    log_activity(db, current_user.id, "collection_created", "collection", col.id, col.name)
    db.commit()
    db.refresh(col)
    return CollectionOut(
        id=col.id,
        name=col.name,
        description=col.description,
        color=col.color,
        icon=col.icon,
        entry_count=0,
        created_at=col.created_at,
        updated_at=col.updated_at,
    )


@router.patch("/api/collections/{collection_id}", response_model=CollectionOut)
def update_collection(
    collection_id: int,
    payload: CollectionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    col = (
        db.query(Collection)
        .filter(Collection.id == collection_id, Collection.user_id == current_user.id)
        .first()
    )
    if not col:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")

    if payload.name is not None:
        col.name = payload.name.strip()
    if payload.description is not None:
        col.description = payload.description.strip()
    if payload.color is not None:
        col.color = payload.color
    if payload.icon is not None:
        col.icon = payload.icon

    db.commit()
    db.refresh(col)
    cnt = db.query(SavedKnowledge).filter(SavedKnowledge.collection_id == col.id).count()
    return CollectionOut(
        id=col.id,
        name=col.name,
        description=col.description,
        color=col.color,
        icon=col.icon,
        entry_count=cnt,
        created_at=col.created_at,
        updated_at=col.updated_at,
    )


@router.delete("/api/collections/{collection_id}")
def delete_collection(
    collection_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    col = (
        db.query(Collection)
        .filter(Collection.id == collection_id, Collection.user_id == current_user.id)
        .first()
    )
    if not col:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    log_activity(db, current_user.id, "collection_deleted", "collection", col.id, col.name)
    db.delete(col)
    db.commit()
    return {"message": "Collection deleted."}


@router.post("/api/collections/{collection_id}/assign")
def assign_entries_to_collection(
    collection_id: int,
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    col = (
        db.query(Collection)
        .filter(Collection.id == collection_id, Collection.user_id == current_user.id)
        .first()
    )
    if not col:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    entry_ids = payload.get("entry_ids") or []
    updated = (
        db.query(SavedKnowledge)
        .filter(SavedKnowledge.user_id == current_user.id, SavedKnowledge.id.in_(entry_ids))
        .update({SavedKnowledge.collection_id: col.id}, synchronize_session=False)
    )
    db.commit()
    return {"assigned": updated, "collection_id": col.id}


@router.get("/api/tags", response_model=list[TagOut])
def list_tags(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Tag, func.count(knowledge_tags.c.knowledge_id).label("cnt"))
        .outerjoin(knowledge_tags, knowledge_tags.c.tag_id == Tag.id)
        .filter(Tag.user_id == current_user.id)
        .group_by(Tag.id)
        .order_by(func.count(knowledge_tags.c.knowledge_id).desc(), Tag.name.asc())
        .all()
    )
    return [TagOut(id=tag.id, name=tag.name, slug=tag.slug, entry_count=cnt) for tag, cnt in rows]
