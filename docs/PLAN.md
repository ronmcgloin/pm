# Project Management MVP

## Current checkpoint

All ten parts are approved. The MVP is complete.

## How to use this plan

Each numbered part is one checkpoint. Complete its checklist, report changes,
test results and outstanding issues, then **pause for explicit approval**.
Record approval before starting the next part. Leave unverified checks open.
When a check fails, identify and document the cause before changing the code.

## Design decisions

### Runtime and storage

- Use the [start and stop scripts](../README.md) and `http://127.0.0.1:8000`.
  Docker builds the static Next.js export with npm. One unprivileged FastAPI
  process serves it at `/` and the API at `/api`. Use `uv` for Python dependencies.
  In development, Next.js proxies API requests to FastAPI on port 8000.
- Check `user` and `password` on the server. Keep sessions in process memory
  and send the token in an HTTP-only, SameSite=Strict cookie scoped to `/api`.
  Logout revokes the current token. Restarting the server ends all sessions.
- Store one [JSON board per user](DATABASE.md) in `/data/kanban.sqlite3` on
  the named `kanban-data` volume. The stop scripts preserve the volume.
  Create missing tables at startup and seed a missing board at login from
  [the example](board.example.json). An empty board stays empty.
- Resolve ownership from the session. Return `{ board, revision }` from
  `GET /api/board`. Validate the whole replacement on `PUT /api/board` and
  increment the revision atomically only when the supplied revision matches.
  This protects newer edits from stale tabs and future AI responses.
- Run browser tests serially on port 8001 with a separate SQLite file or
  Docker volume. The tests replace board data. Keep them off the main app.

### Board interactions and autosave

- Use the [project palette](../AGENTS.md) with locally bundled Space Grotesk
  headings and Manrope body text. Keep the five column IDs and order fixed.
  Each card appears once. Its column's `cardIds` array sets the display order.
- Drag by the card text. On touch screens, press and hold first. The pointer determines the target. Dropping on a
  column appends the card. Dropping on a card in another column inserts before
  it. Within a column, the card moves to the target index.
- Save moves and removals immediately. Commit a column rename on Enter or blur.
  **Add card** and **Save** submit card drafts. **Cancel** discards them.
  Titles must contain text. Details are optional. There is no board save button.
- Show edits immediately and queue writes in order using each returned revision.
  Show **Saved** only after the queue finishes. Logout waits for pending saves.
  Request a browser warning if the user leaves during a save.
- On HTTP 401, return to sign-in. On HTTP 409, discard pending edits, fetch
  the latest board and ask the user to retry. On other save failures, discard
  pending edits, restore the last confirmed board and show the error.
- Serve `/`, `/index.html`, session checks and board reads with
  `Cache-Control: no-store`. Refresh the board when the tab becomes visible or
  the browser restores the page from history. Ignore reads overtaken by saves.
  An initial load failure offers retry. A failed refresh keeps the visible board.

### Planned AI behavior

- Call OpenRouter with `openai/gpt-oss-120b` from the backend only. Keep the
  key out of the image, browser, logs and repository.
- Keep chat history in page memory. Closing the sidebar retains it. Refreshing
  the page or signing out clears it. Only board changes persist.
- Read the board and revision before calling the model. Keep the database
  transaction closed during the call. Validate proposed card operations as a
  batch and save once using the original revision. A reply alone causes no write.

### Project conventions

- Follow the [project standards](../AGENTS.md). Use current stable releases for
  new dependencies and commit lockfiles. Keep planning and design notes in `docs/`.

## Part 1 - Plan and document the starting point

- [x] Review the project instructions, original plan and frontend source, configuration and tests.
- [x] Document the demo, its data model and test commands in [frontend/AGENTS.md](../frontend/AGENTS.md).
- [x] Expand all ten parts with implementation tasks, tests, success criteria and approval checkpoints.
- [x] **Tests** - Cross-check the guide against the source and npm scripts. Check plan coverage, local links and whitespace.
- **Success** - Every MVP requirement has a planned implementation and verification step. Only documentation has changed.
- [x] **Approval** - User approved this plan and requested Part 2.

## Part 2 - Docker and FastAPI scaffolding

