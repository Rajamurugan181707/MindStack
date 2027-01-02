import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.routers import auth, collections, dashboard, intelligence, knowledge
from app.seed import seed_default_platforms

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_default_platforms(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="MindStack – AI Knowledge Management Platform API",
    description="Centralized multi-AI knowledge hub with semantic search, RAG assistant, cross-AI comparison, duplicate detection, and connected knowledge mapping.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(collections.router)
app.include_router(knowledge.router)
app.include_router(intelligence.router)
app.include_router(dashboard.router)


@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "service": "MindStack API",
        "environment": settings.environment,
        "database": "postgresql" if settings.database_url.startswith("postgres") else "sqlite",
    }


# Serve compiled React SPA in single-container production deployments (e.g., Railway)
static_dir_env = os.environ.get("STATIC_DIR", "")
static_path = Path(static_dir_env) if static_dir_env else Path(__file__).resolve().parent.parent / "static"
if static_path.is_dir() and (static_path / "index.html").is_file():
    assets_dir = static_path / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    root_real = os.path.realpath(static_path)
    root_prefix = root_real + os.sep

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API route not found")
        if full_path:
            candidate = os.path.realpath(os.path.join(root_real, full_path))
            # ".." in the address must never reach files outside the built site.
            if candidate.startswith(root_prefix) and os.path.isfile(candidate):
                return FileResponse(candidate)
        return FileResponse(os.path.join(root_real, "index.html"))
