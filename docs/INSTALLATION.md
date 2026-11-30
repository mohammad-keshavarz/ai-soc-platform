# Installation

No system package installs are required for the verified local run. Nothing here modifies system
Python, the kernel, GPU/NVIDIA, NetworkManager, firewall, systemd, or existing services, and nothing
opens network ports outside a local dev server you start. All project files stay inside the project.

## Prerequisites (verified)

- Ubuntu 26.04.1 LTS, x86_64, kernel 7.0.0.
- System Python 3.14.4 at `/usr/bin/python3` (never modified). `python3 -m venv` available.
- Project-local Node.js 22.20.0 LTS in `.tooling/node` (already vendored; `npm` in `node_modules`).
- Git. **No Docker.** No `sudo` required for the local run.
- Optional (restricted, needs explicit approval + interactive sudo): **PostgreSQL 18**.

## Project-local environment

```bash
cd ~/AI-Projects/ai-soc-platform
export PATH="$PWD/.venv/bin:$PWD/.tooling/node/bin:$PATH"
```

`.venv` already exists (pip 26.3). To recreate safely (never overwrites unrelated files):

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt   # project-local only
cd frontend && npm ci                                          # project-local node_modules
```

## Configure

```bash
cp .env.example .env     # then edit .env; NEVER commit .env; secrets never printed
```

Set a long random `SECRET_KEY`. `.env` is git-ignored. **Bootstrap admin password must be changed
immediately after first login.** Default `DATABASE_URL` is SQLite inside `data/`. Never create or
overwrite an existing database. See `docs/CONFIGURATION.md`.

## Run (SQLite zero-setup)

```bash
bash scripts/dev.sh run        # backend 127.0.0.1:8000
bash scripts/dev.sh frontend   # frontend localhost:5173
```

## Run on PostgreSQL (restricted; explicit approval required)

1. **Approval:** installing system `postgresql` + `postgresql-contrib` (apt) is a restricted system
   operation; creating `ai_soc_platform` + `ai_soc_app` role; starting the system `postgresql` service.
   The script **first checks** whether the role/db already exist and **never drops/overwrites**; if
   either exists it leaves it untouched. No system-wide PostgreSQL config is modified.
2. `bash scripts/setup-postgres.sh` (interactive `sudo`; reads a password for the new role; not run by me).
3. Set `DATABASE_URL=postgresql+psycopg://ai_soc_app:<password>@localhost:5432/ai_soc_platform` in `.env`.
4. `bash scripts/dev.sh migrate`.

## Migrations

```bash
bash scripts/dev.sh migrate    # alembic upgrade head   (never destructive; never overwrites existing schema)
```

See `docs/DATABASE.md`.

## Tests

```bash
bash scripts/dev.sh test-backend     # pytest
bash scripts/dev.sh test-frontend    # vitest
bash scripts/dev.sh smoke            # 43-check end-to-end smoke
bash scripts/dev.sh build            # production frontend build
```

## Safe alternative if system install isn't possible

Run on SQLite (no PostgreSQL). Schema is dialect-portable; no restricted operation needed. PostgreSQL
is recommended for production but the platform remains fully usable without it.
