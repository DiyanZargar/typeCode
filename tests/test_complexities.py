"""Tests for Complexities (DSA patterns, pseudocode, multi-language solutions) and DSA course coverage."""

from __future__ import annotations


def test_complexities_catalog_pseudocode_and_progress(client) -> None:
    created = client.post(
        "/api/users",
        json={"username": "dsauser", "display_name": "DSA User", "theme": "vira-forest"},
    )
    assert created.status_code == 201
    uid = created.json()["user"]["id"]

    # Catalog lists problems across all core DSA patterns and languages
    catalog = client.get(f"/api/complexities/{uid}/problems")
    assert catalog.status_code == 200
    data = catalog.json()
    assert len(data["problems"]) >= 120
    assert len(data["topics"]) == 18
    assert {"python", "javascript", "typescript", "java"} <= {l["id"] for l in data["languages"]}
    assert "1D Dynamic Programming" in data["topics"]
    assert "Bit Manipulation" in data["topics"]

    first_id = data["problems"][0]["id"]

    # Verify multi-language start endpoints return problem statement, pseudocode, Big-O, and code
    for lang in ("python", "javascript", "typescript", "java"):
        start_resp = client.get(f"/api/complexities/{uid}/{first_id}/start?language={lang}")
        assert start_resp.status_code == 200
        payload = start_resp.json()
        assert payload["mode"] == "complexity"
        assert payload["text"]
        prob = payload["problem"]
        assert prob["language_id"] == lang
        assert prob["statement"]
        assert prob["pseudocode"]
        assert prob["time_complexity"]
        assert prob["space_complexity"]
        assert prob["intuition"]

    # Submit completion in Python and verify solved_languages updates
    submit = client.post(
        "/api/sessions",
        json={
            "user_id": uid,
            "mode": "complexity",
            "sub_mode": "python",
            "lesson_id": first_id,
            "course_language": "python",
            "duration_seconds": 38.0,
            "wpm": 48.0,
            "raw_wpm": 50.0,
            "accuracy": 97.0,
            "consistency": 92.0,
            "median_latency_ms": 150.0,
            "total_chars": 160,
            "correct_chars": 155,
            "error_chars": 5,
            "key_stats": [],
            "confusion_pairs": [],
            "bigram_stats": [],
        },
    )
    assert submit.status_code == 201
    assert submit.json()["lesson_progress"]["completed"] == 1

    catalog_after = client.get(f"/api/complexities/{uid}/problems")
    first_after = next(p for p in catalog_after.json()["problems"] if p["id"] == first_id)
    assert "python" in first_after["solved_languages"]


def test_learn_code_languages_include_dsa_topics(client) -> None:
    created = client.post(
        "/api/users",
        json={"username": "coder2", "display_name": "Coder2", "theme": "vira-forest"},
    )
    uid = created.json()["user"]["id"]
    for lang in ("python", "javascript", "typescript", "react", "java"):
        resp = client.get(f"/api/courses/{uid}/{lang}/lessons")
        assert resp.status_code == 200
        topics = {l["topic"] for l in resp.json()["lessons"]}
        assert any("DSA" in t for t in topics), f"{lang} missing DSA topic"
