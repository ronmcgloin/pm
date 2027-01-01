# FastAPI backend

Follow the [project instructions](../AGENTS.md) and [plan](../docs/PLAN.md).
Build the static site with `npm ci` and `npm run build` in `frontend/` before
running `uv run --locked python -m pytest -q` from `backend/`.
Use `uv add` for dependencies and commit `pyproject.toml` and `uv.lock` together.

`main.py` exposes `app`. FastAPI serves `frontend/out/index.html` at `/` and
the remaining exported files through the static mount. Define API routes
above that mount. Docker checks readiness with `GET /api/health`.
`test_main.py` covers the initial HTML, health route, JSON 404 response and session lifecycle.

`POST /api/login` checks the local demo credentials and sets an HTTP-only
cookie scoped to `/api`. Successful login also initializes the user's board
if missing. `GET /api/session` returns the username or null.
`POST /api/logout` revokes the token and deletes the cookie. Session state
lives in the single server process and resets on restart. Use
`Depends(require_user)` for protected board and chat routes.

`board.py` defines the Pydantic models for the [board JSON](../docs/DATABASE.md)
and its revision. `database.py` creates the SQLite schema on startup, seeds
new boards from `docs/board.example.json` and saves with a revision check.
`KANBAN_DB_PATH` defaults to `backend/kanban.sqlite3` outside Docker. Compose
persists `/data/kanban.sqlite3` in the `kanban-data` volume.

Use `GET /api/board` to read a snapshot and `PUT /api/board` to replace it.
A stale revision returns 409. Invalid board data returns 422.
`conftest.py` isolates sessions and SQLite files per test. `test_board.py`
covers persistence, validation, ownership, conflicts and rollback.

The root Dockerfile installs locked runtime dependencies and runs Uvicorn as
an unprivileged user. Update the `.dockerignore` allowlist and Dockerfile when
adding runtime files. Keep credentials and local data out of the image.

`openrouter.py` reads `OPENROUTER_API_KEY` only when calling the model. Compose
passes it from the root `.env` at runtime. After building, run the live check
from the project root with `docker compose run --rm app .venv/bin/python -m openrouter`.
It sends only a 2+2 prompt and expects 4. `test_openrouter.py` mocks all calls.

Authenticated `POST /api/chat` takes `{ message, history, revision }` and returns
`{ reply, snapshot }`. A reply alone has a null snapshot. `chat.py` uses the
stored board and a strict schema for create, edit and move operations. The API
checks the revision before calling OpenRouter and again at save time. Stale
requests get 409. History stays out of SQLite. `test_chat.py` mocks the model.
