"""Lesson curriculum endpoints (10 stages, 600 progressive lessons)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from backend.api.deps import AppContainer, get_container

router = APIRouter(prefix="/api/lessons", tags=["lessons"])


@router.get("/{user_id}/stages")
def list_stages(user_id: int, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    progress = c.lesson_repo.get_progress_map(user_id)
    stages = c.lesson_generator.list_stages_with_progress(progress)
    total_completed = sum(s["completed_count"] for s in stages)
    total_lessons = sum(s["lesson_count"] for s in stages)
    return {
        "stages": stages,
        "completed": total_completed,
        "total": total_lessons,
    }


@router.get("/{user_id}")
def list_lessons(user_id: int, stage_id: str | None = None, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    progress = c.lesson_repo.get_progress_map(user_id)
    return {"lessons": c.lesson_generator.list_lessons(progress, stage_id=stage_id)}


@router.get("/{user_id}/{lesson_id}/start")
def start_lesson(user_id: int, lesson_id: str, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    lesson = c.lesson_generator.get_lesson(lesson_id)
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    progress = c.lesson_repo.get_progress_map(user_id)
    if not c.lesson_generator.is_lesson_unlocked(lesson_id, progress):
        raise HTTPException(
            status_code=403,
            detail=f"Lesson {lesson['order']} is locked. Clear Lesson {lesson['order'] - 1} first.",
        )
    weakness = c.adaptive_engine.analyze(user_id)
    generated = c.lesson_generator.generate(lesson_id=lesson_id, weakness_profile=weakness)
    next_order = int(lesson["order"]) + 1
    next_lesson_id = f"lesson-{next_order:03d}" if c.lesson_generator.get_lesson(f"lesson-{next_order:03d}") else None
    return {**generated, "next_lesson_id": next_lesson_id}