- [x] Create the `backend/` FastAPI project and lock dependencies with `uv`. Describe the backend in `backend/AGENTS.md`.
- [x] Serve a temporary HTML page at `/` that fetches `GET /api/health` and displays the returned greeting.
- [x] Build a single local container. Exclude secrets, local data and build artifacts from the build context.
- [x] Add start and stop scripts in `scripts/` for Windows PowerShell and macOS/Linux shell. Document the commands and local URL briefly.
- [x] **Tests** - Check both routes with FastAPI's test client. Build from a clean checkout, start the container, verify the greeting in a browser, stop it and restart it. Record which platforms were exercised.
  - Both route tests passed. A clean Git export built without cache. Chrome displayed the greeting and handled a simulated HTTP 503.
  - Windows PowerShell and Git for Windows `sh` both started and stopped the Linux container. Port 8000 was free after each stop. Native macOS and Linux hosts were not tested.
  - Reproduced a Windows terminal missing Docker from its process `PATH`. Both PowerShell scripts now check the saved Windows paths when needed. Retested the README commands in that same environment and verified the port release and API response.
  - Norton signs package downloads on this PC. The local, Git-ignored `compose.override.yaml` supplies its trusted public root from `build-ca.pem` as the `build_ca` build secret. The runtime CA bundle matched the base image.
- **Success** - The page displays the API response, stopping releases the port and a second start works without manual cleanup.
- [x] **Approval** - User approved the scaffold and requested Part 3.

## Part 3 - Serve the Kanban frontend

- [x] Enable static export in `frontend/next.config.ts`. Build with npm in a Docker build stage and copy the export into the FastAPI image.
- [x] Replace the temporary page with the demo. Serve assets correctly and keep API routes reachable, including API 404 responses.
- [x] Add editing of card titles and details with save and cancel. Preserve card identity and position, reject blank titles and keep the existing visual style.
- [x] Let Playwright target the container so the integration suite exercises the production build.
- [x] **Tests** - Run lint, build, Vitest and Playwright. Cover all five columns, renaming, adding, editing, cancelling, removing, reordering and dragging between columns, including an empty destination. Check the served CSS, scripts and health endpoint.
  - Fixed missing Vitest global types and matcher declarations exposed by production type checking. Local and Docker builds, lint, 12 frontend tests and 3 FastAPI tests passed.
  - Checked the editor in Chromium at 390, 1024 and 1366 pixels. Reduced padding at narrow desktop widths to fit the editor.
  - One browser run lost five JavaScript downloads to connection resets. The container stayed healthy. All 7 Playwright tests then passed three consecutive times against the same image.
- **Success** - The board works at `/` with FastAPI alone at runtime. A refresh still restores the demo until Part 7.
- [x] **Approval** - User approved the exported board and requested Part 4.

## Part 4 - Sign in and sign out

- [x] Add backend login, session status and logout routes. Check the fixed credentials on the server and identify the signed-in user with an HTTP-only session cookie.
- [x] At `/`, resolve the session before showing the board. Provide a sign-in form, invalid-credentials feedback and a logout action that clears the session and board state.
- [x] Provide a shared backend check for the protected board and chat routes in later parts.
  - FastAPI keeps sessions in memory for the single-process local app. Logging out revokes the current token. Restarting the container clears all sessions.
  - Use `Depends(require_user)` for protected routes. The initial HTML shows the session check. Part 7 replaced the in-memory demo with the authenticated board read.
- [x] **Tests** - Test valid and invalid credentials, missing sessions and logout with the API client. Update browser tests to sign in and check first visit, failed login, successful login, refresh and logout.
  - Local and Docker builds, lint, TypeScript checks, 9 backend tests, 15 frontend tests and 9 Chromium tests against Docker passed. Verified the sign-in form and logout controls at desktop and mobile widths.
  - Scoped alert checks to the main content to exclude the Next.js route announcer. The development server cancelled its initial session request and repeated it, so the simulated failure now lasts until retry. Both sign-in tests passed through the development proxy.
- **Success** - A visitor sees the sign-in form first. A signed-in user can refresh and stay signed in. Logout returns to the form and ends access.
- [x] **Approval** - User approved the sign-in flow and requested Part 5.

## Part 5 - Design SQLite storage

- [x] Propose the [SQLite schema](DATABASE.md). Include a stable user ID, one board row per user, a JSON board payload and a persistent Docker volume. Describe first use and reopening an existing database.
- [x] Add a [sample board](board.example.json) matching `BoardData`. Document fixed column IDs and order, editable titles, the card map and ordered card references.
- [x] Specify how the backend selects a board from the session, validates a replacement and saves it atomically. Keep chat history out of SQLite.
- [x] **Tests** - Parse the example, compare it with the TypeScript model and verify each card appears exactly once. Walk through first login, a second user's board and a restart.
  - Strict TypeScript checks passed. The example matches `initialData` with five fixed columns and eight cards, each referenced once.
  - Ran the proposed SQL in a temporary SQLite file. Verified separate users, repeated initialization, rejected invalid and stale writes, rollback, and preservation of reordered cards and an empty board after reopening. Docker volume testing follows implementation.
