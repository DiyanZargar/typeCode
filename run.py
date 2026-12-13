"""Convenient entry point for launching KeyForge locally."""

from __future__ import annotations

import uvicorn

from config.settings import load_settings


def main() -> None:
    settings = load_settings()
    uvicorn.run(
        "backend.main:app",
        host=str(settings.app["host"]),
        port=int(settings.app["port"]),
        reload=False,
    )


if __name__ == "__main__":
    main()
