# Code review

Reviewed on 2027-01-01 at commit `531e99c`. Scope: all backend and frontend source, tests, Docker and
Compose files, scripts, dependencies and docs.

## Summary

The codebase is small, readable and well matched to the MVP. Saves are atomic, stale writes are rejected,
and AI changes are validated as a batch. No critical defects and no committed secrets were found.

H1, H2, M1 and M2 were fixed after this review. Findings below describe the reviewed commit.

Two things came first, because both lost or changed user data without warning:

1. On a phone, swiping over a card moves it to another position or column and saves the move.
2. When a session ends, the next edit is discarded with no explanation. Every server restart ends all sessions.

| Priority | Count | Meaning |
| --- | --- | --- |
| High | 2 | Silent data change or loss in normal use |
| Medium | 8 | Data loss in narrower cases, accessibility, diagnosis or tooling exposure |
| Low | 11 | Polish, hygiene and hardening |

**Evidence labels.** *Reproduced*: observed by running the code. *Inspected*: read from source, config or docs.

## High priority

### H1. Swiping over a card on a phone moves it

- **Where:** `frontend/src/components/KanbanCard.tsx:49`, `frontend/src/components/KanbanBoard.tsx:27`
- **Evidence:** Reproduced in Chromium's Pixel 7 emulation. An upward swipe on card text scrolled the page by 0 px,
  while the same swipe on the page heading scrolled 210 px. A downward swipe moved `card-1` out of Backlog and
  saved it (revision 1 to 2).
- **Cause:** The card text has `touch-none`, which disables scrolling, and the pointer sensor starts a drag after
  only 6 px. Cards fill most of a phone screen, so ordinary scrolling reorders the board.
- **Action:** Use dnd-kit's `MouseSensor` with the current distance, plus `TouchSensor` with a press delay of about
  200 ms and a small tolerance. Replace `touch-none` with `touch-manipulation`. Add a Playwright touch test that
  checks a swipe scrolls and leaves the revision unchanged.

### H2. An expired session silently discards the edit

- **Where:** `frontend/src/components/Workspace.tsx:86` and `:141`, `frontend/src/app/page.tsx:10`
- **Evidence:** Reproduced. After a 401 on save, the sign-in form appears with no alert and the edit is gone.
- **Cause:** `onSignOut` handles both a deliberate logout and an expired session. Sessions live in memory, so any
  container restart triggers this for an open tab.
- **Action:** Pass a reason to `onSignOut` and show "Your session ended. Your last change was not saved." on the
  sign-in form. Keeping sessions in memory is a reasonable MVP choice and does not need to change.

## Medium priority

### M1. Saving an open card form overwrites a newer AI edit

- **Where:** `frontend/src/components/KanbanCard.tsx:38`, `frontend/src/components/CardForm.tsx:11`
- **Evidence:** Reproduced. With a card's form open, the AI changed its details. Editing only the title and saving
  restored the old details. The revision check cannot catch this because the client already holds the new revision.
- **Action:** Send only the fields the user changed, and merge them into the current card in `handleEditCard`.

### M2. A conflict closes open forms and loses their text

- **Where:** `frontend/src/components/Workspace.tsx:92` and `:144`
- **Evidence:** Reproduced. A 409 from chat closed an unrelated card form containing unsaved text.
- **Cause:** `setBoard(null)` unmounts the whole board to trigger a reload.
- **Action:** Fetch the latest board while keeping the current one mounted, then replace it in place.

### M3. AI failures leave no trace

- **Where:** `backend/main.py:94-97`
- **Evidence:** Reproduced. With no API key, chat returned 503 and nothing was logged. A missing key, rate limit,
  timeout and TLS failure all look identical to whoever runs the app.
- **Action:** Log one warning with the `OpenRouterError` message, which already excludes the key and provider body.
  For invalid AI output, log the exception type only, since the details may contain board text.

### M4. Keyboard users cannot move cards, but are told they can

- **Where:** `frontend/src/components/KanbanBoard.tsx:27`, `frontend/src/components/KanbanCard.tsx:46`
- **Evidence:** Reproduced. Cards are focusable and announce "To pick up a draggable item, press the space bar."
  Pressing Space, Down, Space did nothing, because only a pointer sensor is registered.
- **Action:** Add `KeyboardSensor` with `sortableKeyboardCoordinates`. `pointerWithin` needs a pointer, so add a
  fallback such as `closestCorners` for keyboard drags. Cover it with a browser test.

### M5. A stalled save blocks the app indefinitely

- **Where:** `frontend/src/components/Workspace.tsx:81` and `:136`
- **Evidence:** Reproduced. With a save that never answers, the page stays on "Saving..." and logout stays on
  "Logging out...". Stalls of 10 to 30 seconds occurred during this project's parallel browser runs.
