"""FastAPI application factory for KeyForge."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.api.complexities import router as complexities_router
from backend.api.courses import router as courses_router
from backend.api.deps import AppContainer
from backend.api.lessons import router as lessons_router
from backend.api.practice import router as practice_router
from backend.api.sessions import router as sessions_router
from backend.api.themes import maintenance_router, themes_router
from backend.api.users import router as users_router
from config.settings import AppSettings, load_settings


def create_app(
    config_path: Path | None = None,
    db_path_override: Path | None = None,
) -> FastAPI:
    """Create and wire the FastAPI application from external configuration."""
    settings: AppSettings = load_settings(
        config_path=config_path,
        db_path_override=db_path_override,
    )
    app = FastAPI(
        title=settings.app["name"],
        version=settings.app["version"],
        description=settings.app["tagline"],
    )
    app.state.container = AppContainer.build(settings)

    @app.middleware("http")
    async def disable_static_cache(request: Request, call_next):
        response = await call_next(request)
        if request.url.path == "/" or request.url.path.startswith("/static/"):
            response.headers["Cache-Control"] = "no-store, must-revalidate"
        return response

    for router in (
        users_router,
        practice_router,
        sessions_router,
        lessons_router,
        courses_router,
        complexities_router,
        themes_router,
        maintenance_router,
    ):
        app.include_router(router)

    @app.get("/api/health")
    def health() -> dict:
        return {
            "status": "ok",
            "app": settings.app["name"],
            "version": settings.app["version"],
        }

    frontend_dir = settings.frontend_dir
    if frontend_dir.exists():
        app.mount("/static", StaticFiles(directory=str(frontend_dir)), name="static")

        @app.get("/", include_in_schema=False)
        def serve_index() -> FileResponse:
            return FileResponse(str(frontend_dir / "index.html"))

    return app


app = create_app()