- **Success** - The proposed schema supports independent boards, preserves card order and explains how existing data survives restarts.
- [x] **Approval** - User approved the schema and example and requested Part 6.

## Part 6 - Implement the board API

- [x] Implement the approved schema. Create the SQLite file and tables when absent, mount the data volume and initialize a user's demo board only once.
- [x] Add authenticated `GET /api/board` and `PUT /api/board` routes. Determine ownership from the session. Return the saved board after a successful write.
- [x] Validate the fixed columns, card IDs, titles and references before committing the full JSON document. Reuse this validation and storage code for AI updates.
- [x] **Tests** - Use temporary SQLite databases for initialization, repeat startup, JSON round trips, ordering, invalid data, failed writes and two-user isolation. Verify unauthenticated requests fail and invalid writes preserve the previous board.
  - All 34 backend tests passed, including a forced SQLite write failure, stale revisions, an empty board and two separate owners. All 9 browser tests passed against Docker.
  - In an isolated Compose project, saved a rename, reorder, move and card edit via the API. Recreated the container with its named volume, signed in again and confirmed the exact saved JSON and revision. The main database passed SQLite's integrity check.
  - At this checkpoint the API persisted changes. Part 7 connected the browser to it.
- **Success** - Reads and writes affect only the current user's board. Reopening the database preserves all valid edits.
- [x] **Approval** - User approved the API and requested Part 7.

## Part 7 - Persist frontend changes

- [x] Load the board after sign-in. Handle loading, expired sessions and load failures without saving the demo over stored data.
- [x] Save completed renames, additions, edits, deletions and drops through the board API. Commit renames on blur or Enter. Keep rapid saves in order.
- [x] Show failed saves clearly and restore the last confirmed board or reload it from the server.
- [x] **Tests** - Mock load and save failures in component tests. Run browser tests with isolated data against Docker. Verify each action after reload, sign-out and sign-in, then recreate the container with the same volume and recheck card order and contents.
  - Local and Docker builds, lint, 21 frontend tests and 34 backend tests passed. All 10 Chromium tests passed against both the Windows test server and an isolated Docker instance on port 8001.
  - The combined test exposed a drop into an adjacent column when the empty target was tall. Switched from nearest corners to the pointer position and added a regression test. Explicitly registered WOFF2 fonts because Windows returned a generic binary content type.
  - Verified a rename, creation, edit, deletion, reorder and move together through refresh, sign-out, sign-in and container recreation. The full board and revision matched. Confirmed the main app only read board data during login and refresh.
- [x] Fix stale displays after upgrading or returning to an open tab. SQLite recorded three saves, but later visits checked the session without requesting the board. Reproduced Chromium reusing the previous HTML and an open tab missing a second tab's save.
  - Serve the page with `Cache-Control: no-store` and refresh the board on tab return or browser history restoration. Ignore refreshes that race with local saves. The header shows **Autosave on**, **Saving...** and **Saved**. Hard-refresh any tab still running the demo once with Ctrl+F5.
  - The follow-up build, lint, 35 backend tests, 22 frontend tests and 11 Chromium tests against isolated Docker passed.
  - Verified the upgrade in Edge. The existing `localhost:8000` tab still showed the eight-card demo after testing `127.0.0.1:8000`. These addresses share SQLite but have separate browser caches and sessions. A hard refresh at the original address restored the saved board. Normal reload and a fresh tab both fetched the board and matched SQLite revision 7, including card order.
- **Success** - The displayed board matches SQLite across sessions and container recreation. Failed saves cannot appear successful.
- [x] **Approval** - User approved the persistent board and requested Part 8.

## Part 8 - Verify OpenRouter connectivity

