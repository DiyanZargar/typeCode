"""Complexities (DSA & LeetCode patterns with pseudocode and multi-language solutions) endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from backend.api.deps import AppContainer, get_container

router = APIRouter(prefix="/api/complexities", tags=["complexities"])


@router.get("/{user_id}/problems")
def list_problems(user_id: int, c: AppContainer = Depends(get_container)) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    solved = c.complexity_repo.get_completed_by_item(user_id)
    return {
        "languages": c.complexity_registry.list_languages(),
        "topics": c.complexity_registry.list_topics(),
        "problems": c.complexity_registry.list_problems(solved),
    }


@router.get("/{user_id}/{problem_id}/start")
def start_problem(
    user_id: int,
    problem_id: str,
    language: str = Query(default="python"),
    c: AppContainer = Depends(get_container),
) -> dict:
    user = c.user_repo.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if not c.complexity_registry.get_problem(problem_id):
        raise HTTPException(status_code=404, detail="Problem not found")
    return c.complexity_registry.generate(problem_id, language_id=language)
