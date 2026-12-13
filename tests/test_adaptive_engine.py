"""Tests for pattern-only filtering and hesitation-pause detection."""

from __future__ import annotations

from pathlib import Path

from backend.core.database import DatabaseManager
from backend.engines.adaptive_engine import AdaptiveEngine
from backend.models.schemas import BigramStatInput, ConfusionPairInput, KeyStatInput, SessionSubmit, WordStatInput
from backend.repositories.telemetry_repo import TelemetryRepository
from backend.repositories.user_repo import UserRepository
from config.settings import load_settings


def test_one_off_typo_ignored_while_patterns_and_pauses_are_learned(tmp_path: Path) -> None:
    settings = load_settings(db_path_override=tmp_path / "adaptive.db")
    db = DatabaseManager(settings.db_path, settings.database)
    user_repo = UserRepository(db)
    telemetry_repo = TelemetryRepository(db)
    engine = AdaptiveEngine(telemetry_repo, settings.adaptive)

    user = user_repo.ensure_default_user("vira-forest", 15, 60, 70, 96.0)
    uid = int(user["id"])

    submission = SessionSubmit(
        user_id=uid,
        mode="words",
        sub_mode="30w",
        duration_seconds=30.0,
        wpm=52.0,
        raw_wpm=55.0,
        accuracy=93.0,
        consistency=90.0,
        median_latency_ms=155.0,
        total_chars=160,
        correct_chars=149,
        error_chars=11,
        key_stats=[
            # Isolated 1x typo on 'o' out of 25 attempts -> MUST NOT be flagged as weakness
            KeyStatInput(key_char="o", attempts=25, errors=1, hesitations=0, avg_latency_ms=150.0),
            # Recurring c->v error pattern
            KeyStatInput(key_char="c", attempts=16, errors=5, hesitations=1, avg_latency_ms=260.0),
            # Unusual recurring hesitation pause on 'w' even with 0 typos!
            KeyStatInput(key_char="w", attempts=12, errors=0, hesitations=4, avg_latency_ms=420.0),
        ],
        confusion_pairs=[
            ConfusionPairInput(expected_char="o", typed_char="r", count=1),
            ConfusionPairInput(expected_char="c", typed_char="v", count=5),
        ],
        bigram_stats=[
            BigramStatInput(bigram="cv", attempts=8, errors=4, avg_latency_ms=340.0),
        ],
        word_stats=[
            WordStatInput(word="covet", attempts=2, pauses=3, errors=1, avg_latency_ms=410.0),
            WordStatInput(word="quick", attempts=1, pauses=1, errors=0, avg_latency_ms=330.0),
        ],
    )

    analysis = engine.ingest_session(submission)
    weak_chars = [row["key_char"] for row in analysis["weak_keys"]]

    # 'c' (recurring errors) and 'w' (recurring hesitation pauses) ARE flagged
    assert "c" in weak_chars
    assert "w" in weak_chars
    # 'o' (isolated 1x typo) is NOT flagged as a weakness or confusion pattern
    assert "o" not in weak_chars
    assert all(cp["expected_char"] != "o" for cp in analysis["confusion_pairs"])
    assert analysis["confusion_pairs"][0]["expected_char"] == "c"
    # Recurring word pause on 'covet' is detected; one-off pause on 'quick' is filtered out
    hesitated = [w["word"] for w in analysis["hesitated_words"]]
    assert "covet" in hesitated
    assert "quick" not in hesitated
