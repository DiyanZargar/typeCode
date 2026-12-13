"""User repository managing profile data, goals, and aggregate records."""

from __future__ import annotations

import sqlite3
from typing import Any

from backend.core.base import BaseRepository


class UserRepository(BaseRepository[dict[str, Any]]):
    table_name = "users"

    def _map_row(self, row: sqlite3.Row) -> dict[str, Any]:
        return dict(row)

    def ensure_default_user(self, default_theme: str, daily_goal: int, weekly_goal: int, target_wpm: int, target_acc: float) -> dict[str, Any]:
        """Return the first user, creating a default local profile if empty."""
        users = self.list_all()
        if users:
            return users[0]
        return self.create(
            username="local_typist",
            display_name="Typist",
            theme=default_theme,
            daily_goal_minutes=daily_goal,
            weekly_goal_minutes=weekly_goal,
            target_wpm=target_wpm,
            target_accuracy=target_acc,
        )

    def list_all(self) -> list[dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute("SELECT * FROM users ORDER BY id ASC").fetchall()
            return [self._map_row(r) for r in rows]

    def get_by_id(self, user_id: int) -> dict[str, Any] | None:
        with self.db.connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return self._map_row(row) if row else None

    def get_by_username(self, username: str) -> dict[str, Any] | None:
        with self.db.connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
            return self._map_row(row) if row else None

    def create(
        self,
        username: str,
        display_name: str,
        theme: str,
        daily_goal_minutes: int = 15,
        weekly_goal_minutes: int = 60,
        target_wpm: int = 70,
        target_accuracy: float = 96.0,
    ) -> dict[str, Any]:
        with self.db.connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO users (
                    username, display_name, theme,
                    daily_goal_minutes, weekly_goal_minutes,
                    target_wpm, target_accuracy
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    username.strip().lower(),
                    display_name.strip(),
                    theme,
                    daily_goal_minutes,
                    weekly_goal_minutes,
                    target_wpm,
                    target_accuracy,
                ),
            )
            user_id = int(cursor.lastrowid)
        created = self.get_by_id(user_id)
        assert created is not None
        return created

    def update_profile(self, user_id: int, updates: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {
            "display_name",
            "theme",
            "daily_goal_minutes",
            "weekly_goal_minutes",
            "target_wpm",
            "target_accuracy",
        }
        filtered = {k: v for k, v in updates.items() if k in allowed and v is not None}
        if not filtered:
            return self.get_by_id(user_id)
        set_clause = ", ".join(f"{col} = ?" for col in filtered)
        values = list(filtered.values()) + [user_id]
        with self.db.connect() as conn:
            conn.execute(
                f"UPDATE users SET {set_clause}, updated_at = datetime('now') WHERE id = ?",
                values,
            )
        return self.get_by_id(user_id)

    def record_session_summary(
        self,
        user_id: int,
        wpm: float,
        accuracy: float,
        duration_seconds: float,
    ) -> None:
        with self.db.connect() as conn:
            conn.execute(
                """
                UPDATE users
                SET
                    best_wpm = MAX(best_wpm, ?),
                    best_accuracy = MAX(best_accuracy, ?),
                    total_practice_seconds = total_practice_seconds + ?,
                    total_sessions = total_sessions + 1,
                    updated_at = datetime('now')
                WHERE id = ?
                """,
                (round(wpm, 2), round(accuracy, 2), int(round(duration_seconds)), user_id),
            )

    def delete_user(self, user_id: int) -> bool:
        with self.db.connect() as conn:
            cursor = conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
            return cursor.rowcount > 0
