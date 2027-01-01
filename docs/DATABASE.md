# SQLite board storage

After sign-in, the frontend reads the saved board from FastAPI. It submits
completed edits in order, using the revision returned by the previous save.
If a save fails, the frontend discards queued edits and restores the last
confirmed board. A revision conflict triggers a fresh read from the server.

Store each user's board as one JSON document in SQLite. The app loads and
saves the whole board, so one write can update card content and order together.
Keep passwords, session tokens and chat history out of SQLite.

## Tables

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id       INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS boards (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id),
    board_json TEXT NOT NULL CHECK (json_valid(board_json)),
    revision   INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
);
```

`users.id` is the stable owner ID. Using it as the primary key of `boards`
allows at most one board per user. The first successful login creates both
rows in one transaction. The revision counts saved versions so a delayed AI
response or a second browser tab cannot overwrite a newer edit.

## Board JSON

[board.example.json](board.example.json) contains the five columns and eight
cards from [the frontend fixture](../frontend/src/lib/kanban.ts). It shows
the full value of `board_json`. Ownership and revision stay outside this value.

SQLite checks JSON syntax. FastAPI validates the complete `BoardData` structure
before saving the initial board or any replacement.

- `columns` contains exactly five objects, in this order. Their IDs stay fixed
  when a user renames a column.

  | ID | Initial title |
  | --- | --- |
  | `col-backlog` | Backlog |
  | `col-discovery` | Discovery |
  | `col-progress` | In Progress |
  | `col-review` | Review |
  | `col-done` | Done |

- Each column has an `id`, a `title` and a `cardIds` array. Array order sets
  display order. Empty columns use `[]`.
- `cards` maps each card ID to an object with string fields `id`, `title` and
  `details`. Each key matches the card's ID. IDs must be nonblank and distinct
  from column IDs. Details may be empty. Card and column titles must contain
  text after trimming.
- Each card appears exactly once across all `cardIds` arrays. Reject missing,
  duplicate or unreferenced cards. Moving a card changes its position in the
  arrays. Editing its text preserves its ID. Deleting it removes both entries.

## First use and restart

1. Compose mounts the named volume `kanban-data` at `/data`. The container's
   `nobody` user can write the database and journal there. FastAPI opens
   `/data/kanban.sqlite3` on startup and creates missing tables. Python's
   `sqlite3` enables foreign keys on each connection.
2. After checking the fixed credentials, insert the username if absent, look
   up its ID and insert the example board only if that ID has no board.
   Use targeted `ON CONFLICT ... DO NOTHING` clauses. An existing board with
   zero cards is still a saved board.
3. A future second user gets a different ID and a separate copy of the initial
   board. The MVP continues to accept only `user` and `password`.
4. On restart, reopen the same file. The existing stop script preserves the
   named volume. Sessions end on restart, and the next login loads the saved
   board. Removing the volume deletes the data.

## Reads and writes

Both board routes use `Depends(require_user)` and resolve the session username
to `users.id`. Return HTTP 401 for a missing or invalid session. Never accept
an owner ID from the request or the AI.

- `GET /api/board` returns the decoded board and its revision as separate
  fields, `board` and `revision`. A new board starts at revision 1.
- `PUT /api/board` accepts those same fields. Validate the complete replacement
  first. Return HTTP 422 for invalid input. Bind the serialized board, the
  session owner's ID and the revision read by the client to this update.

```sql
UPDATE boards
SET board_json = ?, revision = revision + 1
WHERE user_id = ? AND revision = ?
RETURNING revision;
```

Commit once and return the saved board with the new revision. If no row
matches, return HTTP 409 and reload the latest board before trying another
edit. Roll back failed writes. A failed save must leave the old board intact.

For chat, read the board and revision before calling the model. Keep the
database transaction closed during the call. Apply the proposed operations
to a copy and use the same validation and update once for the whole batch.
A reply without changes leaves the revision unchanged.