- **Action:** Add `AbortSignal.timeout(...)` to board and logout requests (about 15 s) and to chat (longer than the
  backend's 30 s). The existing error handling then takes over. A timed-out save may still have reached the server,
  so reload the board after one instead of assuming it failed.

### M6. Chat history grows without limit

- **Where:** `backend/chat.py:17` and `:70`, `frontend/src/components/Workspace.tsx:139`
- **Evidence:** Reproduced with a mocked model. A 4 MB history was accepted and all 400 messages were forwarded.
- **Impact:** Each turn costs more than the last. A long chat will eventually exceed the model's context and keep
  failing until the page is refreshed.
- **Action:** Send only the most recent messages, for example the last 20, and enforce the same limit in
  `ChatRequest`. Add a maximum message length.

### M7. Development dependencies have known vulnerabilities

- **Where:** `frontend/package-lock.json`
- **Evidence:** `npm audit` reported 23 advisories: 5 critical, 10 high, 7 moderate and 1 low. The critical ones are
  in test and build tools (`vitest`, `@vitest/coverage-v8`, `vite`, `tinypool`, `cross-spawn`). Excluding
  development packages leaves 2, both in build-time packages (`source-map-js`, `baseline-browser-mapping`).
- **Impact:** The risk is to development machines. The runtime container serves static files and has no Node.js.
  `uv audit` found no known Python vulnerabilities.
- **Action:** Run `npm audit fix`, then lint, build and all tests. The affected range covers every Vitest 3 release,
  so expect to upgrade Vitest and its coverage package to a current major version as well.

### M8. The development server is reachable from the local network

- **Where:** `frontend/package.json:6`
- **Evidence:** Inspected. The bundled Next.js docs give `0.0.0.0` as the default host for `next dev`. It proxies
  `/api` to FastAPI, bypassing the `127.0.0.1` restriction in `compose.yaml`. The credentials are public.
- **Action:** Change the script to `next dev -H 127.0.0.1`.

## Low priority

| ID | Finding | Evidence | Action |
| --- | --- | --- | --- |
| L1 | A lone Unicode surrogate in board text returns 500 instead of 422. The stored board is unaffected. | Reproduced | Reject it in the shared Pydantic text types in `backend/board.py`. |
| L2 | Board text has no size limit. A 20 MB card was saved, and the whole board is sent on every save and chat. | Reproduced | Add generous `max_length` values for titles and details. |
| L3 | Sessions never expire, and abandoned ones stay in memory until restart. | Reproduced | Acceptable for local use. Add expiry before any shared deployment. |
| L4 | Column title inputs have no visible focus style, and all five share the label "Column title". | Reproduced | Add a focus ring. Include the column name in each label. |
| L5 | Pressing Escape while renaming a column does not cancel. The next blur saves it. | Reproduced | Reset the draft on Escape. |
| L6 | `#888888` text on white is about 3.5:1 and `#209dd7` about 3.1:1, below the 4.5:1 guideline for small text. | Calculated | The palette is a project decision. Consider darker shades for small text. |
| L7 | Remove deletes a card at once, with no confirmation or undo. | Inspected | Decide whether the MVP needs a confirmation. |
| L8 | Playwright's port is fixed at 8001, so a leftover container blocks the suite. This happened during verification. | Reproduced | Read the port from an environment variable and default to 8001. |
| L9 | No test connects the real chat API to the browser. Backend tests mock the model and browser tests mock the API, so a mismatch between them would only show up in a manual live check. | Inspected | Add one browser test against FastAPI with a stubbed model. |
| L10 | Local tests ran on Python 3.13, while the container uses 3.15. There is no CI. | Inspected | Pin one version with `.python-version`. Consider a small workflow for lint, build and tests. |
| L11 | Leftovers: tracked `frontend/test-results/.last-run.json`, five unused SVGs in `frontend/public/`, and a placeholder `scripts/AGENTS.md`. | Inspected | Ignore and untrack the first, delete the SVGs and update the doc. |

## What is working well

- **Data integrity:** one conditional SQL update protects every save, and failed writes roll back.
- **AI safety:** the model can only create, edit and move cards. Output is validated against a strict schema, applied
  to a copy and saved once. Replies are rendered as text, and board content is marked as data in the prompt.
- **Ownership:** the user always comes from the session, and tests cover isolation between two users.
- **Secrets:** the API key stays on the server, and provider errors never expose it.
- **Container:** it runs unprivileged, binds to localhost and uses allowlisted build files.
- **Tests:** 67 backend, 25 frontend and 13 browser tests pass. Statement coverage is 100% for every backend module
  except `openrouter.py` (82%, its command-line check), and about 90% for the frontend unit tests alone.

## Accepted for the MVP

These are deliberate choices recorded in the project docs, not defects. Revisit them before hosting the app or adding
users: hardcoded credentials, in-memory sessions, a single server process, no `Secure` cookie flag over local HTTP,
no login rate limit, and no host header check.

## Suggested order of work

- [x] **1. Stop silent data problems:** H1, H2, M1, M2. Fixed on 2027-01-01 with regression tests.
- [ ] **2. Make failures visible and bounded:** M3, M5, M6
- [ ] **3. Secure the development setup:** M7, M8
- [ ] **4. Accessibility:** M4, L4, L5 (do M4 with H1, since both change the drag sensors)
- [ ] **5. Hardening and cleanup:** L1, L2, L8, L9, L10, L11
- [ ] **6. Product decisions:** L6, L7

Add a regression test with each fix in groups 1, 2 and 4.

## Limits of this review

- Touch behavior was tested in Chromium's device emulation, not on a physical phone.
- Keyboard behavior was tested directly, but no screen reader was used.
- M8 was confirmed from documentation, not by connecting from another device.
- No load testing was done, and Safari and Firefox were not tested.
