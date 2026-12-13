"""Abstract base classes and shared domain contracts for KeyForge."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Sequence
from typing import Any, Generic, TypeVar

T = TypeVar("T")


class BaseRepository(ABC, Generic[T]):
    """Abstract base repository enforcing consistent SQLite access patterns."""

    table_name: str = ""

    def __init__(self, db_manager: Any) -> None:
        self.db = db_manager

    def count_for_user(self, user_id: int) -> int:
        """Return total rows belonging to a user in this repository's table."""
        with self.db.connect() as conn:
            row = conn.execute(
                f"SELECT COUNT(*) AS cnt FROM {self.table_name} WHERE user_id = ?",
                (user_id,),
            ).fetchone()
            return int(row["cnt"]) if row else 0

    def delete_for_user(self, user_id: int) -> int:
        """Delete all rows belonging to a user in this repository's table."""
        with self.db.connect() as conn:
            cursor = conn.execute(
                f"DELETE FROM {self.table_name} WHERE user_id = ?",
                (user_id,),
            )
            return int(cursor.rowcount)

    @abstractmethod
    def _map_row(self, row: Any) -> T:
        """Convert an sqlite3.Row into a strongly typed domain dict or model."""


class BaseScopedProgressRepository(BaseRepository[dict[str, Any]]):
    """Shared progress tracker keyed by (user_id, scope_col, item_col)."""

    scope_col: str = "language_id"
    item_col: str = "lesson_id"

    def _map_row(self, row: Any) -> dict[str, Any]:
        return dict(row)

    def get_progress_map(self, user_id: int, scope_value: str) -> dict[str, dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                f"SELECT * FROM {self.table_name} WHERE user_id = ? AND {self.scope_col} = ?",
                (user_id, scope_value),
            ).fetchall()
            return {r[self.item_col]: self._map_row(r) for r in rows}

    def get_completed_counts_by_scope(self, user_id: int) -> dict[str, int]:
        with self.db.connect() as conn:
            rows = conn.execute(
                f"""
                SELECT {self.scope_col} AS scope_key, SUM(completed) AS completed_count
                FROM {self.table_name}
                WHERE user_id = ?
                GROUP BY {self.scope_col}
                """,
                (user_id,),
            ).fetchall()
            return {r["scope_key"]: int(r["completed_count"] or 0) for r in rows}

    def get_completed_by_item(self, user_id: int) -> dict[str, list[str]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                f"""
                SELECT {self.item_col} AS item_key, {self.scope_col} AS scope_key
                FROM {self.table_name}
                WHERE user_id = ? AND completed = 1
                """,
                (user_id,),
            ).fetchall()
            result: dict[str, list[str]] = {}
            for r in rows:
                result.setdefault(r["item_key"], []).append(r["scope_key"])
            return result

    def record_attempt(
        self,
        user_id: int,
        scope_value: str,
        item_value: str,
        wpm: float,
        accuracy: float,
        min_accuracy: float = 80.0,
    ) -> dict[str, Any]:
        passed = accuracy >= min_accuracy
        with self.db.connect() as conn:
            conn.execute(
                f"""
                INSERT INTO {self.table_name} (
                    user_id, {self.scope_col}, {self.item_col}, attempts,
                    best_wpm, best_accuracy, completed, last_practiced_at
                ) VALUES (?, ?, ?, 1, ?, ?, ?, datetime('now'))
                ON CONFLICT(user_id, {self.scope_col}, {self.item_col}) DO UPDATE SET
                    attempts = {self.table_name}.attempts + 1,
                    best_wpm = MAX({self.table_name}.best_wpm, excluded.best_wpm),
                    best_accuracy = MAX({self.table_name}.best_accuracy, excluded.best_accuracy),
                    completed = MAX({self.table_name}.completed, excluded.completed),
                    last_practiced_at = datetime('now')
                """,
                (
                    user_id,
                    scope_value,
                    item_value,
                    round(wpm, 2),
                    round(accuracy, 2),
                    1 if passed else 0,
                ),
            )
            row = conn.execute(
                f"""
                SELECT * FROM {self.table_name}
                WHERE user_id = ? AND {self.scope_col} = ? AND {self.item_col} = ?
                """,
                (user_id, scope_value, item_value),
            ).fetchone()
            assert row is not None
            return self._map_row(row)


class BaseAnalyzer(ABC):
    """Abstract base class for statistical typing analyzers."""

    @abstractmethod
    def analyze(self, *args: Any, **kwargs: Any) -> Any:
        """Run deterministic analysis over typing telemetry."""


class BaseGenerator(ABC):
    """Abstract base class for deterministic word, drill, and lesson generators."""

    def __init__(self, words_data: dict[str, Any], practice_cfg: dict[str, Any]) -> None:
        self.words_data = words_data
        self.practice_cfg = practice_cfg
        self._dictionary: list[str] = list(words_data.get("words", []))

    @abstractmethod
    def generate(self, *args: Any, **kwargs: Any) -> dict[str, Any]:
        """Produce a typing prompt payload with metadata."""

    @staticmethod
    def join_tokens(tokens: Sequence[str]) -> str:
        """Join generated word tokens cleanly with single spaces."""
        return " ".join(tok for tok in tokens if tok)

    @staticmethod
    def score_token_for_targets(
        token: str,
        target_weights: dict[str, float],
        confusion_bigrams: Sequence[str] = (),
    ) -> float:
        """Score a candidate token by how richly it exercises target weak keys/bigrams."""
        if not token:
            return 0.0
        lower = token.lower()
        score = 0.0
        for ch in lower:
            score += target_weights.get(ch, 0.0)
        for ch in token:
            if ch != ch.lower():
                score += target_weights.get(ch, 0.0)
        for bg in confusion_bigrams:
            if bg in lower:
                score += 2.5
        # Normalize slightly so very long words don't monopolize every drill
        return score / (len(token) ** 0.35)
