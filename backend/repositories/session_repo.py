"""Session repository storing compact session summaries and period aggregations."""

from __future__ import annotations

import json
import sqlite3
from typing import Any

from backend.core.base import BaseRepository


class SessionRepository(BaseRepository[dict[str, Any]]):
    table_name = "sessions"

    def _map_row(self, row: sqlite3.Row) -> dict[str, Any]:
        item = dict(row)
        try:
            item["weak_keys_targeted"] = json.loads(item.get("weak_keys_targeted") or "[]")
        except json.JSONDecodeError:
            item["weak_keys_targeted"] = []
        return item

    def create(
        self,
        user_id: int,
        mode: str,
        sub_mode: str,
        lesson_id: str | None,
        duration_seconds: float,
        wpm: float,
        raw_wpm: float,
        accuracy: float,
        consistency: float,
        total_chars: int,
        correct_chars: int,
        error_chars: int,
        weak_keys_targeted: list[str],
    ) -> dict[str, Any]:
        with self.db.connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO sessions (
                    user_id, mode, sub_mode, lesson_id, duration_seconds,
                    wpm, raw_wpm, accuracy, consistency,
                    total_chars, correct_chars, error_chars, weak_keys_targeted
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    mode,
                    sub_mode,
                    lesson_id,
                    round(duration_seconds, 2),
                    round(wpm, 2),
                    round(raw_wpm, 2),
                    round(accuracy, 2),
                    round(consistency, 2),
                    total_chars,
                    correct_chars,
                    error_chars,
                    json.dumps(weak_keys_targeted),
                ),
            )
            session_id = int(cursor.lastrowid)
            row = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
            assert row is not None
            return self._map_row(row)

    def list_recent(self, user_id: int, limit: int = 30) -> list[dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM sessions
                WHERE user_id = ?
                ORDER BY id DESC
                LIMIT ?
                """,
                (user_id, limit),
            ).fetchall()
            return [self._map_row(r) for r in rows]

    def get_dashboard_aggregates(self, user_id: int) -> dict[str, Any]:
        """Compute EdClub-style time spent, speed, and accuracy aggregates cleanly in SQL."""
        with self.db.connect() as conn:
            totals = conn.execute(
                """
                SELECT
                    COUNT(*) AS session_count,
                    COALESCE(AVG(wpm), 0.0) AS avg_wpm,
                    COALESCE(MAX(wpm), 0.0) AS best_wpm,
                    COALESCE(AVG(accuracy), 0.0) AS avg_accuracy,
                    COALESCE(SUM(duration_seconds), 0.0) AS total_seconds
                FROM sessions
                WHERE user_id = ?
                """,
                (user_id,),
            ).fetchone()

            today = conn.execute(
                """
                SELECT
                    COALESCE(SUM(duration_seconds), 0.0) AS seconds,
                    COALESCE(AVG(wpm), 0.0) AS avg_wpm,
                    COALESCE(AVG(accuracy), 0.0) AS avg_accuracy
                FROM sessions
                WHERE user_id = ? AND date(created_at) = date('now')
                """,
                (user_id,),
            ).fetchone()

            this_week = conn.execute(
                """
                SELECT
                    COALESCE(SUM(duration_seconds), 0.0) AS seconds,
                    COALESCE(AVG(wpm), 0.0) AS avg_wpm,
                    COALESCE(AVG(accuracy), 0.0) AS avg_accuracy
                FROM sessions
                WHERE user_id = ? AND datetime(created_at) >= datetime('now', '-7 days')
                """,
                (user_id,),
            ).fetchone()

            last_week = conn.execute(
                """
                SELECT
                    COALESCE(SUM(duration_seconds), 0.0) AS seconds,
                    COALESCE(AVG(wpm), 0.0) AS avg_wpm,
                    COALESCE(AVG(accuracy), 0.0) AS avg_accuracy
                FROM sessions
                WHERE user_id = ?
                  AND datetime(created_at) >= datetime('now', '-14 days')
                  AND datetime(created_at) < datetime('now', '-7 days')
                """,
                (user_id,),
            ).fetchone()

            last_month = conn.execute(
                """
                SELECT
                    COALESCE(SUM(duration_seconds), 0.0) AS seconds,
                    COALESCE(AVG(wpm), 0.0) AS avg_wpm,
                    COALESCE(AVG(accuracy), 0.0) AS avg_accuracy
                FROM sessions
                WHERE user_id = ? AND datetime(created_at) >= datetime('now', '-30 days')
                """,
                (user_id,),
            ).fetchone()

        return {
            "session_count": int(totals["session_count"]),
            "avg_wpm": round(float(totals["avg_wpm"]), 1),
            "best_wpm": round(float(totals["best_wpm"]), 1),
            "avg_accuracy": round(float(totals["avg_accuracy"]), 1),
            "total_seconds": int(round(float(totals["total_seconds"]))),
            "today": {
                "seconds": int(round(float(today["seconds"]))),
                "avg_wpm": round(float(today["avg_wpm"]), 1),
                "avg_accuracy": round(float(today["avg_accuracy"]), 1),
            },
            "this_week": {
                "seconds": int(round(float(this_week["seconds"]))),
                "avg_wpm": round(float(this_week["avg_wpm"]), 1),
                "avg_accuracy": round(float(this_week["avg_accuracy"]), 1),
            },
            "last_week": {
                "seconds": int(round(float(last_week["seconds"]))),
                "avg_wpm": round(float(last_week["avg_wpm"]), 1),
                "avg_accuracy": round(float(last_week["avg_accuracy"]), 1),
            },
            "last_month": {
                "seconds": int(round(float(last_month["seconds"]))),
                "avg_wpm": round(float(last_month["avg_wpm"]), 1),
                "avg_accuracy": round(float(last_month["avg_accuracy"]), 1),
            },
        }

    def prune_excess_for_user(self, user_id: int, keep_recent: int) -> int:
        """Delete oldest sessions beyond keep_recent to bound DB size."""
        with self.db.connect() as conn:
            cursor = conn.execute(
                """
                DELETE FROM sessions
                WHERE user_id = ?
                  AND id NOT IN (
                    SELECT id FROM sessions
                    WHERE user_id = ?
                    ORDER BY id DESC
                    LIMIT ?
                  )
                """,
                (user_id, user_id, max(0, keep_recent)),
            )
            return int(cursor.rowcount)
