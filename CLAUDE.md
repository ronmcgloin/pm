# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Read `backend/AGENTS.md` or `frontend/AGENTS.md` before working in that directory. `docs/PLAN.md` tracks progress: work one numbered part at a time, record test results there, and pause for explicit user approval before starting the next part. `docs/DATABASE.md` specifies storage and the board JSON.

## Commands

Run the packaged app from the project root, then open http://127.0.0.1:8000 (`user` / `password`):

```
powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/start.ps1   # or: sh scripts/start.sh
powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/stop.ps1    # or: sh scripts/stop.sh
```

Frontend, from `frontend/`:

```
npm ci
npm run dev                                          # proxies /api to FastAPI on port 8000
npm run lint
npm run build                                        # static export to out/
npm run test:unit
npx vitest run src/lib/kanban.test.ts -t "name"      # single unit test
npm run test:e2e                                     # needs a current build
npx playwright test tests/chat.spec.ts -g "name"     # single browser test
```

Backend, from `backend/` (the tests need `frontend/out`, so build the frontend first):

```
uv run --locked python -m pytest -q
uv run --locked python -m pytest -q test_board.py -k "name"
```

- Playwright tests the static export, not the dev server. Rebuild after frontend changes or it tests stale code.
- Browser tests overwrite the board. They use port 8001 and a separate SQLite file. Never point them at the main app on port 8000.
- Automated tests mock OpenRouter. `docker compose run --rm app .venv/bin/python -m openrouter` makes a real API call.

## Architecture

One FastAPI process serves both the API under `/api` and the static Next.js export at `/`. There is no Node server at runtime, so the frontend cannot use features that need one. The static mount in `backend/main.py` must stay last, after all API routes.

**Whole-board snapshots with revisions.** Each user's board is one JSON document in SQLite. Reads and writes exchange `{ board, revision }`. A save succeeds only if the supplied revision is current and then increments it. Otherwise the API returns 409. Manual edits and AI edits both go through `database.save_board`.

**Client save queue.** `frontend/src/components/Workspace.tsx` owns board state, saving and chat. It shows edits immediately and queues full-board PUTs, each using the revision returned by the previous one. On failure it drops the queue and restores the last confirmed board. On 409 it reloads. Components below it receive the board and a change callback, and never call the API themselves. Chat waits for pending saves before sending, and a reply's snapshot is ignored if a save is in flight or its revision is not newer.

**AI chat.** `POST /api/chat` checks the revision, sends the stored board and history to the model with a strict JSON schema, and gets back a reply plus create, edit or move operations. `chat.apply_changes` applies them to a copy, revalidates the board and saves the batch once, so a failed batch changes nothing. The AI cannot delete cards or change columns. Chat history lives only in page memory.

**Sessions** are an in-memory dict, so the app must run as a single process and a restart signs everyone out. Board ownership always comes from the session, never from the request or the model.

## Changes that span files

- The board shape and its five fixed column IDs are defined in `backend/board.py`, `frontend/src/lib/kanban.ts` and `docs/board.example.json`, which also seeds new boards. Keep them in step.
- `.dockerignore` is an allowlist and the Dockerfile copies backend modules by name. Add any new backend runtime file to both, or it will be missing from the container.
- `compose.override.yaml` and `build-ca.pem` are Git-ignored, machine-specific TLS settings for a PC where Norton intercepts HTTPS. Do not commit or remove them, and do not disable TLS verification.
