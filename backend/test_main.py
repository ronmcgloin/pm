import pytest
from fastapi.testclient import TestClient

from main import app

credentials = {"username": "user", "password": "password"}


@pytest.mark.parametrize("path", ["/", "/index.html"])
def test_home_requires_a_fresh_page_and_session_check(client, path):
    response = client.get(path)
    assert response.status_code == 200
    assert response.headers.get("cache-control") == "no-store"
    assert response.headers["content-type"].startswith("text/html")
    assert "Kanban Studio" in response.text
    assert "Checking session..." in response.text
    assert 'data-testid="column-col-backlog"' not in response.text
    assert "Align roadmap themes" not in response.text


def test_health_returns_greeting(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"message": "Hello, world!"}


def test_missing_api_route_returns_json(client):
    response = client.get("/api/missing")
    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_signed_out_session(client):
    response = client.get("/api/session")
    assert response.json() == {"username": None}
    assert response.headers["cache-control"] == "no-store"
    assert client.post("/api/logout").status_code == 204


@pytest.mark.parametrize("field", ["username", "password"])
def test_invalid_credentials_do_not_start_a_session(client, field):
    response = client.post("/api/login", json={**credentials, field: "invalid"})
    assert response.status_code == 401
    assert "session" not in client.cookies
    assert client.get("/api/session").json() == {"username": None}


def test_login_and_logout(client):
    response = client.post("/api/login", json=credentials)
    assert response.status_code == 200
    assert response.json() == {"username": "user"}
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "path=/api" in cookie
    assert client.get("/api/session").json() == {"username": "user"}
    assert client.post("/api/logout").status_code == 204
    assert "session" not in client.cookies
    assert client.get("/api/session").json() == {"username": None}


def test_logout_only_ends_the_current_session(client):
    with TestClient(app) as other:
        client.post("/api/login", json=credentials)
        other.post("/api/login", json=credentials)
        client.post("/api/logout")
        assert other.get("/api/session").json() == {"username": "user"}


def test_logout_revokes_the_previous_cookie(client):
    client.post("/api/login", json=credentials)
    token = client.cookies["session"]
    assert client.get("/api/board").status_code == 200
    client.post("/api/logout")
    client.cookies.set("session", token)
    assert client.get("/api/board").status_code == 401
