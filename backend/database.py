import os
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path

from board import BoardData, BoardSnapshot

DB_PATH = Path(os.environ.get("KANBAN_DB_PATH", Path(__file__).with_name("kanban.sqlite3")))
EXAMPLE = Path(__file__).resolve().parents[1] / "docs" / "board.example.json"
INITIAL_BOARD = BoardData.model_validate_json(EXAMPLE.read_bytes()).model_dump_json()


@contextmanager
def connect():
    with closing(sqlite3.connect(DB_PATH)) as db, db:
        db.execute("PRAGMA foreign_keys = ON")
        yield db


def initialize() -> None:
    with connect() as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id       INTEGER PRIMARY KEY,
                username TEXT NOT NULL UNIQUE
            );

            CREATE TABLE IF NOT EXISTS boards (
                user_id    INTEGER PRIMARY KEY REFERENCES users(id),
                board_json TEXT NOT NULL CHECK (json_valid(board_json)),
                revision   INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
            );
        """)


def ensure_user(username: str) -> None:
    with connect() as db:
        db.execute(
            "INSERT INTO users(username) VALUES (?) ON CONFLICT(username) DO NOTHING",
            (username,),
        )
        db.execute(
            """INSERT INTO boards(user_id, board_json)
               SELECT id, ? FROM users WHERE username = ?
               ON CONFLICT(user_id) DO NOTHING""",
            (INITIAL_BOARD, username),
        )


def read_board(username: str) -> BoardSnapshot:
    with connect() as db:
        data, revision = db.execute(
            """SELECT board_json, revision FROM boards
               JOIN users ON users.id = boards.user_id WHERE username = ?""",
            (username,),
        ).fetchone()
    return BoardSnapshot(board=BoardData.model_validate_json(data), revision=revision)


def save_board(username: str, snapshot: BoardSnapshot) -> BoardSnapshot | None:
    with connect() as db:
        row = db.execute(
            """UPDATE boards SET board_json = ?, revision = revision + 1
               WHERE user_id = (SELECT id FROM users WHERE username = ?)
                 AND revision = ?
               RETURNING revision""",
            (snapshot.board.model_dump_json(), username, snapshot.revision),
        ).fetchone()
    if row is None:
        return None
    return BoardSnapshot(board=snapshot.board, revision=row[0])
