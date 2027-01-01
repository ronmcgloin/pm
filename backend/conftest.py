import pytest
from fastapi.testclient import TestClient

import database
from main import app


@pytest.fixture(autouse=True)
def isolated_database(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "kanban.sqlite3")
    monkeypatch.setattr("main.sessions", {})


@pytest.fixture
def client():
    with TestClient(app) as client:
        yield client
