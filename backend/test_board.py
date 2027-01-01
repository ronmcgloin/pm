import json
import sqlite3

import pytest
from fastapi.testclient import TestClient

import database
import main

credentials = {"username": "user", "password": "password"}


@pytest.fixture
def snapshot(client):
    assert client.post("/api/login", json=credentials).status_code == 200
    response = client.get("/api/board")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    return response.json()


def test_startup_creates_database_and_only_valid_login_seeds_it(client):
    assert database.DB_PATH.is_file()
    assert client.post("/api/login", json={**credentials, "password": "wrong"}).status_code == 401
    with database.connect() as db:
        assert db.execute("PRAGMA foreign_keys").fetchone() == (1,)
        assert db.execute("SELECT count(*) FROM users").fetchone() == (0,)
        assert db.execute("SELECT count(*) FROM boards").fetchone() == (0,)
    client.post("/api/login", json=credentials)
    assert client.get("/api/board").json() == {
        "board": json.loads(database.EXAMPLE.read_text(encoding="utf-8")),
        "revision": 1,
    }


def test_board_requires_authentication(client):
    payload = {"board": json.loads(database.INITIAL_BOARD), "revision": 1}
    assert client.get("/api/board").status_code == 401
    assert client.put("/api/board", json=payload).status_code == 401


def test_round_trip_and_restart(client, snapshot):
    board = snapshot["board"]
    columns = board["columns"]
    columns[0]["title"] = "Ideas"
    columns[0]["cardIds"].reverse()
    columns[1]["cardIds"].insert(0, columns[3]["cardIds"].pop())
    board["cards"]["card-3"]["details"] = "Café\nReview Friday"
    board["cards"]["new"] = {"id": "new", "title": "Review", "details": ""}
    columns[2]["cardIds"].append("new")
    expected = {"board": board, "revision": 2}
    response = client.put("/api/board", json=snapshot)
    assert response.status_code == 200
    assert response.json() == expected
    client.post("/api/logout")

    with TestClient(main.app) as restarted:
        restarted.post("/api/login", json=credentials)
        assert restarted.get("/api/board").json() == expected


def test_empty_board_stays_empty_after_login(client, snapshot):
    board = snapshot["board"]
    board["cards"].clear()
    for column in board["columns"]:
        column["cardIds"].clear()
    assert client.put("/api/board", json=snapshot).status_code == 200
    client.post("/api/login", json=credentials)
    assert client.get("/api/board").json() == {"board": board, "revision": 2}


@pytest.mark.parametrize("change", [
    pytest.param(lambda b: b["columns"].pop(), id="missing-column"),
    pytest.param(lambda b: b["columns"].reverse(), id="changed-order"),
    pytest.param(lambda b: b["columns"][0].update(id="new"), id="changed-column-id"),
    pytest.param(lambda b: b["columns"][0].update(title=" "), id="blank-column-title"),
    pytest.param(lambda b: b["cards"]["card-1"].update(title="\t"), id="blank-card-title"),
    pytest.param(lambda b: b["cards"]["card-1"].update(id="bad"), id="mismatched-id"),
    pytest.param(lambda b: b["cards"]["card-1"].update(details=None), id="null-details"),
    pytest.param(lambda b: b["columns"][1]["cardIds"].append("card-1"), id="duplicate"),
    pytest.param(lambda b: b["columns"][0]["cardIds"].pop(), id="orphan"),
    pytest.param(lambda b: b["cards"].pop("card-1"), id="unknown-reference"),
])
def test_invalid_board_is_rejected_without_changes(client, snapshot, change):
    change(snapshot["board"])
    assert client.put("/api/board", json=snapshot).status_code == 422
    assert client.get("/api/board").json() == {
        "board": json.loads(database.INITIAL_BOARD), "revision": 1
    }


@pytest.mark.parametrize("key", ["", "   ", "col-done"])
def test_card_ids_must_be_nonblank_and_distinct_from_column_ids(client, snapshot, key):
    board = snapshot["board"]
    board["cards"][key] = {"id": key, "title": "Review", "details": ""}
    board["columns"][0]["cardIds"].append(key)
    assert client.put("/api/board", json=snapshot).status_code == 422


@pytest.mark.parametrize("revision", [0, -1, True, "1", 2**63])
def test_invalid_revision(client, snapshot, revision):
    snapshot["revision"] = revision
    assert client.put("/api/board", json=snapshot).status_code == 422


def test_stale_save_preserves_newer_changes(client, snapshot):
    snapshot["board"]["columns"][0]["title"] = "Latest"
    saved = client.put("/api/board", json=snapshot).json()
    snapshot["board"]["columns"][0]["title"] = "Outdated"
    assert client.put("/api/board", json=snapshot).status_code == 409
    assert client.get("/api/board").json() == saved


def test_failed_write_rolls_back_both_board_and_revision(client, snapshot):
    before = client.get("/api/board").json()
    with database.connect() as db:
        db.execute("""
            CREATE TRIGGER fail_save AFTER UPDATE ON boards
            BEGIN SELECT RAISE(FAIL, 'forced write failure'); END
        """)
    snapshot["board"]["columns"][0]["title"] = "Unsaved"
    with pytest.raises(sqlite3.IntegrityError, match="forced write failure"):
        client.put("/api/board", json=snapshot)
    assert client.get("/api/board").json() == before


def test_session_selects_the_owner_for_both_reads_and_writes(client, snapshot):
    database.ensure_user("second")
    main.sessions["second-session"] = "second"
    with TestClient(main.app) as second:
        second.cookies.set("session", "second-session")
        snapshot["board"]["columns"][0]["title"] = "First user's ideas"
        first_board = client.put("/api/board", json=snapshot).json()
        other = second.get("/api/board?user_id=1").json()
        assert other["board"] == json.loads(database.INITIAL_BOARD)
        assert other["revision"] == 1
        other["board"]["columns"][0]["title"] = "Second user's ideas"
        assert second.put("/api/board", json={**other, "user_id": 1}).status_code == 422
        assert second.put("/api/board?user_id=1", json=other).status_code == 200
        assert second.get("/api/board").json()["board"] == other["board"]
        assert client.get("/api/board").json() == first_board
