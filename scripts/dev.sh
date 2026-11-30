#!/usr/bin/env bash
# Project-local development helper. Does NOT require sudo and changes nothing
# outside the project directory. PostgreSQL setup is separate (setup-postgres.sh).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV="$ROOT/.venv"
NODE="$ROOT/.tooling/node/bin"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

export PATH="$VENV/bin:$NODE:$PATH"

cmd="${1:-help}"

case "$cmd" in
  migrate)
    cd "$BACKEND" && alembic upgrade head
    ;;
  seed)
    cd "$BACKEND" && python -m app.db.bootstrap 2>/dev/null || python -c "from app.db.bootstrap import bootstrap; bootstrap()"
    ;;
  run|serve)
    cd "$BACKEND" && uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
    ;;
  frontend)
    cd "$FRONTEND" && npm run dev
    ;;
  test-backend)
    cd "$BACKEND" && python -m pytest -q
    ;;
  test-frontend)
    cd "$FRONTEND" && npm test
    ;;
  smoke)
    cd "$BACKEND" && python tests/smoke_api.py
    ;;
  build)
    cd "$FRONTEND" && npm run build
    ;;
  *)
    echo "Usage: bash scripts/dev.sh {migrate|seed|run|frontend|test-backend|test-frontend|smoke|build}"
    ;;
esac
