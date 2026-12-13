"""Dynamic theme loader reading separate JSON files from themes/."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any


class ThemeRegistry:
    """Discovers and validates modular theme files without hardcoding theme lists."""

    REQUIRED_TOKENS = {
        "bg",
        "bg_alt",
        "surface",
        "surface_elevated",
        "border",
        "text",
        "text_muted",
        "text_sub",
        "accent",
        "accent_hover",
        "accent_contrast",
        "caret",
        "error",
        "error_bg",
        "warning",
        "success",
    }

    def __init__(self, themes_dir: Path, default_theme: str) -> None:
        self.themes_dir = Path(themes_dir)
        self.default_theme = default_theme
        self._cache: dict[str, dict[str, Any]] = {}
        self.reload()

    def reload(self) -> None:
        """Scan themes/*.json and load valid themes into memory."""
        loaded: dict[str, dict[str, Any]] = {}
        if self.themes_dir.exists():
            for file_path in sorted(self.themes_dir.glob("*.json")):
                with file_path.open("r", encoding="utf-8") as fh:
                    data = json.load(fh)
                theme_id = str(data.get("id") or file_path.stem)
                tokens = data.get("tokens", {})
                if not self.REQUIRED_TOKENS.issubset(tokens.keys()):
                    continue
                data["id"] = theme_id
                loaded[theme_id] = data
        self._cache = loaded

    def list_themes(self) -> list[dict[str, Any]]:
        """Return all themes sorted with the configured default theme first."""
        items = list(self._cache.values())
        items.sort(key=lambda t: (t["id"] != self.default_theme, t.get("name", t["id"])))
        return items

    def get_theme(self, theme_id: str) -> dict[str, Any] | None:
        """Return a specific theme by ID, or None if not found."""
        return self._cache.get(theme_id)

    def exists(self, theme_id: str) -> bool:
        return theme_id in self._cache
