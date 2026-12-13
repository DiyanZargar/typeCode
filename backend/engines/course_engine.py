"""Dynamic multi-language coding course registry and Playground code snippet generator."""

from __future__ import annotations

import json
import random
from pathlib import Path
from typing import Any

from backend.core.base import BaseGenerator


class CourseRegistry(BaseGenerator):
    """Loads modular language knowledge bases from data/courses/<lang>/ without hardcoding."""

    def __init__(
        self,
        courses_dir: Path,
        words_data: dict[str, Any],
        practice_cfg: dict[str, Any],
    ) -> None:
        super().__init__(words_data, practice_cfg)
        self.courses_dir = Path(courses_dir)
        self._languages: dict[str, dict[str, Any]] = {}
        self._lessons_by_lang: dict[str, list[dict[str, Any]]] = {}
        self._lesson_lookup: dict[tuple[str, str], dict[str, Any]] = {}
        self.reload()

    def reload(self) -> None:
        self._languages.clear()
        self._lessons_by_lang.clear()
        self._lesson_lookup.clear()

        if not self.courses_dir.exists():
            return

        manifests: list[dict[str, Any]] = []
        for lang_dir in sorted(self.courses_dir.iterdir()):
            manifest_path = lang_dir / "manifest.json"
            if not lang_dir.is_dir() or not manifest_path.exists():
                continue
            with manifest_path.open("r", encoding="utf-8") as fh:
                manifest = json.load(fh)
            lang_id = str(manifest.get("id") or lang_dir.name)
            manifest["id"] = lang_id
            manifest["_dir"] = lang_dir
            manifests.append(manifest)

        manifests.sort(key=lambda m: (int(m.get("order", 99)), m.get("name", m["id"])))

        for manifest in manifests:
            lang_id = manifest["id"]
            lang_dir: Path = manifest.pop("_dir")
            lessons: list[dict[str, Any]] = []
            order_counter = 1

            for topic_file in sorted(lang_dir.glob("[0-9][0-9]_*.json")):
                with topic_file.open("r", encoding="utf-8") as fh:
                    topic_data = json.load(fh)
                topic_title = str(topic_data.get("topic", topic_file.stem))
                day_range = str(topic_data.get("days", ""))
                for item in topic_data.get("lessons", []):
                    lesson_id = str(item.get("id") or f"{lang_id}-{order_counter:03d}")
                    lesson = {
                        "id": lesson_id,
                        "order": order_counter,
                        "language_id": lang_id,
                        "language_name": manifest["name"],
                        "topic": topic_title,
                        "days": day_range,
                        "title": item["title"],
                        "summary": item["summary"],
                        "code": item["code"],
                        "walkthrough": list(item.get("walkthrough", [])),
                        "ai_concept": item.get("ai_concept", ""),
                        "expected_output": item.get("expected_output", ""),
                        "min_accuracy": float(item.get("min_accuracy", 80.0)),
                        "is_project": bool(item.get("is_project", False)),
                    }
                    lessons.append(lesson)
                    self._lesson_lookup[(lang_id, lesson_id)] = lesson
                    order_counter += 1

            manifest["lesson_count"] = len(lessons)
            manifest["topics_count"] = len(list(lang_dir.glob("[0-9][0-9]_*.json")))
            self._languages[lang_id] = manifest
            self._lessons_by_lang[lang_id] = lessons

    def list_languages(self, completed_counts: dict[str, int] | None = None) -> list[dict[str, Any]]:
        counts = completed_counts or {}
        items: list[dict[str, Any]] = []
        for lang_id, meta in self._languages.items():
            total = len(self._lessons_by_lang.get(lang_id, []))
            done = int(counts.get(lang_id, 0))
            items.append({**meta, "completed_count": min(done, total), "total_lessons": total})
        return items

    def get_language(self, language_id: str) -> dict[str, Any] | None:
        return self._languages.get(language_id)

    def list_lessons(
        self,
        language_id: str,
        progress_map: dict[str, dict[str, Any]] | None = None,
    ) -> list[dict[str, Any]]:
        prog_map = progress_map or {}
        lessons = self._lessons_by_lang.get(language_id, [])
        enriched: list[dict[str, Any]] = []
        prev_completed = True
        for lesson in lessons:
            prog = prog_map.get(lesson["id"], {})
            completed = bool(prog.get("completed", 0))
            unlocked = prev_completed or completed
            prev_completed = completed
            enriched.append(
                {
                    "id": lesson["id"],
                    "order": lesson["order"],
                    "language_id": lesson["language_id"],
                    "topic": lesson["topic"],
                    "days": lesson["days"],
                    "title": lesson["title"],
                    "summary": lesson["summary"],
                    "is_project": lesson["is_project"],
                    "min_accuracy": lesson["min_accuracy"],
                    "attempts": int(prog.get("attempts", 0)),
                    "best_wpm": float(prog.get("best_wpm", 0.0)),
                    "best_accuracy": float(prog.get("best_accuracy", 0.0)),
                    "completed": completed,
                    "unlocked": unlocked,
                }
            )
        return enriched

    def is_lesson_unlocked(
        self,
        language_id: str,
        lesson_id: str,
        progress_map: dict[str, dict[str, Any]],
    ) -> bool:
        lessons = self._lessons_by_lang.get(language_id, [])
        for idx, lesson in enumerate(lessons):
            if lesson["id"] == lesson_id:
                if idx == 0 or progress_map.get(lesson_id, {}).get("completed"):
                    return True
                prev_id = lessons[idx - 1]["id"]
                return bool(progress_map.get(prev_id, {}).get("completed"))
        return False

    def get_lesson(self, language_id: str, lesson_id: str) -> dict[str, Any] | None:
        return self._lesson_lookup.get((language_id, lesson_id))

    def generate(self, language_id: str, lesson_id: str) -> dict[str, Any]:
        lesson = self.get_lesson(language_id, lesson_id)
        if not lesson:
            raise KeyError(f"Unknown course lesson: {language_id}/{lesson_id}")
        lessons = self._lessons_by_lang.get(language_id, [])
        idx = next((i for i, l in enumerate(lessons) if l["id"] == lesson_id), 0)
        next_lesson_id = lessons[idx + 1]["id"] if idx + 1 < len(lessons) else None
        return {
            "mode": "learn_code",
            "text": lesson["code"],
            "tokens": lesson["code"].split(),
            "targeted_keys": [],
            "source": f"{lesson['language_name']} • {lesson['topic']}",
            "lesson": lesson,
            "next_lesson_id": next_lesson_id,
        }

    def generate_playground_snippet(
        self,
        language_id: str | None = None,
        seed: int | None = None,
    ) -> dict[str, Any]:
        rng = random.Random(seed)
        lang_id = language_id if language_id in self._lessons_by_lang else next(iter(self._lessons_by_lang), None)
        if not lang_id:
            return {"mode": "code", "text": "print('hello')", "tokens": ["print('hello')"], "targeted_keys": [], "source": "Code"}
        lessons = self._lessons_by_lang[lang_id]
        chosen = rng.choice(lessons)
        return {
            "mode": "code",
            "language": lang_id,
            "text": chosen["code"],
            "tokens": chosen["code"].split(),
            "targeted_keys": [],
            "source": f"{chosen['language_name']}: {chosen['title']}",
        }
