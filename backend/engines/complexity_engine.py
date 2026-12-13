"""Dynamic DSA / LeetCode-style pattern problem registry & solution prompt generator."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from backend.core.base import BaseGenerator


class ComplexityRegistry(BaseGenerator):
    """Loads multi-language DSA problems, pseudocode, and complexity notes from data/complexities/."""

    def __init__(
        self,
        complexities_dir: Path,
        words_data: dict[str, Any],
        practice_cfg: dict[str, Any],
    ) -> None:
        super().__init__(words_data, practice_cfg)
        self.complexities_dir = Path(complexities_dir)
        self._languages: list[dict[str, str]] = []
        self._language_names: dict[str, str] = {}
        self._topics: list[str] = []
        self._problems: list[dict[str, Any]] = []
        self._lookup: dict[str, dict[str, Any]] = {}
        self.reload()

    def reload(self) -> None:
        self._languages.clear()
        self._language_names.clear()
        self._topics.clear()
        self._problems.clear()
        self._lookup.clear()

        if not self.complexities_dir.exists():
            return

        manifest_path = self.complexities_dir / "manifest.json"
        if manifest_path.exists():
            with manifest_path.open("r", encoding="utf-8") as fh:
                manifest = json.load(fh)
            for lang in manifest.get("languages", []):
                lang_id = str(lang["id"])
                lang_name = str(lang.get("name", lang_id))
                self._languages.append({"id": lang_id, "name": lang_name})
                self._language_names[lang_id] = lang_name

        order_counter = 1
        for topic_file in sorted(self.complexities_dir.glob("[0-9][0-9]_*.json")):
            with topic_file.open("r", encoding="utf-8") as fh:
                topic_data = json.load(fh)
            topic_name = str(topic_data.get("topic", topic_file.stem))
            if topic_name not in self._topics:
                self._topics.append(topic_name)

            for item in topic_data.get("problems", []):
                prob_id = str(item["id"])
                solutions: dict[str, str] = {
                    str(k): str(v) for k, v in item.get("solutions", {}).items() if str(v).strip()
                }
                prob = {
                    "id": prob_id,
                    "order": order_counter,
                    "number": int(item.get("number", order_counter)),
                    "topic": topic_name,
                    "difficulty": str(item.get("difficulty", "Medium")),
                    "title": str(item["title"]),
                    "time_complexity": str(item.get("time_complexity", "O(n)")),
                    "space_complexity": str(item.get("space_complexity", "O(1)")),
                    "statement": str(item["statement"]),
                    "examples": list(item.get("examples", [])),
                    "constraints": list(item.get("constraints", [])),
                    "pseudocode": list(item.get("pseudocode", [])),
                    "intuition": str(item.get("intuition", "")),
                    "min_accuracy": float(item.get("min_accuracy", 90.0)),
                    "solutions": solutions,
                }
                self._problems.append(prob)
                self._lookup[prob_id] = prob
                order_counter += 1

    def list_languages(self) -> list[dict[str, str]]:
        return list(self._languages)

    def list_topics(self) -> list[str]:
        return list(self._topics)

    def list_problems(self, solved_map: dict[str, list[str]] | None = None) -> list[dict[str, Any]]:
        solved = solved_map or {}
        items: list[dict[str, Any]] = []
        for prob in self._problems:
            items.append(
                {
                    "id": prob["id"],
                    "order": prob["order"],
                    "number": prob["number"],
                    "topic": prob["topic"],
                    "difficulty": prob["difficulty"],
                    "title": prob["title"],
                    "time_complexity": prob["time_complexity"],
                    "space_complexity": prob["space_complexity"],
                    "min_accuracy": prob["min_accuracy"],
                    "available_languages": list(prob["solutions"].keys()),
                    "solved_languages": sorted(solved.get(prob["id"], [])),
                }
            )
        return items

    def get_problem(self, problem_id: str) -> dict[str, Any] | None:
        return self._lookup.get(problem_id)

    def generate(self, problem_id: str, language_id: str = "python") -> dict[str, Any]:
        prob = self.get_problem(problem_id)
        if not prob:
            raise KeyError(f"Unknown complexity problem: {problem_id}")

        solutions = prob["solutions"]
        chosen_lang = language_id if language_id in solutions else next(iter(solutions))
        code = solutions[chosen_lang]

        idx = next((i for i, p in enumerate(self._problems) if p["id"] == problem_id), 0)
        next_problem_id = self._problems[idx + 1]["id"] if idx + 1 < len(self._problems) else None

        return {
            "mode": "complexity",
            "text": code,
            "tokens": code.split(),
            "targeted_keys": [],
            "source": f"{prob['topic']} • #{prob['number']}",
            "next_lesson_id": next_problem_id,
            "problem": {
                "id": prob["id"],
                "order": prob["order"],
                "number": prob["number"],
                "topic": prob["topic"],
                "difficulty": prob["difficulty"],
                "title": prob["title"],
                "time_complexity": prob["time_complexity"],
                "space_complexity": prob["space_complexity"],
                "statement": prob["statement"],
                "examples": prob["examples"],
                "constraints": prob["constraints"],
                "pseudocode": prob["pseudocode"],
                "intuition": prob["intuition"],
                "min_accuracy": prob["min_accuracy"],
                "language_id": chosen_lang,
                "language_name": self._language_names.get(chosen_lang, chosen_lang),
                "available_languages": [
                    {"id": lid, "name": self._language_names.get(lid, lid)}
                    for lid in solutions.keys()
                ],
            },
        }
