# AI SOC Platform

Professional, production-oriented **AI-powered Security Operations Center (SOC)** platform.
Modular monolith, secure by default, **Persian (RTL) + English (LTR)**, **light + dark**,
official branding integrated, controlled multi-agent AI with human-in-the-loop approvals.

- **Backend:** Python 3.14 + FastAPI + Pydantic + SQLAlchemy + Alembic + **PostgreSQL** (SQLite supported for isolated dev/tests)
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS + React Query + i18next + Recharts
- **AI:** provider-agnostic abstraction; offline **rules** engine by default; external API models **opt-in**; no mandatory local LLM
- **Security:** JWT auth, RBAC, bcrypt, audit log, rate limiting, input validation, secret-safe config, human approval for high-impact actions
- **Realtime:** WebSocket (`/ws`) + SSE-style updates; `/api/v1` REST

> **PostgreSQL note.** The platform is PostgreSQL-first. On this machine PostgreSQL is **not installed**;
> the app runs locally on SQLite for development/tests, and Alembic migrations are PostgreSQL-compatible.
> Installing PostgreSQL and creating `ai_soc_platform` / `ai_soc_app` is a **restricted operation requiring
> explicit user approval**. See `scripts/setup-postgres.sh` and `docs/DATABASE.md`. Nothing in this repo
> installs system packages or modifies system configuration.

---

## 1. Requirements

| Component | Version (verified) |
|---|---|
| OS | Ubuntu 26.04.1 LTS (kernel 7.0.0) — no system changes needed |
| Python | **3.14.4** system Python (never modified; project-local `.venv`) |
| Node.js | **22.20.0 LTS** in-project at `.tooling/node` (no system install) |
| PostgreSQL | **18** recommended (pending approval to install); SQLite fallback |
| GPU | not required; local LLM excluded on this hardware |

No Docker required. No system package installs required for the verified local run.

## 2. Project layout

```
ai-soc-platform/
├── backend/
│   ├── app/
│   │   ├── api/                 # FastAPI routers (v1), deps, serializers
│   │   ├── core/                # config, security, permissions, logging, exceptions
│   │   ├── db/                  # session, bootstrap, migrations base
│   │   ├── models/              # SQLAlchemy models
│   │   ├── schemas/             # Pydantic schemas
│   │   ├── services/            # business logic, reports, detection, hunting, SOAR
│   │   ├── agents/              # multi-agent engine, catalog, providers
│   │   ├── integrations/        # external tool adapters
│   │   ├── security/            # security helpers
│   │   └── workers/             # background work
│   ├── migrations/              # Alembic (env.py + versions)
│   ├── tests/                   # pytest + standalone smoke
│   └── requirements.txt
├── frontend/
│   ├── src/ (app, components, layouts, pages, features, services, hooks, i18n, themes, contexts, lib, test)
│   └── public/branding/         # official logo + derived variants (original untouched)
├── configs/ docs/ scripts/ data/ logs/ reports/ tests/
├── .env.example  .gitignore  README.md
```

## 3. Quick start (verified, no system changes)

```bash
cd ~/AI-Projects/ai-soc-platform

# Python env already exists; pip packages already pinned in .venv.
# Node 22 already vendored in .tooling/node.

# Backend (SQLite zero-setup default; reads project-local .env, secrets never printed)
export PATH="$PWD/.venv/bin:$PWD/.tooling/node/bin:$PATH"
bash scripts/dev.sh run            # http://127.0.0.1:8000  (API /api/v1, docs /api/docs)

# Frontend (second terminal)
bash scripts/dev.sh frontend       # http://localhost:5173
```

First run auto-creates schema + seeds system roles/permissions, **10 agents**, **16 integrations**,
**4 detection-rule packs**, **4 playbooks**, and a bootstrap admin (see `.env.example`; **change the
bootstrap password immediately after first login**). No secrets are written to source or logs.

### Useful commands

```bash
bash scripts/dev.sh migrate        # alembic upgrade head
bash scripts/dev.sh test-backend   # pytest
bash scripts/dev.sh test-frontend  # vitest
bash scripts/dev.sh smoke          # 43-check end-to-end smoke test
bash scripts/dev.sh build          # production frontend build
```

### Switch to PostgreSQL (requires explicit approval; nothing runs it automatically)

