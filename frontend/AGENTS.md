# Kanban Studio frontend

Follow the [project instructions](../AGENTS.md) and [implementation plan](../docs/PLAN.md).
This directory contains a statically exported Next.js 16 App Router frontend using
React 19, strict TypeScript and Tailwind CSS 4. The `@/` alias resolves to `src/`.

## Code map

- `src/app/page.tsx` checks `/api/session` before rendering `SignInForm` or
  `Workspace`. Logout unmounts the board. The browser handles the HTTP-only
  session cookie. `layout.tsx` sets metadata and
  loads bundled Space Grotesk and Manrope fonts from Fontsource. Reuse the color,
  surface and shadow variables in `globals.css`.
- `src/lib/kanban.ts` defines `BoardData`, `Column`, `Card`, the five-column,
  eight-card `initialData` test fixture, `createId` and the pure `moveCard` helper.
- `src/components/Workspace.tsx` loads the signed-in user's board. It displays
  pending changes immediately, saves them in order and waits for saves before
  logout. It refreshes on tab return or history restoration, returns to sign-in
  on HTTP 401 with a reason and refreshes in place on HTTP 409, keeping open forms.
- `src/components/KanbanBoard.tsx` takes the board and an update callback.
  It tracks the active drag ID and handles renames, additions, edits, deletions
  and drops. The stored board is the only source of initial data at runtime.
- `KanbanColumn.tsx` is a droppable container with a controlled title input,
  sortable list and add button. Renames commit on blur or Enter.
  `CardForm.tsx` handles creation and editing.
  It trims inputs, rejects blank titles and keeps unsaved drafts local.
- `KanbanCard.tsx` renders a sortable card with Edit and Delete icon buttons.
  Only the card text starts a drag. Saving a form sends only the changed fields. Empty details display a placeholder.
  `KanbanCardPreview.tsx` renders the drag overlay. The board uses a dnd-kit
  mouse sensor with a six-pixel activation distance and a touch sensor with a
  200 ms hold, so swipes scroll the page. `pointerWithin` keeps
  the target under the pointer even when an empty column is very tall.

- `icons.tsx` holds the shared inline SVG icons and the logo. Icon-only buttons
  need an `aria-label`.
- Layout: the board fills the window. Five equal columns share the full width and
  scroll their own cards. If they do not fit at 200 px each, only the board scrolls
  sideways. Below 640 px of board width, columns stack and the page scrolls.
  Breakpoints are container queries, so an open chat sidebar counts.

## Board behavior

Keep column IDs and order stable when renaming. Each column's `cardIds` determines
display order. Each ID must occur exactly once across the columns and resolve
to a matching entry in the `cards` map. Additions and deletions update both.

`moveCard` returns updated columns. Dropping on a column appends the card.
Dropping on a card in another column inserts before it. Within a column, a
card moves to the target index. Keep these rules covered when changing drag behavior.

## Development and tests

Run from `frontend/` with npm and the checked-in lockfile.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install locked dependencies. |
| `npm run dev` | Start Next.js with `/api` proxied to FastAPI on port 8000. |
| `npm run lint` | Run ESLint with Next.js and TypeScript rules. |
| `npm run build` | Export the site to `out/`. Docker copies this directory into the FastAPI image. |
| `npm run test:unit` | Run Vitest in jsdom with Testing Library and jest-dom. |
| `npm run test:e2e` | Run Playwright in Chromium after `npm run build`. Install the browser with `npx playwright install chromium` if needed. |
| `npm run test:all` | Run the unit and browser suites in sequence. |

`src/lib/kanban.test.ts` covers movement. `src/components/KanbanBoard.test.tsx`
covers rendering, renaming, adding, editing, cancelling and removing.
`src/app/page.test.tsx` checks pending sessions and request failures.
`src/components/Workspace.test.tsx` checks loading, save order, rollback and expired sessions.
`tests/auth.spec.ts` covers sign-in, refresh, logout and retry in Chromium.
`tests/kanban.spec.ts` signs in through the API and checks the board, including pointer dragging.
It uses `column-${column.id}` and `card-${card.id}` test IDs. Playwright starts a
separate FastAPI instance on port 8001 with `backend/kanban.sqlite3.e2e`.
Set `PLAYWRIGHT_DOCKER=1` only with an isolated test container on port 8001.
The tests replace the board and run serially. Keep the main app on port 8000.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
