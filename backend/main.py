import mimetypes
from contextlib import asynccontextmanager
from pathlib import Path
from secrets import token_urlsafe

from fastapi import Cookie, Depends, FastAPI, HTTPException, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import chat
import database
from openrouter import OpenRouterError
from board import BoardSnapshot


@asynccontextmanager
async def lifespan(app: FastAPI):
    database.initialize()
    yield


app = FastAPI(lifespan=lifespan)
frontend = Path(__file__).resolve().parents[1] / "frontend" / "out"
sessions: dict[str, str] = {}


class Credentials(BaseModel):
    username: str
    password: str


def session_user(session: str | None = Cookie(None)) -> str | None:
    return sessions.get(session) if session else None


def require_user(username: str | None = Depends(session_user)) -> str:
    if username is None:
        raise HTTPException(status_code=401, detail="Sign in required")
    return username


@app.post("/api/login")
def login(credentials: Credentials, response: Response, session: str | None = Cookie(None)):
    if credentials.username != "user" or credentials.password != "password":
        raise HTTPException(status_code=401, detail="Invalid username or password")

    database.ensure_user(credentials.username)
    if session:
        sessions.pop(session, None)
    token = token_urlsafe(32)
    sessions[token] = credentials.username
    response.set_cookie("session", token, httponly=True, samesite="strict", path="/api")
    return {"username": credentials.username}


@app.get("/api/session")
def session_status(response: Response, username: str | None = Depends(session_user)):
    response.headers["Cache-Control"] = "no-store"
    return {"username": username}


@app.post("/api/logout", status_code=204)
def logout(response: Response, session: str | None = Cookie(None)) -> None:
    if session:
        sessions.pop(session, None)
    response.delete_cookie("session", path="/api", httponly=True, samesite="strict")


@app.get("/api/board")
def get_board(response: Response, username: str = Depends(require_user)) -> BoardSnapshot:
    response.headers["Cache-Control"] = "no-store"
    return database.read_board(username)


@app.put("/api/board")
def put_board(snapshot: BoardSnapshot, username: str = Depends(require_user)) -> BoardSnapshot:
    saved = database.save_board(username, snapshot)
    if saved is None:
        raise HTTPException(status_code=409, detail="Board changed. Reload before saving.")
    return saved


@app.post("/api/chat")
def send_message(request: chat.ChatRequest, username: str = Depends(require_user)) -> chat.ChatResponse:
    snapshot = database.read_board(username)
    if request.revision != snapshot.revision:
        raise HTTPException(status_code=409, detail="Board changed. Retry with the latest board.")
    try:
        proposal = chat.propose(snapshot.board, request)
        if not proposal.operations:
            return chat.ChatResponse(reply=proposal.reply, snapshot=None)
        snapshot.board = chat.apply_changes(snapshot.board, proposal)
    except OpenRouterError:
        raise HTTPException(status_code=503, detail="AI chat is unavailable. Please try again.") from None
    except (ValueError, KeyError):
        raise HTTPException(status_code=502, detail="Invalid AI response. No changes saved.") from None

    saved = put_board(snapshot, username)
    return chat.ChatResponse(reply=proposal.reply, snapshot=saved)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"message": "Hello, world!"}


@app.get("/", include_in_schema=False)
@app.get("/index.html", include_in_schema=False)
def home() -> FileResponse:
    # Always load the entry point for the current build and its hashed assets.
    return FileResponse(frontend / "index.html", headers={"Cache-Control": "no-store"})


# Keep the static mount last so API routes take precedence.
mimetypes.add_type("font/woff2", ".woff2")
app.mount("/", StaticFiles(directory=frontend, check_dir=False), name="frontend")
