# Development

## Stack
Backend Python 3.14 + FastAPI + Pydantic v2 + SQLAlchemy 2 + Alembic + pytest. Frontend React 19 +
TS + Vite + Tailwind v4 + React Query + i18next + Vitest + Playwright. Project-local `.venv`;
in-project Node `.tooling/node`. **Never system pip / never modify system Python.**

## Layout & conventions
See `docs/ARCHITECTURE.md`. Backend `app/api`→`services`→`models`. Keep module boundaries. Match
surrounding style. No dead UI; no fake production data; no secrets. No claiming complete without green
tests. Honest reporting of what was/wasn't run. No restricted ops without approval.

## Env
`.env` local; `.env.example` template; never commit secrets. 

## Backend
```bash
cd backend
../.venv/bin/python -m pytest -q                 # pytest
../.venv/bin/python tests/smoke_api.py           # 43-check smoke (fresh DB recommended)
../.venv/bin/alembic upgrade head                # migrations
../.venv/bin/uvicorn app.main:app --reload       # run
```
- Add model → migration (`alembic revision --autogenerate`); indexes/constraints; **no destructive**.
- Router → `require(Permission.X)`; `record_audit`; Pydantic schemas; service layer; tests.
- Agent changes respect permissions/allowlists/limits/approvals; untrusted-data isolation; labeled findings.
- **Fix openly**; don't silence errors; **leave checks failing if honest path blocked**; don't fake tests.

## Frontend
```bash
cd frontend
npm run dev ; npm run build ; npm test ; npm run e2e
```
- Components in `components/ui`; pages in `pages`; `api` axios; `useList`; React Query invalidate;
  `useAuth` permissions; i18n keys in `en`+`fa` (typed `TranslationShape`); RTL via `dir`; theme CSS
  vars; branding `Logo`; `sonner` toasts; a11y. Every button real. 

## Tests (required for critical workflows)
Backend: unit, API, DB, integration, **authorization**, **security**; incident lifecycle; vuln tracking;
agent execution; **human approval**; report generation. Frontend: component, UI workflow, API
integration, **Playwright** E2E; **language/theme switching**; **logo light/dark**; login + RBAC;
asset; alert; incident; agent; approval; report. Separate test DB; no production data. 

## Quality
No secrets in logs; `X-Request-Id`; structured logs; `429`; secure headers. No active scanning; no
restricted ops. No system changes. Don't claim tested unless run. 

## PostgreSQL (approval)
SQLite default; PG optional restricted. `scripts/setup-postgres.sh`. `docs/DATABASE.md`.
