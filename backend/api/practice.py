"""Practice prompt generation endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from backend.api.deps import AppContainer, get_container
from backend.models.schemas import PracticeRequest

router = APIRouter(prefix="/api/practice", tags=["practice"])


@router.post("/generate")
def generate_practice(payload: PracticeRequest, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(payload.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if payload.mode == "code":
        generated = c.course_registry.generate_playground_snippet(language_id=payload.language)
        return {"prompt": generated}

    weakness_profile = c.adaptive_engine.analyze(payload.user_id)
    generated = c.word_generator.generate(
        mode=payload.mode,
        word_count=payload.word_count,
        include_punctuation=payload.include_punctuation,
        include_numbers=payload.include_numbers,
        focus_keys=payload.focus_keys or None,
        weakness_profile=weakness_profile,
        custom_text=payload.custom_text,
    )
    return {"prompt": generated}


@router.get("/config")
def get_practice_config(c: AppContainer = Depends(get_container)) -> dict:
    return {
        "app": c.settings.app,
        "practice": c.settings.practice,
        "keyboard_layout": c.keyboard_layout,
        "code_languages": [
            {"id": lang["id"], "name": lang["name"], "badge": lang.get("badge", "")}
            for lang in c.course_registry.list_languages()
        ],
    }
