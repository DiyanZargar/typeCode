"""Shared pytest fixtures for KeyForge."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.main import create_app


@pytest.fixture()
def test_app(tmp_path: Path):
    db_file = tmp_path / "test_keyforge.db"
    return create_app(db_path_override=db_file)


@pytest.fixture()
def client(test_app) -> TestClient:
    with TestClient(test_app) as c:
        yield c
