"""SQLite connection manager, schema initialization, and storage telemetry."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator


SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    theme TEXT NOT NULL DEFAULT 'vira-forest',
    daily_goal_minutes INTEGER NOT NULL DEFAULT 15,
    weekly_goal_minutes INTEGER NOT NULL DEFAULT 60,
    target_wpm INTEGER NOT NULL DEFAULT 70,
    target_accuracy REAL NOT NULL DEFAULT 96.0,
    best_wpm REAL NOT NULL DEFAULT 0.0,
    best_accuracy REAL NOT NULL DEFAULT 0.0,
    total_practice_seconds INTEGER NOT NULL DEFAULT 0,
    total_sessions INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    mode TEXT NOT NULL,
    sub_mode TEXT NOT NULL DEFAULT 'standard',
    lesson_id TEXT,
    duration_seconds REAL NOT NULL,
    wpm REAL NOT NULL,
    raw_wpm REAL NOT NULL,
    accuracy REAL NOT NULL,
    consistency REAL NOT NULL DEFAULT 100.0,
    total_chars INTEGER NOT NULL,
    correct_chars INTEGER NOT NULL,
    error_chars INTEGER NOT NULL,
    weak_keys_targeted TEXT NOT NULL DEFAULT '[]',
    pattern_snapshot TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_created
ON sessions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS key_stats (
    user_id INTEGER NOT NULL,
    key_char TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    errors INTEGER NOT NULL DEFAULT 0,
    hesitation_count INTEGER NOT NULL DEFAULT 0,
    sessions_seen INTEGER NOT NULL DEFAULT 0,
    baseline_accuracy REAL NOT NULL DEFAULT 100.0,
    baseline_latency_ms REAL NOT NULL DEFAULT 180.0,
    ema_accuracy REAL NOT NULL DEFAULT 100.0,
    ema_latency_ms REAL NOT NULL DEFAULT 180.0,
    weakness_score REAL NOT NULL DEFAULT 0.0,
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, key_char),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS confusion_pairs (
    user_id INTEGER NOT NULL,
    expected_char TEXT NOT NULL,
    typed_char TEXT NOT NULL,
    error_count INTEGER NOT NULL DEFAULT 1,
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, expected_char, typed_char),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bigram_stats (
    user_id INTEGER NOT NULL,
    bigram TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    errors INTEGER NOT NULL DEFAULT 0,
    ema_latency_ms REAL NOT NULL DEFAULT 180.0,
    weakness_score REAL NOT NULL DEFAULT 0.0,
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, bigram),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS word_stats (
    user_id INTEGER NOT NULL,
    word TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    pause_count INTEGER NOT NULL DEFAULT 0,
    error_count INTEGER NOT NULL DEFAULT 0,
    baseline_latency_ms REAL NOT NULL DEFAULT 180.0,
    ema_latency_ms REAL NOT NULL DEFAULT 180.0,
    weakness_score REAL NOT NULL DEFAULT 0.0,
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, word),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS lesson_progress (
    user_id INTEGER NOT NULL,
    lesson_id TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    best_wpm REAL NOT NULL DEFAULT 0.0,
    best_accuracy REAL NOT NULL DEFAULT 0.0,
    stars INTEGER NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    last_practiced_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, lesson_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS course_progress (
    user_id INTEGER NOT NULL,
    language_id TEXT NOT NULL,
    lesson_id TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    best_wpm REAL NOT NULL DEFAULT 0.0,
    best_accuracy REAL NOT NULL DEFAULT 0.0,
    completed INTEGER NOT NULL DEFAULT 0,
    last_practiced_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, language_id, lesson_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS complexity_progress (
    user_id INTEGER NOT NULL,
    language_id TEXT NOT NULL,
    problem_id TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    best_wpm REAL NOT NULL DEFAULT 0.0,
    best_accuracy REAL NOT NULL DEFAULT 0.0,
    completed INTEGER NOT NULL DEFAULT 0,
    last_practiced_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, language_id, problem_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
"""


