from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
    Index,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


knowledge_tags = Table(
    "knowledge_tags",
    Base.metadata,
    Column("knowledge_id", Integer, ForeignKey("saved_knowledge.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Integer, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    password_hash = Column(String(255), nullable=False)
    bio = Column(String(300), default="", nullable=False)
    local_only_ai = Column(Boolean, default=False, nullable=False)
    auto_categorize = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    knowledge_items = relationship("SavedKnowledge", back_populates="user", cascade="all, delete-orphan")
    categories = relationship("Category", back_populates="user", cascade="all, delete-orphan")
    collections = relationship("Collection", back_populates="user", cascade="all, delete-orphan")
    tags = relationship("Tag", back_populates="user", cascade="all, delete-orphan")
    favourites = relationship("Favourite", back_populates="user", cascade="all, delete-orphan")
    search_history = relationship("SearchHistory", back_populates="user", cascade="all, delete-orphan")
    comparisons = relationship("AIComparison", back_populates="user", cascade="all, delete-orphan")
    activity_logs = relationship("ActivityLog", back_populates="user", cascade="all, delete-orphan")


class AIPlatform(Base):
    __tablename__ = "ai_platforms"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(80), unique=True, nullable=False)
    slug = Column(String(80), unique=True, nullable=False, index=True)
    color = Column(String(20), nullable=False, default="#6366F1")
    description = Column(String(255), default="", nullable=False)
    website_url = Column(String(255), default="", nullable=False)
    is_default = Column(Boolean, default=True, nullable=False)

    knowledge_items = relationship("SavedKnowledge", back_populates="platform")


class Category(Base):
    __tablename__ = "categories"
    __table_args__ = (
        UniqueConstraint("user_id", "slug", name="uq_category_user_slug"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    slug = Column(String(120), nullable=False, index=True)
    color = Column(String(20), default="#818CF8", nullable=False)
    description = Column(String(255), default="", nullable=False)
    is_ai_generated = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="categories")
    knowledge_items = relationship("SavedKnowledge", back_populates="category")


class Collection(Base):
    __tablename__ = "collections"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_collection_user_name"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    description = Column(String(400), default="", nullable=False)
    color = Column(String(20), default="#6366F1", nullable=False)
    icon = Column(String(40), default="folder", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="collections")
    knowledge_items = relationship("SavedKnowledge", back_populates="collection")


class Tag(Base):
    __tablename__ = "tags"
    __table_args__ = (
        UniqueConstraint("user_id", "slug", name="uq_tag_user_slug"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(64), nullable=False)
    slug = Column(String(80), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="tags")
    knowledge_items = relationship("SavedKnowledge", secondary=knowledge_tags, back_populates="tags")


class SavedKnowledge(Base):
    __tablename__ = "saved_knowledge"
    __table_args__ = (
        Index("ix_saved_knowledge_user_created", "user_id", "created_at"),
        Index("ix_saved_knowledge_user_archived", "user_id", "is_archived"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(240), nullable=False)
    original_response = Column(Text, nullable=False)
    source_prompt = Column(Text, default="", nullable=False)
    platform_id = Column(Integer, ForeignKey("ai_platforms.id", ondelete="SET NULL"), nullable=True, index=True)
    category_id = Column(Integer, ForeignKey("categories.id", ondelete="SET NULL"), nullable=True, index=True)
    collection_id = Column(Integer, ForeignKey("collections.id", ondelete="SET NULL"), nullable=True, index=True)
    source_url = Column(String(500), default="", nullable=False)
    user_notes = Column(Text, default="", nullable=False)
    source_type = Column(String(32), default="manual", nullable=False)  # manual | text_import | document_upload
    source_filename = Column(String(255), default="", nullable=False)
    is_archived = Column(Boolean, default=False, nullable=False)
    is_private = Column(Boolean, default=False, nullable=False)
    ai_categorized = Column(Boolean, default=False, nullable=False)
    ai_confidence = Column(Float, default=0.0, nullable=False)
    view_count = Column(Integer, default=0, nullable=False)
    word_count = Column(Integer, default=0, nullable=False)
    summaries_json = Column(Text, default="{}", nullable=False)
    last_accessed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="knowledge_items")
    platform = relationship("AIPlatform", back_populates="knowledge_items")
    category = relationship("Category", back_populates="knowledge_items")
    collection = relationship("Collection", back_populates="knowledge_items")
    tags = relationship("Tag", secondary=knowledge_tags, back_populates="knowledge_items")
    embedding = relationship("Embedding", back_populates="knowledge", uselist=False, cascade="all, delete-orphan")
    favourites = relationship("Favourite", back_populates="knowledge", cascade="all, delete-orphan")


class Embedding(Base):
    __tablename__ = "embeddings"

    id = Column(Integer, primary_key=True, index=True)
    knowledge_id = Column(
        Integer,
        ForeignKey("saved_knowledge.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    provider = Column(String(64), nullable=False, default="local-semantic")
    model_name = Column(String(120), nullable=False, default="mindstack-tfidf-svd-v1")
    dimensions = Column(Integer, nullable=False, default=256)
    vector_json = Column(Text, nullable=False)
    content_hash = Column(String(64), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    knowledge = relationship("SavedKnowledge", back_populates="embedding")


class Favourite(Base):
    __tablename__ = "favourites"
    __table_args__ = (
        UniqueConstraint("user_id", "knowledge_id", name="uq_favourite_user_knowledge"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    knowledge_id = Column(Integer, ForeignKey("saved_knowledge.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="favourites")
    knowledge = relationship("SavedKnowledge", back_populates="favourites")


class SearchHistory(Base):
    __tablename__ = "search_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    query = Column(String(500), nullable=False)
    mode = Column(String(32), default="semantic", nullable=False)
    result_count = Column(Integer, default=0, nullable=False)
    top_similarity = Column(Float, default=0.0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="search_history")


class AIComparison(Base):
    __tablename__ = "ai_comparisons"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(240), nullable=False)
    knowledge_ids_json = Column(Text, nullable=False)
    result_json = Column(Text, nullable=False)
    ai_mode = Column(String(64), default="local-fallback", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="comparisons")


class ActivityLog(Base):
    __tablename__ = "activity_logs"
    __table_args__ = (
        Index("ix_activity_user_created", "user_id", "created_at"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    action = Column(String(64), nullable=False)
    entity_type = Column(String(64), nullable=False)
    entity_id = Column(Integer, nullable=True)
    entity_title = Column(String(240), default="", nullable=False)
    details_json = Column(Text, default="{}", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="activity_logs")
