# Kanban Studio

Start Docker with Linux containers and Docker Compose. Run these commands from the project root.

| Platform | Start | Stop |
| --- | --- | --- |
| Windows PowerShell | `powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/start.ps1` | `powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/stop.ps1` |
| macOS or Linux | `sh scripts/start.sh` | `sh scripts/stop.sh` |

Open [Kanban Studio](http://127.0.0.1:8000) and sign in with `user` and `password`.
Edits save automatically. Press Enter or leave a column title to save a rename.
Once the header says **Saved**, changes persist across refreshes, logout and container restarts.
Keep the `kanban-data` Docker volume to retain your board.

For the optional [OpenRouter check](backend/AGENTS.md), set `OPENROUTER_API_KEY` in the root `.env` before starting Docker Compose.
