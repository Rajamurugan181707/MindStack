from collections import Counter
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.database import get_db
from app.models import (
    AIComparison,
    ActivityLog,
    Category,
    Collection,
    Favourite,
    SavedKnowledge,
    SearchHistory,
    User,
)
from app.routers.helpers import get_user_favourite_ids, serialize_knowledge
from app.schemas import ActivityOut
from app.services.ai_provider import ai_provider
from app.services.embeddings import embedding_service

router = APIRouter(tags=["Dashboard & Analytics"])


def _load_user_entries(db: Session, user_id: int) -> list[SavedKnowledge]:
    return (
        db.query(SavedKnowledge)
        .options(
            joinedload(SavedKnowledge.platform),
            joinedload(SavedKnowledge.category),
            joinedload(SavedKnowledge.collection),
            joinedload(SavedKnowledge.tags),
        )
        .filter(SavedKnowledge.user_id == user_id)
        .all()
    )


@router.get("/api/dashboard/summary")
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    all_entries = _load_user_entries(db, current_user.id)
    active_entries = [e for e in all_entries if not e.is_archived]
    fav_ids = get_user_favourite_ids(db, current_user.id)

    total_collections = db.query(Collection).filter(Collection.user_id == current_user.id).count()
    total_categories = db.query(Category).filter(Category.user_id == current_user.id).count()
    total_comparisons = db.query(AIComparison).filter(AIComparison.user_id == current_user.id).count()

    recently_added = sorted(active_entries, key=lambda e: e.created_at, reverse=True)[:5]
    most_accessed = sorted(
        active_entries,
        key=lambda e: (e.view_count or 0, e.last_accessed_at or e.created_at),
        reverse=True,
    )[:5]

    # Platform distribution
    plat_counts: dict[str, dict] = {}
    for e in active_entries:
        name = e.platform.name if e.platform else "Other AI"
        color = e.platform.color if e.platform else "#8B5CF6"
        slug = e.platform.slug if e.platform else "other"
        if slug not in plat_counts:
            plat_counts[slug] = {"name": name, "slug": slug, "color": color, "count": 0}
        plat_counts[slug]["count"] += 1
    platform_distribution = sorted(plat_counts.values(), key=lambda x: x["count"], reverse=True)

    # Category distribution
    cat_counts: dict[str, dict] = {}
    for e in active_entries:
        name = e.category.name if e.category else "Uncategorized"
        color = e.category.color if e.category else "#64748B"
        if name not in cat_counts:
            cat_counts[name] = {"name": name, "color": color, "count": 0}
        cat_counts[name]["count"] += 1
    category_distribution = sorted(cat_counts.values(), key=lambda x: x["count"], reverse=True)[:8]

    # 7-day save velocity
    now = datetime.now(timezone.utc)
    day_buckets = []
    for offset in range(6, -1, -1):
        day = (now - timedelta(days=offset)).date()
        count = sum(1 for e in all_entries if e.created_at.date() == day)
        day_buckets.append({"date": day.strftime("%b %d"), "saved": count})

    recent_activity = (
        db.query(ActivityLog)
        .filter(ActivityLog.user_id == current_user.id)
        .order_by(ActivityLog.created_at.desc())
        .limit(10)
        .all()
    )

    emb_provider, emb_model = embedding_service.active_backend(allow_external=not current_user.local_only_ai)
    ai_status = ai_provider.get_status(emb_provider, emb_model)

    return {
        "stats": {
            "total_saved": len(active_entries),
            "total_archived": len(all_entries) - len(active_entries),
            "total_collections": total_collections,
            "total_categories": total_categories,
            "total_favourites": len(fav_ids),
            "total_comparisons": total_comparisons,
            "total_words": sum(e.word_count or 0 for e in active_entries),
            "total_views": sum(e.view_count or 0 for e in active_entries),
        },
        "recently_added": [serialize_knowledge(e, fav_ids).model_dump(mode="json") for e in recently_added],
        "most_accessed": [serialize_knowledge(e, fav_ids).model_dump(mode="json") for e in most_accessed],
        "platform_distribution": platform_distribution,
        "category_distribution": category_distribution,
        "weekly_trend": day_buckets,
        "recent_activity": [ActivityOut.model_validate(a).model_dump(mode="json") for a in recent_activity],
        "ai_status": ai_status,
    }


