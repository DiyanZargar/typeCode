"""Tests for SQLite repositories, bounding caps, and data flushing."""

from __future__ import annotations

from pathlib import Path

from backend.core.database import DatabaseManager
from backend.engines.retention_manager import RetentionManager
from backend.repositories.session_repo import SessionRepository
from backend.repositories.telemetry_repo import TelemetryRepository
from backend.repositories.user_repo import UserRepository
from config.settings import load_settings


def test_retention_prunes_excess_sessions_and_telemetry(tmp_path: Path) -> None:
    settings = load_settings(db_path_override=tmp_path / "retention.db")
    db = DatabaseManager(settings.db_path, settings.database)
    user_repo = UserRepository(db)
    session_repo = SessionRepository(db)
    telemetry_repo = TelemetryRepository(db)

    user = user_repo.ensure_default_user("vira-forest", 15, 60, 70, 96.0)
    uid = int(user["id"])

    # Insert 25 sessions and 15 confusion pairs
    for i in range(25):
        session_repo.create(
            user_id=uid,
            mode="words",
            sub_mode="30w",
            lesson_id=None,
            duration_seconds=20.0,
            wpm=55.0 + i * 0.5,
            raw_wpm=58.0 + i * 0.5,
            accuracy=94.0,
            consistency=92.0,
            total_chars=150,
            correct_chars=141,
            error_chars=9,
            weak_keys_targeted=["c", "v"],
        )

    for idx in range(15):
        telemetry_repo.upsert_confusion_pair(uid, chr(97 + idx), chr(98 + idx), idx + 1)

    retention = RetentionManager(
        db=db,
        user_repo=user_repo,
        session_repo=session_repo,
        telemetry_repo=telemetry_repo,
        retention_cfg={
            **settings.retention,
            "max_sessions_per_user": 10,
            "max_confusion_pairs_per_user": 5,
        },
    )

    summary = retention.compact_user(uid, full_vacuum=True)
    assert summary["pruned_sessions"] == 15
    assert session_repo.count_for_user(uid) == 10
    assert len(telemetry_repo.get_confusion_pairs(uid, limit=50)) == 5

    # Reset weakness telemetry explicitly
    reset_summary = retention.compact_user(uid, reset_weakness_data=True, full_vacuum=True)
    assert reset_summary["reset_telemetry_rows"] >= 5
    assert telemetry_repo.get_confusion_pairs(uid) == []
