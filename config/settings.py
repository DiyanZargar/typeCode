"""Central configuration loader for KeyForge.

Reads defaults from config/defaults.json and allows environment-variable
overrides without hardcoding parameters inside application modules.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any


ROOT_DIR = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class AppSettings:
    """Strongly-typed configuration container derived from defaults.json."""

    root_dir: Path
    config_dir: Path
    data_dir: Path
    themes_dir: Path
    frontend_dir: Path
    storage_dir: Path
    db_path: Path
    raw: dict[str, Any]

    @property
    def app(self) -> dict[str, Any]:
        return self.raw["app"]

    @property
    def database(self) -> dict[str, Any]:
        return self.raw["database"]

    @property
    def retention(self) -> dict[str, Any]:
        return self.raw["retention"]

    @property
    def adaptive(self) -> dict[str, Any]:
        return self.raw["adaptive"]

    @property
    def practice(self) -> dict[str, Any]:
        return self.raw["practice"]


def load_settings(
    config_path: Path | None = None,
    db_path_override: Path | None = None,
) -> AppSettings:
    """Load configuration JSON and resolve workspace directories."""
    config_dir = ROOT_DIR / "config"
    target_config = config_path or (config_dir / "defaults.json")
    with target_config.open("r", encoding="utf-8") as fh:
        raw: dict[str, Any] = json.load(fh)

    storage_dir = Path(os.environ.get("TYPECODE_STORAGE_DIR", ROOT_DIR / "storage"))
    storage_dir.mkdir(parents=True, exist_ok=True)

    env_db = os.environ.get("TYPECODE_DB_PATH")
    resolved_db = (
        db_path_override
        if db_path_override is not None
        else (Path(env_db) if env_db else storage_dir / raw["database"]["filename"])
    )

    if env_host := os.environ.get("TYPECODE_HOST"):
        raw["app"]["host"] = env_host
    if env_port := os.environ.get("TYPECODE_PORT"):
        raw["app"]["port"] = int(env_port)

    return AppSettings(
        root_dir=ROOT_DIR,
        config_dir=config_dir,
        data_dir=ROOT_DIR / "data",
        themes_dir=ROOT_DIR / "themes",
        frontend_dir=ROOT_DIR / "frontend",
        storage_dir=storage_dir,
        db_path=resolved_db,
        raw=raw,
    )
