import secrets
from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "MindStack"
    environment: str = "development"
    frontend_origin: str = "http://localhost:5173"

    # Security
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 days

    # Database (PostgreSQL in production, SQLite fallback locally)
    database_url: str = "sqlite:///./mindstack.db"

    # AI / LLM Configuration
    ai_provider: str = "auto"  # auto | gemini | openai | anthropic
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-latest"

    # Embeddings Configuration
    embedding_provider: str = "auto"  # auto | sentence-transformers | gemini | openai | local
    sentence_transformer_model: str = "all-MiniLM-L6-v2"

    # Uploads
    max_upload_size_mb: int = 10

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        validate_default=True,
    )

    @field_validator("jwt_secret_key", mode="after")
    @classmethod
    def private_secret(cls, value: str) -> str:
        # Unset, or a placeholder anyone can read in this repository: use a random key. Logins reset on restart.
        public = ("", "change-this-to-a-strong-random-secret-in-production", "mindstack-docker-secret-change-in-prod",
                  "mindstack-dev-secret-change-in-production-9f8e7d6c5b4a")
        return secrets.token_urlsafe(48) if value in public else value

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def allowed_origins(self) -> list[str]:
        origins = [o.strip() for o in self.frontend_origin.split(",") if o.strip()]
        for default_origin in ("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"):
            if default_origin not in origins:
                origins.append(default_origin)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
