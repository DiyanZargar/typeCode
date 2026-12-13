"""Telemetry repository for per-key accuracy/latency, confusion pairs, and bigrams."""

from __future__ import annotations

import sqlite3
from typing import Any

from backend.core.base import BaseRepository


class TelemetryRepository(BaseRepository[dict[str, Any]]):
    table_name = "key_stats"

    def _map_row(self, row: sqlite3.Row) -> dict[str, Any]:
        return dict(row)

    def get_key_stats(self, user_id: int) -> list[dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM key_stats
                WHERE user_id = ?
                ORDER BY weakness_score DESC, attempts DESC
                """,
                (user_id,),
            ).fetchall()
            return [self._map_row(r) for r in rows]

    def get_key_stat_map(self, user_id: int) -> dict[str, dict[str, Any]]:
        return {row["key_char"]: row for row in self.get_key_stats(user_id)}

    def upsert_key_stat(
        self,
        user_id: int,
        key_char: str,
        attempts_delta: int,
        errors_delta: int,
        hesitations_delta: int,
        ema_accuracy: float,
        ema_latency_ms: float,
        weakness_score: float,
    ) -> None:
        with self.db.connect() as conn:
            conn.execute(
                """
                INSERT INTO key_stats (
                    user_id, key_char, attempts, errors, hesitation_count, sessions_seen,
                    baseline_accuracy, baseline_latency_ms,
                    ema_accuracy, ema_latency_ms, weakness_score, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, datetime('now'))
                ON CONFLICT(user_id, key_char) DO UPDATE SET
                    attempts = key_stats.attempts + excluded.attempts,
                    errors = key_stats.errors + excluded.errors,
                    hesitation_count = key_stats.hesitation_count + excluded.hesitation_count,
                    sessions_seen = key_stats.sessions_seen + 1,
                    ema_accuracy = excluded.ema_accuracy,
                    ema_latency_ms = excluded.ema_latency_ms,
                    weakness_score = excluded.weakness_score,
                    last_seen_at = datetime('now')
                """,
                (
                    user_id,
                    key_char,
                    attempts_delta,
                    errors_delta,
                    hesitations_delta,
                    round(ema_accuracy, 3),
                    round(ema_latency_ms, 2),
                    round(ema_accuracy, 3),
                    round(ema_latency_ms, 2),
                    round(weakness_score, 4),
                ),
            )

    def get_confusion_pairs(self, user_id: int, limit: int = 40) -> list[dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM confusion_pairs
                WHERE user_id = ?
                ORDER BY error_count DESC, last_seen_at DESC
                LIMIT ?
                """,
                (user_id, limit),
            ).fetchall()
            return [self._map_row(r) for r in rows]

    def upsert_confusion_pair(
        self,
        user_id: int,
        expected_char: str,
        typed_char: str,
        count_delta: int,
    ) -> None:
        with self.db.connect() as conn:
            conn.execute(
                """
                INSERT INTO confusion_pairs (
                    user_id, expected_char, typed_char, error_count, last_seen_at
                ) VALUES (?, ?, ?, ?, datetime('now'))
                ON CONFLICT(user_id, expected_char, typed_char) DO UPDATE SET
                    error_count = confusion_pairs.error_count + excluded.error_count,
                    last_seen_at = datetime('now')
                """,
                (user_id, expected_char, typed_char, count_delta),
            )

    def get_bigram_stats(self, user_id: int, limit: int = 50) -> list[dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM bigram_stats
                WHERE user_id = ?
                ORDER BY weakness_score DESC, errors DESC
                LIMIT ?
                """,
                (user_id, limit),
            ).fetchall()
            return [self._map_row(r) for r in rows]

    def get_bigram_stat_map(self, user_id: int) -> dict[str, dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM bigram_stats WHERE user_id = ?",
                (user_id,),
            ).fetchall()
            return {r["bigram"]: self._map_row(r) for r in rows}

    def upsert_bigram_stat(
        self,
        user_id: int,
        bigram: str,
        attempts_delta: int,
        errors_delta: int,
        ema_latency_ms: float,
        weakness_score: float,
    ) -> None:
        with self.db.connect() as conn:
            conn.execute(
                """
                INSERT INTO bigram_stats (
                    user_id, bigram, attempts, errors,
                    ema_latency_ms, weakness_score, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
                ON CONFLICT(user_id, bigram) DO UPDATE SET
                    attempts = bigram_stats.attempts + excluded.attempts,
                    errors = bigram_stats.errors + excluded.errors,
                    ema_latency_ms = excluded.ema_latency_ms,
                    weakness_score = excluded.weakness_score,
                    last_seen_at = datetime('now')
                """,
                (
                    user_id,
                    bigram,
                    attempts_delta,
                    errors_delta,
                    round(ema_latency_ms, 2),
                    round(weakness_score, 4),
                ),
            )

    def clear_all_for_user(self, user_id: int) -> int:
        """Reset all weakness telemetry for a user."""
        removed = 0
        with self.db.connect() as conn:
            for tbl in ("key_stats", "confusion_pairs", "bigram_stats", "word_stats"):
                cur = conn.execute(f"DELETE FROM {tbl} WHERE user_id = ?", (user_id,))
                removed += int(cur.rowcount)
        return removed

    def get_word_stats(self, user_id: int, limit: int = 40) -> list[dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM word_stats
                WHERE user_id = ?
                ORDER BY weakness_score DESC, pause_count DESC, error_count DESC
                LIMIT ?
                """,
                (user_id, limit),
            ).fetchall()
            return [self._map_row(r) for r in rows]

    def get_word_stat_map(self, user_id: int) -> dict[str, dict[str, Any]]:
        with self.db.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM word_stats WHERE user_id = ?",
                (user_id,),
            ).fetchall()
            return {r["word"]: self._map_row(r) for r in rows}

    def upsert_word_stat(
        self,
        user_id: int,
        word: str,
        attempts_delta: int,
        pause_delta: int,
        error_delta: int,
        ema_latency_ms: float,
        weakness_score: float,
    ) -> None:
        with self.db.connect() as conn:
            conn.execute(
                """
                INSERT INTO word_stats (
                    user_id, word, attempts, pause_count, error_count,
                    baseline_latency_ms, ema_latency_ms, weakness_score, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
                ON CONFLICT(user_id, word) DO UPDATE SET
                    attempts = word_stats.attempts + excluded.attempts,
                    pause_count = word_stats.pause_count + excluded.pause_count,
                    error_count = word_stats.error_count + excluded.error_count,
                    ema_latency_ms = excluded.ema_latency_ms,
                    weakness_score = excluded.weakness_score,
                    last_seen_at = datetime('now')
                """,
                (
                    user_id,
                    word,
                    attempts_delta,
                    pause_delta,
                    error_delta,
                    round(ema_latency_ms, 2),
                    round(ema_latency_ms, 2),
                    round(weakness_score, 4),
                ),
            )

    def prune_capped_tables(
        self,
        user_id: int,
        max_confusion_pairs: int,
        max_bigrams: int,
        max_key_stats: int,
        age_days: int,
    ) -> dict[str, int]:
        """Keep telemetry compact by pruning low-signal/excess rows per user."""
        deleted = {"confusion_pairs": 0, "bigram_stats": 0, "key_stats": 0}
        with self.db.connect() as conn:
            # 1. Remove stale one-off confusion pairs older than age_days
            cur = conn.execute(
                """
                DELETE FROM confusion_pairs
                WHERE user_id = ?
                  AND error_count <= 1
                  AND datetime(last_seen_at) < datetime('now', ?)
                """,
                (user_id, f"-{int(age_days)} days"),
            )
            deleted["confusion_pairs"] += int(cur.rowcount)

            # 2. Enforce hard cap on confusion_pairs
            cur = conn.execute(
                """
                DELETE FROM confusion_pairs
                WHERE user_id = ?
                  AND rowid NOT IN (
                    SELECT rowid FROM confusion_pairs
                    WHERE user_id = ?
                    ORDER BY error_count DESC, last_seen_at DESC
                    LIMIT ?
                  )
                """,
                (user_id, user_id, max_confusion_pairs),
            )
            deleted["confusion_pairs"] += int(cur.rowcount)

            # 3. Enforce hard cap on bigram_stats (keep weakest and most practiced)
            cur = conn.execute(
                """
                DELETE FROM bigram_stats
                WHERE user_id = ?
                  AND rowid NOT IN (
                    SELECT rowid FROM bigram_stats
                    WHERE user_id = ?
                    ORDER BY weakness_score DESC, attempts DESC
                    LIMIT ?
                  )
                """,
                (user_id, user_id, max_bigrams),
            )
            deleted["bigram_stats"] += int(cur.rowcount)

            # 4. Enforce hard cap on key_stats
            cur = conn.execute(
                """
                DELETE FROM key_stats
                WHERE user_id = ?
                  AND rowid NOT IN (
                    SELECT rowid FROM key_stats
                    WHERE user_id = ?
                    ORDER BY weakness_score DESC, attempts DESC
                    LIMIT ?
                  )
                """,
                (user_id, user_id, max_key_stats),
            )
            deleted["key_stats"] += int(cur.rowcount)

            # 5. Enforce hard cap on word_stats (100 compact rows per user)
            cur = conn.execute(
                """
                DELETE FROM word_stats
                WHERE user_id = ?
                  AND rowid NOT IN (
                    SELECT rowid FROM word_stats
                    WHERE user_id = ?
                    ORDER BY weakness_score DESC, pause_count DESC
                    LIMIT 100
                  )
                """,
                (user_id, user_id),
            )
            deleted["word_stats"] = int(cur.rowcount)
        return deleted