1. Approval to install system PostgreSQL 18 + create `ai_soc_platform` / `ai_soc_app`.
2. `bash scripts/setup-postgres.sh` (interactive `sudo`, idempotent, never drops/overwrites).
3. Set `DATABASE_URL=postgresql+psycopg://ai_soc_app:<password>@localhost:5432/ai_soc_platform` in `.env`.
4. `bash scripts/dev.sh migrate`.

See `docs/DATABASE.md`. **The app never overwrites an existing database/schema.**

## 4. Configuration & secrets

- `.env.example` (committed) lists every variable; **`.env` is git-ignored and never printed.**
- No secrets in source/docs/logs. `SECRET_KEY` auto-generates if unset; external AI key empty by default.
- **AI safety:** `AI_PROVIDER=rules` (offline) default; `AI_ALLOW_EXTERNAL_DATA=false` default — **no
  organizational data is sent to any external provider** unless an administrator explicitly enables it.
- Restricted operations (scanning, isolation, blocking, account disable, policy change, destructive
  remediation, external data transfer) require **human approval**; see `docs/SECURITY.md`.

## 5. GUI

Fully functional React SPA; every operational action calls the real backend. Required pages:
SOC Dashboard, Asset Discovery/Management, Vulnerability Management, SIEM & Logs, Events & Alerts,
Incident Management, Threat Intelligence, Threat Hunting, Network Security Monitoring, SOAR & Security
Automation, AI Agents & Activity, DFIR & Investigation, Reports & Compliance, Integrations & System
Health, Users/Roles/Permissions/Settings, Audit, About, plus Login. Search/filter/sort/pagination,
forms + validation, loading/empty/success/error states, realtime, accessible controls, responsive,
**Persian RTL + English LTR**, **light + dark**, official logo in all required locations. See `docs/USER-GUIDE.md`.

## 6. Branding

Official logo preserved unmodified at `frontend/public/branding/logo-original.jpg`; derived transparent
light/dark/compact/favicon variants generated by `scripts/prepare_branding.py` (Pillow) into
`frontend/public/branding/`. Logo in login, sidebar/header, dashboard, About, PDF report headers, favicon.
Navy-blue + gold palette; appropriate variant per theme. See `docs/BRANDING.md`.

## 7. Security summary

JWT access + rotating refresh tokens; bcrypt; RBAC (`admin`, `soc_manager`, `analyst`, `responder`,
`viewer`); least privilege; per-route permission; immutable audit log; rate limiting; secure headers;
input validation; secret-safe integration config; secure evidence SHA-256 + chain of custody; **prompt-
injection isolation** (untrusted data separated from instructions); agents cannot override policy or
execute restricted actions; **high-impact actions always require human approval**. See `docs/SECURITY.md`.

## 8. AI multi-agent engine

10 controlled roles (SOC Manager, Log Analysis, Threat Detection, Threat Intelligence, Vulnerability
Analysis, Incident Response, Threat Hunting, DFIR, Network Security, Reporting). Each has explicit
input/output schema, tool allowlist, runtime/token limits, audit + traceable task history, error
handling; SOC Manager cannot bypass permissions; findings labeled `confirmed/probable/suspicious/
hypothesis`; human approval for sensitive actions. See `docs/AGENTS.md`.

## 9. Documentation

`docs/`: ARCHITECTURE, INSTALLATION, CONFIGURATION, DATABASE, API, SECURITY, AGENTS, INTEGRATIONS,
USER-GUIDE, DEVELOPMENT, DEPLOYMENT, TROUBLESHOOTING, CHANGELOG, KNOWN-LIMITATIONS, BRANDING,
PHASE-0-ENVIRONMENT-AUDIT. Interactive API docs at `/api/docs` (OpenAPI `/api/openapi.json`).

## 10. Testing

Backend: `pytest` (13 core tests) + 43-check smoke. Frontend: Vitest (logo/i18n/branding) + Playwright
E2E scaffold. **Do not claim completeness without a green run.** See `docs/DEVELOPMENT.md`.

## 11. Compliance honesty

Supports **evidence collection** for compliance programs. Does **not** claim certification or compliance.
No Iranian/APAA-specific internal APIs/protocols are invented; requirements must be verified or
user-supplied. See `docs/KNOWN-LIMITATIONS.md`.
