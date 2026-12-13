"""Lesson progress repository tracking completion, best WPM, and stars."""

from __future__ import annotations

import sqlite3
from typing import Any

from backend.core.base import BaseRepository


class LessonRepository(BaseRepository[dict[str, Any]]):
    table_name = "lesson_progress"

    def _map_row(self, row: sqlite3.Row) -> dict[str, Any]:
        return dict(row)

    def get_progress_map(self, user_id: int) -> dict[str, dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM lesson_progress WHERE user_id = ?",
                (user_id,),
            ).fetchall()
            return {r["lesson_id"]: self._map_row(r) for r in rows}

    def record_lesson_attempt(
        self,
        user_id: int,
        lesson_id: str,
        wpm: float,
        accuracy: float,
        min_accuracy: float,
        target_wpm: float,
    ) -> dict[str, Any]:
        passed = accuracy >= min_accuracy
        stars = 0
        if passed:
            stars = 1
            if wpm >= target_wpm * 0.85 and accuracy >= min_accuracy:
                stars = 2
            if wpm >= target_wpm and accuracy >= min(99.0, min_accuracy + 2.0):
                stars = 3

        with self.db.connect() as conn:
            conn.execute(
                """
                INSERT INTO lesson_progress (
                    user_id, lesson_id, attempts, best_wpm, best_accuracy,
                    stars, completed, last_practiced_at
                ) VALUES (?, ?, 1, ?, ?, ?, ?, datetime('now'))
                ON CONFLICT(user_id, lesson_id) DO UPDATE SET
                    attempts = lesson_progress.attempts + 1,
                    best_wpm = MAX(lesson_progress.best_wpm, excluded.best_wpm),
                    best_accuracy = MAX(lesson_progress.best_accuracy, excluded.best_accuracy),
                    stars = MAX(lesson_progress.stars, excluded.stars),
                    completed = MAX(lesson_progress.completed, excluded.completed),
                    last_practiced_at = datetime('now')
                """,
                (
                    user_id,
                    lesson_id,
                    round(wpm, 2),
                    round(accuracy, 2),
                    stars,
                    1 if passed else 0,
                ),
            )
            row = conn.execute(
                "SELECT * FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
                (user_id, lesson_id),
            ).fetchone()
            assert row is not None
            return self._map_row(row)
