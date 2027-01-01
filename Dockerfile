FROM node:26-slim AS frontend
WORKDIR /frontend
ENV NEXT_TELEMETRY_DISABLED=1
COPY frontend/package*.json ./
RUN --mount=type=secret,id=build_ca,target=/etc/ssl/certs/ca-certificates.crt \
    NODE_USE_SYSTEM_CA=1 npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.15-slim
COPY --from=astral/uv:0.14.0 /uv /usr/local/bin/uv

WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN --mount=type=secret,id=build_ca,target=/etc/ssl/certs/ca-certificates.crt \
    uv sync --tls-ca-store system --locked --no-dev --no-cache

ENV KANBAN_DB_PATH=/data/kanban.sqlite3
RUN mkdir /data && chown nobody:nogroup /data
COPY backend/main.py backend/board.py backend/database.py backend/openrouter.py backend/chat.py ./
COPY docs/board.example.json /app/docs/board.example.json
COPY --from=frontend /frontend/out /app/frontend/out
USER nobody
EXPOSE 8000
CMD [".venv/bin/uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
