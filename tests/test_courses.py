"""Tests for Learn Code curriculum courses and Playground code mode."""

from __future__ import annotations


def test_learn_code_languages_and_locking_progression(client) -> None:
    created = client.post(
        "/api/users",
        json={"username": "coder", "display_name": "Coder", "theme": "vira-forest"},
    )
    assert created.status_code == 201
    uid = created.json()["user"]["id"]

    # Languages discovered dynamically from data/courses/
    langs_resp = client.get(f"/api/courses/{uid}/languages")
    assert langs_resp.status_code == 200
    langs = langs_resp.json()["languages"]
    lang_ids = {l["id"] for l in langs}
    assert {"python", "javascript", "typescript", "react", "java", "sql", "bash", "postgres"} <= lang_ids

    # Python topics list + sequential lock
    py_list = client.get(f"/api/courses/{uid}/python/lessons")
    assert py_list.status_code == 200
    lessons = py_list.json()["lessons"]
    assert len(lessons) >= 40
    assert lessons[0]["id"] == "py-001"
    assert lessons[0]["unlocked"] is True
    assert lessons[1]["unlocked"] is False

    # Topic 2 returns 403 until Topic 1 is cleared
    locked = client.get(f"/api/courses/{uid}/python/py-002/start")
    assert locked.status_code == 403

    first = client.get(f"/api/courses/{uid}/python/py-001/start")
    assert first.status_code == 200
    payload = first.json()
    assert payload["mode"] == "learn_code"
    assert payload["next_lesson_id"] == "py-002"
    assert payload["lesson"]["min_accuracy"] == 80.0
    assert payload["lesson"]["walkthrough"]
    assert payload["lesson"]["ai_concept"]

    # Submit passing session (>= 80% accuracy) for Topic 1
    submit = client.post(
        "/api/sessions",
        json={
            "user_id": uid,
            "mode": "learn_code",
            "sub_mode": "python",
            "lesson_id": "py-001",
            "course_language": "python",
            "duration_seconds": 32.0,
            "wpm": 42.0,
            "raw_wpm": 44.0,
            "accuracy": 84.3,
            "consistency": 90.0,
            "median_latency_ms": 170.0,
            "total_chars": 140,
            "correct_chars": 134,
            "error_chars": 6,
            "key_stats": [],
            "confusion_pairs": [],
            "bigram_stats": [],
        },
    )
    assert submit.status_code == 201
    assert submit.json()["lesson_progress"]["completed"] == 1

    # Topic 2 is now unlocked
    unlocked = client.get(f"/api/courses/{uid}/python/py-002/start")
    assert unlocked.status_code == 200


def test_playground_code_mode_generates_snippets(client) -> None:
    cfg = client.get("/api/practice/config")
    assert cfg.status_code == 200
    assert "code_languages" in cfg.json()
    code_lang_ids = {l["id"] for l in cfg.json()["code_languages"]}
    assert {"python", "javascript", "typescript", "react", "java", "sql", "bash", "postgres"} <= code_lang_ids

    created = client.post(
        "/api/users",
        json={"username": "snippet", "display_name": "Snippet", "theme": "vira-forest"},
    )
    uid = created.json()["user"]["id"]

    for lang in ("python", "javascript", "typescript", "react", "java", "sql", "bash", "postgres"):
        resp = client.post(
            "/api/practice/generate",
            json={"user_id": uid, "mode": "code", "language": lang},
        )
        assert resp.status_code == 200
        prompt = resp.json()["prompt"]
        assert prompt["mode"] == "code"
        assert prompt["language"] == lang
        assert prompt["text"]
        assert prompt["source"]