class DatabaseManager:
    """Lightweight SQLite manager with WAL mode and incremental auto-vacuum."""

    def __init__(self, db_path: Path, db_config: dict[str, Any] | None = None) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.db_config = db_config or {}
        self.busy_timeout_ms = int(self.db_config.get("busy_timeout_ms", 5000))
        self.journal_mode = str(self.db_config.get("journal_mode", "WAL"))
        self.auto_vacuum = str(self.db_config.get("auto_vacuum", "INCREMENTAL"))
        self._initialize()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        """Yield a transactional SQLite connection with row_factory enabled."""
        conn = sqlite3.connect(
            str(self.db_path),
            timeout=self.busy_timeout_ms / 1000.0,
            isolation_level="DEFERRED",
        )
        conn.row_factory = sqlite3.Row
        conn.execute(f"PRAGMA busy_timeout = {self.busy_timeout_ms}")
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _initialize(self) -> None:
        with self.connect() as conn:
            # auto_vacuum must be set before tables exist or via VACUUM on new db
            current_av = conn.execute("PRAGMA auto_vacuum").fetchone()[0]
            if current_av == 0 and self.auto_vacuum.upper() == "INCREMENTAL":
                conn.execute("PRAGMA auto_vacuum = INCREMENTAL")
            conn.execute(f"PRAGMA journal_mode = {self.journal_mode}")
            conn.executescript(SCHEMA_SQL)
            # Safe migration for existing databases missing newer telemetry columns
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(key_stats)").fetchall()}
            if "hesitation_count" not in cols:
                conn.execute("ALTER TABLE key_stats ADD COLUMN hesitation_count INTEGER NOT NULL DEFAULT 0")
            if "sessions_seen" not in cols:
                conn.execute("ALTER TABLE key_stats ADD COLUMN sessions_seen INTEGER NOT NULL DEFAULT 0")
            if "baseline_accuracy" not in cols:
                conn.execute("ALTER TABLE key_stats ADD COLUMN baseline_accuracy REAL NOT NULL DEFAULT 100.0")
            if "baseline_latency_ms" not in cols:
                conn.execute("ALTER TABLE key_stats ADD COLUMN baseline_latency_ms REAL NOT NULL DEFAULT 180.0")
            sess_cols = {r["name"] for r in conn.execute("PRAGMA table_info(sessions)").fetchall()}
            if "pattern_snapshot" not in sess_cols:
                conn.execute("ALTER TABLE sessions ADD COLUMN pattern_snapshot TEXT NOT NULL DEFAULT '{}'")

    def vacuum_incremental(self, pages: int = 200) -> None:
        """Reclaim freed SQLite pages without blocking."""
        with self.connect() as conn:
            conn.execute(f"PRAGMA incremental_vacuum({int(pages)})")

    def vacuum_full(self) -> None:
        """Run full VACUUM to shrink the SQLite file on disk."""
        conn = sqlite3.connect(str(self.db_path))
        try:
            conn.execute("VACUUM")
        finally:
            conn.close()

    def get_storage_metrics(self) -> dict[str, Any]:
        """Return compact database size and per-table row counts."""
        size_bytes = self.db_path.stat().st_size if self.db_path.exists() else 0
        wal_path = Path(f"{self.db_path}-wal")
        wal_bytes = wal_path.stat().st_size if wal_path.exists() else 0
        tables = [
            "users",
            "sessions",
            "key_stats",
            "confusion_pairs",
            "bigram_stats",
            "word_stats",
            "lesson_progress",
            "course_progress",
            "complexity_progress",
        ]
        counts: dict[str, int] = {}
        with self.connect() as conn:
            for tbl in tables:
                row = conn.execute(f"SELECT COUNT(*) AS c FROM {tbl}").fetchone()
                counts[tbl] = int(row["c"]) if row else 0
        return {
            "db_path": str(self.db_path),
            "size_bytes": size_bytes,
            "wal_bytes": wal_bytes,
            "total_bytes": size_bytes + wal_bytes,
            "size_kb": round((size_bytes + wal_bytes) / 1024.0, 2),
            "row_counts": counts,
        }
