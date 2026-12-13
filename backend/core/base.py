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
