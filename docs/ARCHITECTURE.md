# Architecture

## Style: Modular Monolith

Single deployable FastAPI backend + React SPA. Clear module boundaries so individual services can be
extracted to microservices later. No premature microservices/Docker/Redis/Celery/OpenSearch (resource
constrained hardware; not justified). See `docs/PHASE-0-ENVIRONMENT-AUDIT.md`.

```
Browser (React + TypeScript, RTL/LTR, light/dark)
   |  REST /api/v1  +  WebSocket /ws  +  Vite proxy
   v
FastAPI app  --- routers -> services -> repositories -> SQLAlchemy
   |               |                          |
   |               |                          +-- PostgreSQL 18 (prod) / SQLite (dev,test)
   |               +-- security: JWT, RBAC, audit, rate limiting
   |               +-- agents: orchestrator + 10 role agents, tool allowlists, approval gates,
   |                          prompt-injection isolation, untrusted-data separation
   |               +-- services: detection, hunting, SOAR, reports, dashboard, realtime
   |               +-- integrations: adapter interfaces for external SOC tools (no mandatory installs)
   +-- Alembic migrations (dialect-portable; PostgreSQL-compatible)
```

## Backend modules (`backend/app`)

| Module | Responsibility |
|---|---|
| `api/v1` | REST routers: auth, dashboard, users, access, audit, assets, vulnerabilities, events, alerts, incidents, threat_intel, detections, playbooks, approvals, agents, integrations, reports, search |
| `api/deps.py` | `get_current_user`, `require(Permission)`, `record_audit` |
| `api/crud.py` | pagination, filtering, sorting helpers |
| `core/config.py` | typed `pydantic-settings`, env `.env`, no hardcoded secrets |
| `core/security.py` | bcrypt, JWT (access/refresh), token fingerprint, password policy |
| `core/permissions.py` | `Permission`, `ROLE_MATRIX`, `HIGH_IMPACT_ACTIONS` |
| `core/logging.py`, `core/exceptions.py`, `core/pagination.py` | structured logging, error envelope, paging |
| `db/session.py`, `db/bootstrap.py` | engine, `Base`, `get_db`, schema + idempotent seeding |
| `models/` | identity (users/roles/permissions/org/tenant/audit/tokens), soc (assets, vulns, events, alerts, incidents, evidence, threat intel, detection, hunt), automation (agents, playbooks, runs, approvals, integrations, reports) |
| `schemas/` | Pydantic v2 request/response; validation at boundaries |
| `services/` | `detection`, `hunting`, `playbooks`, `approvals`, `reports`, `dashboard`, `realtime` |
| `agents/` | `catalog` (10 roles), `engine`, `providers` (rules + OpenAI-compatible, opt-in) |
| `integrations/` | adapter interface + registry; no mandatory external services |
| `security/` | security helpers |

## Frontend (`frontend/src`)

React 19 + TypeScript + Vite. `app/`, `components/` (layout/ui/charts), `layouts/`, `pages/`,
`features/`, `services/` (axios `api`, typed `types`), `hooks/`, `i18n/` (en/fa, RTL/LTR),
`contexts/` (`AppContext`: auth + preferences), `themes/`, `styles/`, `lib/`. Tailwind CSS v4 design
system driven by CSS variables (light/dark); official branding in `public/branding`.

## Data model (PostgreSQL)

Tenancy-ready `organizations` + `organization_id`. Identity: `users`, `roles`, `permissions`,
`user_roles`, `role_permissions`, `refresh_tokens`, `api_tokens`, `audit_log`. SOC: `assets`,
`asset_history`, `vulnerabilities`, `asset_vulnerabilities`, `events`, `log_sources`, `alerts`,
`incidents`, `incident_timeline`, `evidence`, `threat_indicators`, `detection_rules`, `hunt_queries`.
Automation: `agent_definitions`, `agent_tasks`, `playbooks`, `playbook_runs`, `approval_requests`,
`integrations`, `reports`. Indexes on FKs + hot filters; constraints; retention policy fields.
See `docs/DATABASE.md` + `backend/migrations`.

## Realtime

`GET /api/v1/...` polling + WebSocket `/ws` (JWT). `services/realtime.py` broadcasts. Frontend
`useRealtime` invalidates queries. SSE-style updates supported; no hard requirement.

## Trust boundaries & AI security

- **Data != instructions.** All logs/files/emails/alerts/web/threat-feeds are untrusted.
- Prompt injection cannot override system policy, agent role, or permissions.
- Findings labeled `confirmed/probable/suspicious/hypothesis`; evidence + source references required.
- Explainability/traceability for AI recommendations; no unverified suspicion presented as confirmed incident.
- Agents analyze/recommend/prepare; **never independently execute restricted actions**; human approval
  for high-impact; SOC Manager cannot bypass per-agent permissions.
- No sensitive org data to external AI unless `AI_ALLOW_EXTERNAL_DATA=true` + key; default offline `rules`.

## Resource consciousness

No mandatory Docker/Redis/OpenSearch/local LLM. Async where appropriate. Lightweight on ~14 GiB RAM,
2 GB GPU (unused). Verified hardware differs from prompt assumptions; see Phase 0.
