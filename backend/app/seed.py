import re
from sqlalchemy.orm import Session
from app.models import AIPlatform

DEFAULT_PLATFORMS = [
    {
        "name": "ChatGPT",
        "slug": "chatgpt",
        "color": "#10A37F",
        "description": "OpenAI conversational AI assistant",
        "website_url": "https://chatgpt.com",
    },
    {
        "name": "Google Gemini",
        "slug": "gemini",
        "color": "#4285F4",
        "description": "Google DeepMind multimodal AI model",
        "website_url": "https://gemini.google.com",
    },
    {
        "name": "Claude",
        "slug": "claude",
        "color": "#D97757",
        "description": "Anthropic AI assistant",
        "website_url": "https://claude.ai",
    },
    {
        "name": "Perplexity",
        "slug": "perplexity",
        "color": "#20B2AA",
        "description": "AI answer engine with web citations",
        "website_url": "https://www.perplexity.ai",
    },
    {
        "name": "Other AI",
        "slug": "other",
        "color": "#8B5CF6",
        "description": "Other AI models, local LLMs, or research assistants",
        "website_url": "",
    },
]


def slugify(value: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9\s-]", "", value.strip().lower())
    cleaned = re.sub(r"[\s_-]+", "-", cleaned).strip("-")
    return cleaned or "general"


def seed_default_platforms(db: Session) -> None:
    existing_slugs = {p.slug for p in db.query(AIPlatform.slug).all()}
    created = False
    for item in DEFAULT_PLATFORMS:
        if item["slug"] not in existing_slugs:
            db.add(AIPlatform(**item, is_default=True))
            created = True
    if created:
        db.commit()
