"""Learn Code multi-language course endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from backend.api.deps import AppContainer, get_container

router = APIRouter(prefix="/api/courses", tags=["courses"])


@router.get("/{user_id}/languages")
def list_languages(user_id: int, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    counts = c.course_repo.get_completed_counts_by_language(user_id)
    return {"languages": c.course_registry.list_languages(counts)}


@router.get("/{user_id}/{language_id}/lessons")
def list_course_lessons(user_id: int, language_id: str, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    lang = c.course_registry.get_language(language_id)
    if not lang:
        raise HTTPException(status_code=404, detail="Language course not found")
    progress = c.course_repo.get_progress_map(user_id, language_id)
    lessons = c.course_registry.list_lessons(language_id, progress)
    return {"language": lang, "lessons": lessons}


@router.get("/{user_id}/{language_id}/{lesson_id}/start")
def start_course_lesson(
    user_id: int,
    language_id: str,
    lesson_id: str,
    c: AppContainer = Depends(get_container),
) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    lesson = c.course_registry.get_lesson(language_id, lesson_id)
    if not lesson:
        raise HTTPException(status_code=404, detail="Course lesson not found")
    progress = c.course_repo.get_progress_map(user_id, language_id)
    if not c.course_registry.is_lesson_unlocked(language_id, lesson_id, progress):
        raise HTTPException(
            status_code=403,
            detail=f"Lesson {lesson['order']} is locked. Clear Lesson {lesson['order'] - 1} first.",
        )
    return c.course_registry.generate(language_id, lesson_id)
