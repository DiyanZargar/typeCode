"""User profile and dashboard summary endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from backend.api.deps import AppContainer, get_container
from backend.models.schemas import UserCreate, UserUpdate

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("")
def list_users(c: AppContainer = Depends(get_container)) -> dict:
    return {"users": c.user_repo.list_all()}


@router.post("", status_code=201)
def create_user(payload: UserCreate, c: AppContainer = Depends(get_container)) -> dict:
    if c.user_repo.get_by_username(payload.username.strip().lower()):
        raise HTTPException(status_code=409, detail="Username already exists")
    theme = payload.theme or c.settings.app["default_theme"]
    if not c.themes.exists(theme):
        theme = c.settings.app["default_theme"]
    user = c.user_repo.create(
        username=payload.username,
        display_name=payload.display_name,
        theme=theme,
        daily_goal_minutes=int(c.settings.app["default_daily_goal_minutes"]),
        weekly_goal_minutes=int(c.settings.app["default_weekly_goal_minutes"]),
        target_wpm=int(c.settings.app["default_target_wpm"]),
        target_accuracy=float(c.settings.app["default_target_accuracy"]),
    )
    return {"user": user}


@router.get("/{user_id}/dashboard")
def get_dashboard(user_id: int, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    aggregates = c.session_repo.get_dashboard_aggregates(user_id)
    recent_sessions = c.session_repo.list_recent(user_id, limit=25)
    weakness = c.adaptive_engine.analyze(user_id)
    progress_map = c.lesson_repo.get_progress_map(user_id)
    lessons = c.lesson_generator.list_lessons(progress_map)
    completed_lessons = sum(1 for item in lessons if item["completed"])
    return {
        "user": user,
        "aggregates": aggregates,
        "recent_sessions": recent_sessions,
        "weakness": {
            "coverage_pct": weakness["coverage_pct"],
            "mastery_pct": weakness["mastery_pct"],
        },
        "lesson_summary": {
            "completed": completed_lessons,
            "total": len(lessons),
            "next_lesson": next((l for l in lessons if not l["completed"]), lessons[-1] if lessons else None),
        },
    }


@router.get("/{user_id}/analytics")
def get_user_analytics(
    user_id: int,
    days: int | None = None,
    c: AppContainer = Depends(get_container),
) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    progress = c.session_repo.get_progress_analytics(user_id, days=days)
    weakness = c.adaptive_engine.analyze(user_id)
    return {
        **progress,
        "weak_keys": weakness["weak_keys"],
        "all_key_stats": weakness["all_key_stats"],
        "confusion_pairs": weakness["confusion_pairs"],
        "weak_bigrams": weakness["weak_bigrams"],
        "hesitated_words": weakness["hesitated_words"],
    }


@router.patch("/{user_id}")
def update_user(user_id: int, payload: UserUpdate, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    updates = payload.model_dump(exclude_none=True)
    if "theme" in updates and not c.themes.exists(updates["theme"]):
        raise HTTPException(status_code=400, detail="Unknown theme ID")
    updated = c.user_repo.update_profile(user_id, updates)
    return {"user": updated}


@router.delete("/{user_id}")
def delete_user(user_id: int, c: AppContainer = Depends(get_container)) -> dict:
    users = c.user_repo.list_all()
    if len(users) <= 1:
        raise HTTPException(status_code=400, detail="Cannot delete the only local profile")
    deleted = c.user_repo.delete_user(user_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="User not found")
    return {"deleted": True}
