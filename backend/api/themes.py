"""Theme discovery and SQLite retention/flush endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from backend.api.deps import AppContainer, get_container
from backend.models.schemas import FlushRequest

themes_router = APIRouter(prefix="/api/themes", tags=["themes"])
maintenance_router = APIRouter(prefix="/api/maintenance", tags=["maintenance"])


@themes_router.get("")
def list_themes(c: AppContainer = Depends(get_container)) -> dict:
    c.themes.reload()
    return {
        "default_theme": c.settings.app["default_theme"],
        "themes": c.themes.list_themes(),
    }


@themes_router.get("/{theme_id}")
def get_theme(theme_id: str, c: AppContainer = Depends(get_container)) -> dict:
    theme = c.themes.get_theme(theme_id)
    if not theme:
        raise HTTPException(status_code=404, detail="Theme not found")
    return {"theme": theme}


@maintenance_router.get("/storage")
def get_storage(c: AppContainer = Depends(get_container)) -> dict:
    return {
        "storage": c.db.get_storage_metrics(),
        "retention_policy": c.settings.retention,
    }


@maintenance_router.post("/flush")
def flush_storage(payload: FlushRequest, c: AppContainer = Depends(get_container)) -> dict:
    if payload.user_id is not None:
        user = c.user_repo.get_by_id(payload.user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        result = c.retention_manager.compact_user(
            user_id=payload.user_id,
            keep_recent_sessions=payload.keep_recent_sessions,
            prune_low_signal=payload.prune_low_signal,
            reset_weakness_data=payload.reset_weakness_data,
            full_vacuum=payload.vacuum,
        )
        return {"results": [result], "storage": result["storage"]}

    results = []
    for u in c.user_repo.list_all():
        results.append(
            c.retention_manager.compact_user(
                user_id=int(u["id"]),
                keep_recent_sessions=payload.keep_recent_sessions,
                prune_low_signal=payload.prune_low_signal,
                reset_weakness_data=payload.reset_weakness_data,
                full_vacuum=False,
            )
        )
    if payload.vacuum:
        c.db.vacuum_full()
    return {"results": results, "storage": c.db.get_storage_metrics()}
