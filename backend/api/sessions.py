"""Session recording and silent adaptive learning ingestion endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from backend.api.deps import AppContainer, get_container
from backend.models.schemas import SessionSubmit

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


@router.post("", status_code=201)
def submit_session(payload: SessionSubmit, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(payload.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    pattern_snapshot = c.adaptive_engine.build_session_snapshot(payload)
    session_row = c.session_repo.create(
        user_id=payload.user_id,
        mode=payload.mode,
        sub_mode=payload.sub_mode,
        lesson_id=payload.lesson_id,
        duration_seconds=payload.duration_seconds,
        wpm=payload.wpm,
        raw_wpm=payload.raw_wpm,
        accuracy=payload.accuracy,
        consistency=payload.consistency,
        total_chars=payload.total_chars,
        correct_chars=payload.correct_chars,
        error_chars=payload.error_chars,
        weak_keys_targeted=payload.weak_keys_targeted,
        pattern_snapshot=pattern_snapshot,
    )

    c.user_repo.record_session_summary(
        user_id=payload.user_id,
        wpm=payload.wpm,
        accuracy=payload.accuracy,
        duration_seconds=payload.duration_seconds,
    )

    lesson_progress = None
    if payload.mode == "learn_code" and payload.course_language and payload.lesson_id:
        course_lesson = c.course_registry.get_lesson(payload.course_language, payload.lesson_id)
        if course_lesson:
            lesson_progress = c.course_repo.record_attempt(
                user_id=payload.user_id,
                language_id=payload.course_language,
                lesson_id=payload.lesson_id,
                wpm=payload.wpm,
                accuracy=payload.accuracy,
                min_accuracy=float(course_lesson.get("min_accuracy", 90.0)),
            )
    elif payload.mode == "complexity" and payload.course_language and payload.lesson_id:
        problem = c.complexity_registry.get_problem(payload.lesson_id)
        if problem:
            lesson_progress = c.complexity_repo.record_attempt(
                user_id=payload.user_id,
                scope_value=payload.course_language,
                item_value=payload.lesson_id,
                wpm=payload.wpm,
                accuracy=payload.accuracy,
                min_accuracy=float(problem.get("min_accuracy", 90.0)),
            )
    elif payload.lesson_id:
        lesson = c.lesson_generator.get_lesson(payload.lesson_id)
        if lesson:
            lesson_progress = c.lesson_repo.record_lesson_attempt(
                user_id=payload.user_id,
                lesson_id=payload.lesson_id,
                wpm=payload.wpm,
                accuracy=payload.accuracy,
                min_accuracy=float(lesson.get("min_accuracy", 94.0)),
                target_wpm=float(lesson.get("target_wpm", 35.0)),
            )

    c.adaptive_engine.ingest_session(payload)

    updated_user = c.user_repo.get_by_id(payload.user_id)
    if updated_user:
        c.retention_manager.maybe_auto_compact(
            user_id=payload.user_id,
            total_sessions=int(updated_user["total_sessions"]),
        )

    return {
        "session": session_row,
        "user": updated_user,
        "lesson_progress": lesson_progress,
    }


@router.get("/{user_id}")
def list_sessions(user_id: int, limit: int = 30, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return {"sessions": c.session_repo.list_recent(user_id, limit=min(150, max(1, limit)))}
