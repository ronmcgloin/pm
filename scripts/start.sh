#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
docker compose up --build --wait
echo "Kanban Studio is running at http://127.0.0.1:8000"
