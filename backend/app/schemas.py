from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, Field, field_validator


# --- Auth & User ---

class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Please provide a valid email address")
        return v


class UserLogin(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    bio: Optional[str] = Field(None, max_length=300)
    local_only_ai: Optional[bool] = None
    auto_categorize: Optional[bool] = None


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    bio: str
    local_only_ai: bool
    auto_categorize: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Platforms, Categories, Collections, Tags ---

class PlatformOut(BaseModel):
    id: int
    name: str
    slug: str
    color: str
    description: str
    website_url: str

    model_config = {"from_attributes": True}


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    color: str = Field("#818CF8", max_length=20)
    description: str = Field("", max_length=255)


class CategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    color: str
    description: str
    is_ai_generated: bool
    entry_count: int = 0

    model_config = {"from_attributes": True}


class CollectionCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: str = Field("", max_length=400)
    color: str = Field("#6366F1", max_length=20)
    icon: str = Field("folder", max_length=40)


class CollectionUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    description: Optional[str] = Field(None, max_length=400)
    color: Optional[str] = Field(None, max_length=20)
    icon: Optional[str] = Field(None, max_length=40)


class CollectionOut(BaseModel):
    id: int
    name: str
    description: str
    color: str
    icon: str
    entry_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TagOut(BaseModel):
    id: int
    name: str
    slug: str
    entry_count: int = 0

    model_config = {"from_attributes": True}


# --- Knowledge Entries ---

class KnowledgeCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=240)
    original_response: str = Field(..., min_length=5)
    source_prompt: str = Field("", max_length=4000)
    platform_slug: str = Field("chatgpt", max_length=80)
    category_name: Optional[str] = Field(None, max_length=100)
    collection_id: Optional[int] = None
    tags: list[str] = Field(default_factory=list)
    source_url: str = Field("", max_length=500)
    user_notes: str = Field("", max_length=10000)
    source_type: str = Field("manual", max_length=32)
    source_filename: str = Field("", max_length=255)
    is_private: bool = False
    auto_categorize: bool = True


class KnowledgeUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=240)
    original_response: Optional[str] = Field(None, min_length=5)
    source_prompt: Optional[str] = Field(None, max_length=4000)
    platform_slug: Optional[str] = Field(None, max_length=80)
    category_name: Optional[str] = Field(None, max_length=100)
    collection_id: Optional[int] = None
    clear_collection: bool = False
    tags: Optional[list[str]] = None
    source_url: Optional[str] = Field(None, max_length=500)
    user_notes: Optional[str] = Field(None, max_length=10000)
    is_archived: Optional[bool] = None
    is_private: Optional[bool] = None


class KnowledgeOut(BaseModel):
    id: int
    title: str
    original_response: str
    source_prompt: str
    platform: Optional[PlatformOut] = None
    category: Optional[CategoryOut] = None
    collection_id: Optional[int] = None
    collection_name: Optional[str] = None
    tags: list[str] = Field(default_factory=list)
    source_url: str
    user_notes: str
    source_type: str
    source_filename: str
    is_archived: bool
    is_private: bool
    is_favourite: bool = False
    ai_categorized: bool
    ai_confidence: float
    view_count: int
    word_count: int
    summaries: dict[str, Any] = Field(default_factory=dict)
    last_accessed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class CategorizePreviewRequest(BaseModel):
    title: str = ""
    content: str = Field(..., min_length=5)


class CategorizePreviewResponse(BaseModel):
    category: str
    tags: list[str]
    confidence: float
    ai_mode: str
    reasoning: str


class SummarizeRequest(BaseModel):
    mode: str = Field("short_summary", pattern="^(short_summary|bullet_notes|key_takeaways|important_concepts|revision_notes|all)$")
    force_refresh: bool = False


class SummarizeResponse(BaseModel):
    knowledge_id: int
    mode: str
    summaries: dict[str, Any]
    ai_mode: str
    preserved_original: bool = True


