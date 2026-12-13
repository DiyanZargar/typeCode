"""Course progress repository for multi-language coding lessons."""

from __future__ import annotations

import sqlite3
from typing import Any

from backend.core.base import BaseRepository


class CourseRepository(BaseRepository[dict[str, Any]]):
    table_name = "course_progress"

    def _map_row(self, row: sqlite3.Row) -> dict[str, Any]:
        return dict(row)

    def get_progress_map(self, user_id: int, language_id: str) -> dict[str, dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM course_progress WHERE user_id = ? AND language_id = ?",
                (user_id, language_id),
            ).fetchall()
            return {r["lesson_id"]: self._map_row(r) for r in rows}

    def get_completed_counts_by_language(self, user_id: int) -> dict[str, int]:
        with self.db.connect() as conn:
            rows = conn.execute(
                """
                SELECT language_id, SUM(completed) AS completed_count
                FROM course_progress
                WHERE user_id = ?
                GROUP BY language_id
                """,
                (user_id,),
            ).fetchall()
            return {r["language_id"]: int(r["completed_count"] or 0) for r in rows}

    def record_attempt(
        self,
        user_id: int,
        language_id: str,
        lesson_id: str,
        wpm: float,
        accuracy: float,
        min_accuracy: float = 90.0,
    ) -> dict[str, Any]:
        passed = accuracy >= min_accuracy
        with self.db.connect() as conn:
            conn.execute(
                """
                INSERT INTO course_progress (
                    user_id, language_id, lesson_id, attempts,
                    best_wpm, best_accuracy, completed, last_practiced_at
                ) VALUES (?, ?, ?, 1, ?, ?, ?, datetime('now'))
                ON CONFLICT(user_id, language_id, lesson_id) DO UPDATE SET
                    attempts = course_progress.attempts + 1,
                    best_wpm = MAX(course_progress.best_wpm, excluded.best_wpm),
                    best_accuracy = MAX(course_progress.best_accuracy, excluded.best_accuracy),
                    completed = MAX(course_progress.completed, excluded.completed),
                    last_practiced_at = datetime('now')
                """,
                (
                    user_id,
                    language_id,
                    lesson_id,
                    round(wpm, 2),
                    round(accuracy, 2),
                    1 if passed else 0,
                ),
            )
            row = conn.execute(
                """
                SELECT * FROM course_progress
                WHERE user_id = ? AND language_id = ? AND lesson_id = ?
                """,
                (user_id, language_id, lesson_id),
            ).fetchone()
            assert row is not None
            return self._map_row(row)
