"""Tests for automatic Playground adaptation and 600-lesson 10-finger curriculum."""

from __future__ import annotations

import json

from backend.engines.generators import LessonGenerator, WordPracticeGenerator
from config.settings import load_settings


def test_word_generator_auto_adapts_for_normal_words_mode() -> None:
    settings = load_settings()
    with (settings.data_dir / "words_en.json").open("r", encoding="utf-8") as fh:
        words_data = json.load(fh)
    with (settings.data_dir / "quotes.json").open("r", encoding="utf-8") as fh:
        quotes_data = json.load(fh)

    gen = WordPracticeGenerator(
        words_data=words_data,
        quotes_data=quotes_data,
        practice_cfg=settings.practice,
        adaptive_cfg=settings.adaptive,
    )

    weakness_profile = {
        "weak_keys": [
            {"key_char": "c", "weakness_score": 0.85},
            {"key_char": "w", "weakness_score": 0.65},
        ],
        "confusion_pairs": [
            {"expected_char": "c", "typed_char": "v", "error_count": 7},
        ],
        "weak_bigrams": [{"bigram": "ew", "weakness_score": 0.6}],
    }

    # Normal 'words' mode automatically blends targeted words + pseudo-words when patterns exist
    drill = gen.generate(
        mode="words",
        word_count=40,
        weakness_profile=weakness_profile,
        seed=42,
    )
    assert drill["source"] == "Adaptive English"
    assert len(drill["tokens"]) == 40
    joined = drill["text"].lower()
    assert sum(joined.count(ch) for ch in ("c", "v", "w")) >= 30
    alpha_covered = {ch for ch in joined if ch.isalpha()}
    assert len(alpha_covered) == 26, f"Expected all 26 letters covered, got {sorted(alpha_covered)}"


def test_lesson_generator_builds_600_lessons_across_10_stages() -> None:
    settings = load_settings()
    with (settings.data_dir / "words_en.json").open("r", encoding="utf-8") as fh:
        words_data = json.load(fh)
    with (settings.data_dir / "quotes.json").open("r", encoding="utf-8") as fh:
        quotes_data = json.load(fh)
    with (settings.data_dir / "curriculum_blueprint.json").open("r", encoding="utf-8") as fh:
        blueprint_data = json.load(fh)

    wgen = WordPracticeGenerator(words_data, quotes_data, settings.practice, settings.adaptive)
    lgen = LessonGenerator(blueprint_data, words_data, settings.practice, wgen)

    stages = lgen.list_stages_with_progress({})
    lessons = lgen.list_lessons({})
    assert len(stages) == 10
    assert len(lessons) == 600
    assert stages[0]["finger_count"] == 2
    assert lessons[0]["target_keys"][:2] == ["f", "j"]

    # Check Phase 8 (Tab + Enter) and Phase 9 (pipeline '|') generate cleanly
    phase8_lessons = [l for l in lessons if l["stage_id"] == "phase-08"]
    phase9_lessons = [l for l in lessons if l["stage_id"] == "phase-09"]
    assert any("\t" in lgen.generate(l["id"])["text"] for l in phase8_lessons)
    assert any("|" in lgen.generate(l["id"])["text"] for l in phase9_lessons)