# --- Semantic Search ---

class SemanticSearchRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=500)
    limit: int = Field(12, ge=1, le=50)
    platform_slug: Optional[str] = None
    category_id: Optional[int] = None
    collection_id: Optional[int] = None
    include_archived: bool = False


class SemanticSearchHit(BaseModel):
    entry: KnowledgeOut
    similarity_score: float
    matched_snippet: str
    matched_terms: list[str] = Field(default_factory=list)


class SemanticSearchResponse(BaseModel):
    query: str
    embedding_provider: str
    total_candidates: int
    results: list[SemanticSearchHit]


class SearchHistoryOut(BaseModel):
    id: int
    query: str
    mode: str
    result_count: int
    top_similarity: float
    created_at: datetime

    model_config = {"from_attributes": True}


# --- AI Knowledge Assistant (RAG) ---

class AssistantQueryRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=1500)
    top_k: int = Field(5, ge=1, le=12)
    collection_id: Optional[int] = None
    platform_slug: Optional[str] = None


class AssistantSource(BaseModel):
    id: int
    title: str
    platform_name: str
    platform_color: str
    category_name: Optional[str] = None
    similarity_score: float
    excerpt: str
    created_at: datetime


class AssistantResponse(BaseModel):
    question: str
    answer: str
    grounded: bool
    sources: list[AssistantSource]
    ai_mode: str
    embedding_provider: str
    transparency_note: str


# --- Cross-AI Comparison ---

class CompareRequest(BaseModel):
    knowledge_ids: list[int] = Field(..., min_length=2, max_length=5)
    title: Optional[str] = Field(None, max_length=240)
    save_comparison: bool = True


class ComparisonOut(BaseModel):
    id: Optional[int] = None
    title: str
    entries: list[KnowledgeOut]
    ai_mode: str
    verification_notice: str
    summary: str
    similarities: list[str]
    differences: list[str]
    completeness: list[dict[str, Any]]
    missing_information: list[dict[str, Any]]
    contradictions: list[str]
    accuracy_indicators: list[dict[str, Any]]
    created_at: Optional[datetime] = None


# --- Duplicate Detection ---

class DuplicatePair(BaseModel):
    entry_a: KnowledgeOut
    entry_b: KnowledgeOut
    similarity_score: float
    common_information: list[str]
    unique_to_a: list[str]
    unique_to_b: list[str]


class DuplicateScanResponse(BaseModel):
    threshold: float
    scanned_count: int
    embedding_provider: str
    pairs: list[DuplicatePair]


class DuplicateMergeRequest(BaseModel):
    primary_id: int
    secondary_id: int
    merged_title: Optional[str] = None
    append_secondary_content: bool = True
    combine_notes: bool = True
    combine_tags: bool = True


# --- Knowledge Connections ---

class ConnectionNode(BaseModel):
    id: int
    title: str
    platform_name: str
    platform_color: str
    category_name: str
    tags: list[str]
    word_count: int
    cluster_id: int
    degree: int


class ConnectionEdge(BaseModel):
    source: int
    target: int
    similarity: float
    shared_concepts: list[str]


class KnowledgeCluster(BaseModel):
    cluster_id: int
    label: str
    entry_ids: list[int]
    shared_topics: list[str]
    avg_similarity: float
    suggestion: str


class KnowledgeGraphResponse(BaseModel):
    threshold: float
    embedding_provider: str
    nodes: list[ConnectionNode]
    edges: list[ConnectionEdge]
    clusters: list[KnowledgeCluster]


# --- Dashboard & Analytics ---

class ActivityOut(BaseModel):
    id: int
    action: str
    entity_type: str
    entity_id: Optional[int]
    entity_title: str
    created_at: datetime

    model_config = {"from_attributes": True}


class AIStatusOut(BaseModel):
    llm_available: bool
    llm_provider: str
    llm_model: str
    embedding_provider: str
    embedding_model: str
    database_engine: str
    transparency_message: str