- [x] Supply `OPENROUTER_API_KEY` to the backend at runtime from the root `.env`. Keep it out of the image, frontend, logs and repository.
- [x] Add a small backend client for the selected model. Keep the board usable when AI is unavailable.
- [x] **Tests** - Mock success, missing credentials, provider errors and timeout. Run a separate live backend check asking `2+2` and verify the answer is 4. Record the result without exposing credentials.
  - The frontend and Docker builds passed. All 46 backend tests passed, including 11 mocked client tests. With no key and networking disabled, the packaged app handled login, board load, save and reread against temporary SQLite storage.
  - The first Docker request failed TLS verification. Norton signs OpenRouter traffic on this PC. Its Windows-trusted root was available during the build only. A container using that root verified the issuer and received HTTP 200 from the public models endpoint.
  - Docker Desktop required file sharing for a direct mount. The local, Git-ignored Compose override instead reads the public certificate from the read-only `pm-norton-ca` volume at `/certs/norton.pem`. Keep this volume on this PC. TLS verification remains enabled.
  - The [live check](../backend/AGENTS.md) passed in an isolated Compose project. `openai/gpt-oss-120b` returned exactly `4`. No board data was sent.
- **Success** - The configured model answers the live check and ordinary automated tests require no key or provider calls.
- [x] **Approval** - User requested Parts 9 and 10 after the successful live check.

## Part 9 - Add board-aware AI updates

- [x] Add authenticated `POST /api/chat`. Send the current user's stored board JSON, prior messages from the page and the new question to the model.
- [x] Require Structured Outputs with a reply and an optional list of card operations. Support creating, editing and moving one or more cards. Allow a reply without changes.
- [x] Apply operations to a working copy. Validate all targets and the resulting board, then save once. Reject stale updates if the board changed during the request. Return the reply and any saved board.
- [x] **Tests** - Mock follow-ups, reply-only responses, each operation, mixed batches, invalid targets, malformed output, concurrent edits, provider failure and unauthenticated access. Verify a failed batch changes nothing. Check structured output live with a sample board.
  - All 67 backend tests passed. In Docker, a live request created, renamed and moved three different sample cards in one revision. The follow-up identified Review and left the revision and board unchanged.
- **Success** - A valid batch persists as one change. A question alone leaves the board intact. No chat transcript is stored by the app.
- [x] **Approval** - User approved Parts 9 and 10 together.

## Part 10 - Integrate the AI sidebar

The first live browser check saved both requested changes, but the model's reply
was just “operations list”. The schema accepted any nonblank text without
describing the expected confirmation. The session expiry test also finished
before React processed the pending state reset.

- [x] Build a responsive sidebar using the existing palette and typography. Include a message list, labeled input, send action, pending state and clear error feedback.
- [x] Keep the conversation in page memory and send prior turns with each new question. Clear it on reload or logout. Prevent duplicate submissions while waiting.
- [x] Render the saved board returned by chat immediately. Keep manual changes and AI updates in sync and leave the board usable after an AI error.
- [x] **Tests** - Run frontend and backend suites. In Playwright, cover a follow-up, a reply without edits, a multi-card update, failure recovery and sidebar close/reopen. Confirm reload and logout clear chat while edits persist. Check keyboard use and narrow and wide layouts.
- [x] **Tests** - Start the packaged app and verify the full sign-in, manual edit, AI update, reload and logout flow using a test board.
  - On 2027-01-01, lint, the build, 25 frontend tests and 67 backend tests passed. All 13 Chromium tests passed serially against an isolated Docker container.
  - The live flow passed in an isolated Compose project. A question left the board unchanged. One request moved, renamed and created cards in a single revision, and the reply named each card and destination. Reload and logout cleared chat. The board matched after container recreation.
  - The session expiry test passed five consecutive runs. Checked the sidebar at 390 and 1440 pixels.
  - Running several browser suites at once caused stalled requests and connection resets, with and without Docker. The same tests passed serially. The underlying cause is not confirmed. Keep browser runs serial.
- **Success** - Users can chat and see saved AI edits without refreshing. Manual board controls remain usable and only the board persists.
- [x] **Approval** - User approved Parts 9 and 10, completing the MVP.

## Part 11 - Improve the board layout

- [x] Replace the large header with a slim full-width bar and remove the duplicate column pills.
- [x] Fill the window with five equal columns that scroll their own cards. Scroll only the board sideways when they do not fit, and stack columns on phones.
- [x] Replace the Edit and Remove text with icon buttons.
- [x] **Tests** - On 2027-01-02, lint, the build, 30 frontend tests, 67 backend tests and 15 Chromium tests passed against a local server with temporary storage. Checked screenshots from 390 to 1920 pixels wide and dragged a card from a scrolled column to one off-screen. Then rebuilt the Docker app and checked sign-in, the saved board and logout on port 8000 without editing it.
- [x] **Approval** - User approved the layout on 2027-01-02.
