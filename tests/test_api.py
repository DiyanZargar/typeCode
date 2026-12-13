"""End-to-end API integration tests for TypeCode."""

from __future__ import annotations


def test_themes_loaded_from_separate_files(client) -> None:
    resp = client.get("/api/themes")
    assert resp.status_code == 200
    data = resp.json()
    assert data["default_theme"] == "vira-forest"
    theme_ids = [t["id"] for t in data["themes"]]
    assert "vira-forest" in theme_ids
    assert len(theme_ids) >= 12


def test_full_learning_loop_end_to_end(client) -> None:
    home = client.get("/")
    assert home.status_code == 200
    assert "TypeCode" in home.text

    created = client.post(
        "/api/users",
        json={"username": "diyan", "display_name": "Diyan", "theme": "vira-forest"},
    )
    assert created.status_code == 201
    uid = created.json()["user"]["id"]

    # 10 stages, 600 lessons
    stages = client.get(f"/api/lessons/{uid}/stages")
    assert stages.status_code == 200
    assert stages.json()["total"] == 600

    # Lesson 1 is unlocked; Lesson 2 is locked until Lesson 1 is cleared
    lesson_start = client.get(f"/api/lessons/{uid}/lesson-001/start")
    assert lesson_start.status_code == 200
    assert lesson_start.json()["next_lesson_id"] == "lesson-002"

    locked_start = client.get(f"/api/lessons/{uid}/lesson-002/start")
    assert locked_start.status_code == 403

    # Submit session passing Lesson 1 + recurring c->v slips + hesitation pauses on w
    submit = client.post(
        "/api/sessions",
        json={
            "user_id": uid,
            "mode": "lesson",
            "sub_mode": "stage-01",
            "lesson_id": "lesson-001",
            "duration_seconds": 25.0,
            "wpm": 44.0,
            "raw_wpm": 48.0,
            "accuracy": 95.5,
            "consistency": 91.0,
            "median_latency_ms": 160.0,
            "total_chars": 120,
            "correct_chars": 115,
            "error_chars": 5,
            "key_stats": [
                {"key_char": "c", "attempts": 18, "errors": 5, "hesitations": 1, "avg_latency_ms": 280.0},
                {"key_char": "w", "attempts": 12, "errors": 0, "hesitations": 4, "avg_latency_ms": 410.0},
            ],
            "confusion_pairs": [
                {"expected_char": "c", "typed_char": "v", "count": 5},
            ],
            "bigram_stats": [
                {"bigram": "cv", "attempts": 6, "errors": 3, "avg_latency_ms": 340.0}
            ],
        },
    )
    assert submit.status_code == 201
    assert submit.json()["lesson_progress"]["completed"] == 1

    # Lesson 2 is now unlocked after clearing Lesson 1
    unlocked_start = client.get(f"/api/lessons/{uid}/lesson-002/start")
    assert unlocked_start.status_code == 200

    # Next Playground prompt automatically adapts to c/v/w without user selecting an "adaptive" mode
    next_prompt = client.post(
        "/api/practice/generate",
        json={"user_id": uid, "mode": "words", "word_count": 30},
    )
    assert next_prompt.status_code == 200
    assert next_prompt.json()["prompt"]["source"] == "Adaptive English"
    assert "c" in next_prompt.json()["prompt"]["targeted_keys"]

    # Dashboard returns clean metrics without internal storage noise
    dash = client.get(f"/api/users/{uid}/dashboard")
    assert dash.status_code == 200
    assert "storage" not in dash.json()

    # Analytics endpoint returns timeline, comparisons, and learned key baselines
    analytics = client.get(f"/api/users/{uid}/analytics")
    assert analytics.status_code == 200
    adata = analytics.json()
    assert len(adata["timeline"]) == 1
    assert "session_comparison" in adata
    assert "time_comparison" in adata
    assert len(adata["all_key_stats"]) >= 2