@router.get("/api/analytics")
def get_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    all_entries = _load_user_entries(db, current_user.id)
    active = [e for e in all_entries if not e.is_archived]
    fav_count = db.query(Favourite).filter(Favourite.user_id == current_user.id).count()
    search_rows = (
        db.query(SearchHistory)
        .filter(SearchHistory.user_id == current_user.id)
        .order_by(SearchHistory.created_at.desc())
        .limit(30)
        .all()
    )
    comparisons_count = db.query(AIComparison).filter(AIComparison.user_id == current_user.id).count()

    # Platform stats with avg word count and views
    plat_stats: dict[str, dict] = {}
    for e in active:
        slug = e.platform.slug if e.platform else "other"
        name = e.platform.name if e.platform else "Other AI"
        color = e.platform.color if e.platform else "#8B5CF6"
        if slug not in plat_stats:
            plat_stats[slug] = {
                "slug": slug,
                "name": name,
                "color": color,
                "count": 0,
                "total_words": 0,
                "total_views": 0,
            }
        plat_stats[slug]["count"] += 1
        plat_stats[slug]["total_words"] += e.word_count or 0
        plat_stats[slug]["total_views"] += e.view_count or 0

    for item in plat_stats.values():
        item["avg_words"] = round(item["total_words"] / max(1, item["count"]))

    # Category breakdown
    cat_stats: dict[str, dict] = {}
    for e in active:
        name = e.category.name if e.category else "Uncategorized"
        color = e.category.color if e.category else "#64748B"
        if name not in cat_stats:
            cat_stats[name] = {"name": name, "color": color, "count": 0, "views": 0}
        cat_stats[name]["count"] += 1
        cat_stats[name]["views"] += e.view_count or 0

    # Top tags
    tag_counter = Counter(t.name for e in active for t in e.tags)
    top_tags = [{"name": name, "count": cnt} for name, cnt in tag_counter.most_common(16)]

    # Source types
    source_counter = Counter(e.source_type for e in active)
    source_breakdown = [
        {"type": stype, "count": cnt} for stype, cnt in source_counter.items()
    ]

    # 14-day timeline
    now = datetime.now(timezone.utc)
    timeline = []
    for offset in range(13, -1, -1):
        day = (now - timedelta(days=offset)).date()
        saved_cnt = sum(1 for e in all_entries if e.created_at.date() == day)
        search_cnt = sum(1 for s in search_rows if s.created_at.date() == day)
        timeline.append(
            {
                "date": day.strftime("%b %d"),
                "saved": saved_cnt,
                "searches": search_cnt,
            }
        )

    ai_categorized_count = sum(1 for e in active if e.ai_categorized)
    summarized_count = sum(1 for e in active if e.summaries_json and len(e.summaries_json) > 5)

    return {
        "overview": {
            "total_active": len(active),
            "total_archived": len(all_entries) - len(active),
            "total_favourites": fav_count,
            "total_words": sum(e.word_count or 0 for e in active),
            "avg_words_per_entry": round(sum(e.word_count or 0 for e in active) / max(1, len(active))),
            "total_views": sum(e.view_count or 0 for e in active),
            "total_searches": len(search_rows),
            "total_comparisons": comparisons_count,
            "ai_categorized_ratio": round(ai_categorized_count / max(1, len(active)) * 100, 1),
            "summarized_count": summarized_count,
        },
        "platforms": sorted(plat_stats.values(), key=lambda x: x["count"], reverse=True),
        "categories": sorted(cat_stats.values(), key=lambda x: x["count"], reverse=True),
        "top_tags": top_tags,
        "source_breakdown": source_breakdown,
        "timeline": timeline,
        "recent_searches": [
            {
                "id": s.id,
                "query": s.query,
                "result_count": s.result_count,
                "top_similarity": s.top_similarity,
                "created_at": s.created_at,
            }
            for s in search_rows[:10]
        ],
    }
