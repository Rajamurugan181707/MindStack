from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.database import get_db
from app.models import Collection, SavedKnowledge, User
from app.routers.helpers import get_user_favourite_ids, log_activity, serialize_knowledge
from app.schemas import (
    AIStatusOut,
    AuthResponse,
    PasswordChangeRequest,
    UserLogin,
    UserOut,
    UserProfileUpdate,
    UserRegister,
)
from app.services.ai_provider import ai_provider
from app.services.embeddings import embedding_service

router = APIRouter(tags=["Authentication & Account"])


@router.post("/api/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        email=payload.email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.flush()

    log_activity(db, user.id, "account_created", "user", user.id, user.full_name)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/api/auth/login", response_model=AuthResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.patch("/api/auth/profile", response_model=UserOut)
def update_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.bio is not None:
        current_user.bio = payload.bio.strip()
    if payload.local_only_ai is not None:
        current_user.local_only_ai = payload.local_only_ai
    if payload.auto_categorize is not None:
        current_user.auto_categorize = payload.auto_categorize

    log_activity(db, current_user.id, "profile_updated", "user", current_user.id, current_user.full_name)
    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)


@router.post("/api/auth/password")
def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    current_user.password_hash = hash_password(payload.new_password)
    log_activity(db, current_user.id, "password_changed", "user", current_user.id, current_user.email)
    db.commit()
    return {"message": "Password updated successfully."}


@router.get("/api/auth/export")
def export_user_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entries = (
        db.query(SavedKnowledge)
        .options(
            joinedload(SavedKnowledge.platform),
            joinedload(SavedKnowledge.category),
            joinedload(SavedKnowledge.collection),
            joinedload(SavedKnowledge.tags),
        )
        .filter(SavedKnowledge.user_id == current_user.id)
        .order_by(SavedKnowledge.created_at.desc())
        .all()
    )
    fav_ids = get_user_favourite_ids(db, current_user.id)
    collections = db.query(Collection).filter(Collection.user_id == current_user.id).all()

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": UserOut.model_validate(current_user).model_dump(mode="json"),
        "collections": [
            {"id": c.id, "name": c.name, "description": c.description, "color": c.color}
            for c in collections
        ],
        "knowledge_entries": [
            serialize_knowledge(e, fav_ids).model_dump(mode="json") for e in entries
        ],
    }


@router.delete("/api/auth/account")
def delete_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.delete(current_user)
    db.commit()
    return {"message": "Account and all associated knowledge data permanently deleted."}


@router.get("/api/system/ai-status", response_model=AIStatusOut)
def system_ai_status(current_user: User = Depends(get_current_user)):
    emb_provider, emb_model = embedding_service.active_backend(allow_external=not current_user.local_only_ai)
    status_info = ai_provider.get_status(emb_provider, emb_model)
    if current_user.local_only_ai:
        status_info["llm_available"] = False
        status_info["llm_provider"] = "local-only (privacy mode)"
        status_info["transparency_message"] = (
            "Local-Only Privacy Mode is enabled in your Settings. External LLM APIs are bypassed "
            "and all AI analysis runs strictly on-server."
        )
    return AIStatusOut(**status_info)
