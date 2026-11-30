# Phase 0 — Environment Audit

**Date:** 2026-11-29
**Scope:** Read-only inspection. No system packages installed, no system configuration changed.
**Auditor:** Autonomous engineering agent

---

## 1. Operating System

| Item | Observed value |
|---|---|
| Distribution | Ubuntu 26.04.1 LTS (Resolute Raccoon) |
| Kernel | 7.0.0-44-generic |
| Architecture | x86_64 |
| CPU | 8 logical cores |
| Timezone | Asia/Tehran (+0330) |
| Hostname | `admin` |

## 2. Hardware Resources

| Item | Observed | Prompt assumed | Verdict |
|---|---|---|---|
| RAM | 14 GiB total (11 GiB available) | 16 GB | Close enough; ~11 GiB usable |
| Swap | 7.6 GiB | — | Present, healthy |
| Disk `/` | 94 G total, 72 G free | — | Sufficient |
| Disk `/home` | 150 G total, 137 G free | — | Sufficient |
| GPU | **NVIDIA GeForce MX330, 2048 MiB** | RTX 3050, 6 GB | **Mismatch** |

**Risk:** The GPU is an entry-level MX330 with 2 GB VRAM, not an RTX 3050 with 6 GB.
A local LLM of useful quality cannot be hosted on 2 GB VRAM. **Local LLM is therefore
excluded from the MVP.** The AI layer will use a provider abstraction with external
API models (opt-in, key-based) and deterministic/rule-based fallbacks so the platform
is fully functional without any LLM at all.

## 3. Toolchain

| Tool | Status | Notes |
|---|---|---|
| Python 3.14.4 | ✅ `/usr/bin/python3.14` | System Python, unmodified |
| `ensurepip` / `venv` | ❌ Missing | `python3.14-venv` package not installed |
| pip | ❌ Not present system-wide | — |
| Node.js / npm | ❌ Not installed | — |
| PostgreSQL | ❌ Not installed | No server, no client, no service unit |
| Git | ✅ 2.53.0 | — |
| gcc / build-essential | ❌ Not installed | Not required if binary wheels exist |
| Docker | ❌ Not installed | Will **not** be made mandatory |
| Google Chrome | ✅ 158 | Usable for Playwright E2E |
| Firefox | ✅ 161 | — |
| ImageMagick | ❌ | Not needed (Pillow available) |
| Pillow (PIL) 12.1.1 | ✅ system Python | Used for logo processing |
| `sudo` | Password-protected | No passwordless escalation |

### 3.1 Resolved without system changes

Because `sudo` is not available non-interactively, the following were solved
**inside the project directory**, with zero system modification:

- **Python environment:** `.venv` created with `--without-pip`, then `pip` bootstrapped
  via the official `get-pip.py`. Result: `.venv` with pip 26.3 on Python 3.14.4.
- **Node.js:** official Node.js 22.20.0 LTS linux-x64 tarball extracted to
  `.tooling/node/`. `node` and `npm` run from there; nothing installed system-wide.

Both are reversible by deleting a project folder.

## 4. Backend Dependency Validation

The complete core backend stack was installed into `.venv` and **verified importable
on Python 3.14** (cp314 wheels exist for all compiled packages):

| Package | Version | Purpose |
|---|---|---|
| fastapi | 0.165.0 | REST API framework |
| starlette | 1.10.0 | ASGI toolkit (FastAPI dependency) |
| uvicorn | 0.55.0 | ASGI server |
| pydantic | 2.14.4 | Validation / schemas |
| pydantic-settings | 2.16.3 | Typed configuration |
| SQLAlchemy | 2.1.9 | ORM |
| Alembic | 1.20.1 | Migrations |
| psycopg[binary] | 3.3.9 | PostgreSQL driver |
| bcrypt | 5.0.0 | Password hashing (verified working) |
| python-jose[cryptography] | 3.5.0 | JWT |
| python-multipart | 0.0.34 | Form uploads |
| email-validator | 2.4.0 | Email validation |
| httpx | 0.29.0 | Test client / outbound |
| pytest / pytest-asyncio | 9.2.0 / 1.5.0 | Testing |
| websockets / uvloop | 17.4 / 0.23.0 | WebSocket + performance |

**Decision:** `passlib` is deliberately **not** used (unmaintained and historically
incompatible with modern `bcrypt`). Password hashing uses `bcrypt` directly.

## 5. Database Status

- No PostgreSQL server, client binaries, data directory, or service unit exist.
- The target database `ai_soc_platform` and role `ai_soc_app` therefore **do not exist**
  — there is no risk of overwriting existing data.
- `apt` offers `postgresql 18+290ubuntu1` (server) if installation is approved.

## 6. Official Branding Asset

Located at `/home/falcon/Downloads/arm- final.png.jpeg`:

- 1370 × 1148 JPEG, white background.
- Navy shield + gold sunburst, circuit nodes, padlock, Persian wordmark
  «مرکز آیا دانشگاه پیام نور» and subtitle «مرکز تحصیلات تکمیلی».
- **Copied** (original untouched) to `frontend/public/branding/logo-original.jpg`.
- Transparent / light / dark / compact / favicon variants to be derived with Pillow.

## 7. Risks and Constraints

| # | Risk | Severity | Mitigation |
|---|---|---|---|
| R1 | No PostgreSQL → no production DB | **High** | Request approval to install; meanwhile develop on SQLAlchemy with SQLite test fallback |
| R2 | GPU too small for local LLM | Medium | Provider-agnostic AI layer; rules-first; external API opt-in |
| R3 | RAM 14 GiB, no Docker | Medium | Modular monolith, no Redis/Celery/OpenSearch in MVP |
| R4 | Python 3.14 is very new | Low | All core wheels verified present |
| R5 | No build tools (gcc) | Low | Avoid source-only packages; psycopg binary wheel used |
| R6 | `sudo` requires password | Low | Project-local tooling where possible; approval needed for system installs |

## 8. Architecture Recommendation

**Modular monolith**, single deployable backend + React SPA:

```
Browser (React+TS, Vite, RTL/LTR, light/dark)
        │  REST /api/v1 + WebSocket /ws
        ▼
FastAPI app  ── routers → services → repositories → SQLAlchemy
        │                         │
        │                         └── PostgreSQL (prod) / SQLite (tests)
        ├── security: JWT, RBAC, audit log, rate limiting
        ├── agents: orchestrator + 10 role agents, tool allowlists,
        │           approval gates, prompt-injection isolation
        └── integrations: adapter interfaces (Wazuh, MISP, etc.)
```

**Why not microservices / Docker / Redis / OpenSearch now:** 14 GiB RAM and a 2 GB
GPU cannot host that footprint comfortably, and none of it is required to satisfy
the product requirements. Module boundaries are kept clean so extraction remains
possible later.

## 9. Dependency Plan

- **Backend:** the validated table in §4, pinned in `backend/requirements.txt`.
- **Frontend:** React 19 + TypeScript + Vite, React Router, TanStack Query,
  Recharts, i18next, Tailwind CSS, Zod, Vitest, Playwright.
- **Database:** PostgreSQL 18 (pending approval); SQLite for isolated test runs.
- **No mandatory** Docker, Redis, Celery, OpenSearch, or local LLM.

## 10. Security and Permission Plan

- Argon2/bcrypt password hashing, short-lived JWT access tokens + refresh tokens.
- RBAC: `admin`, `soc_manager`, `analyst`, `responder`, `viewer` with granular
  permissions checked per route.
- Every mutating action and every agent action writes to an immutable audit table.
- High-impact actions (isolate host, block IP, disable account, delete evidence,
  change policy) are modelled as **approval requests** that a human must approve.
- All ingested telemetry is treated as untrusted data; agent prompts separate
  instructions from data and never let data alter policy.
- Secrets only via `.env` (git-ignored) with `.env.example` committed.

## 11. Phased Plan

| Phase | Content | Status |
|---|---|---|
| 0 | Environment audit | ✅ complete |
| 1 | Foundation: structure, config, logging, health, docs | in progress |
| 2 | DB models, Alembic, auth, RBAC, audit | planned |
| 3 | GUI shell, branding, themes, i18n, dashboard | planned |
| 4 | Assets, events, logs, alerts | planned |
| 5 | Vulnerabilities, threat intel | planned |
| 6 | SIEM detection, hunting | planned |
| 7 | Incidents, SOAR, approvals | planned |
| 8 | Multi-agent AI | planned |
| 9 | External integrations | planned |
| 10 | DFIR, reporting, compliance | planned |
| 11 | Hardening, E2E, acceptance | planned |

## 12. Operations Requiring Explicit Approval

1. **Install PostgreSQL 18** (`sudo apt install postgresql`) and create the
   `ai_soc_platform` database + `ai_soc_app` role. Needed for the production
   database. No existing database is at risk.
2. *(Optional)* Install `python3.14-venv` / `nodejs` system-wide — **not required**,
   already worked around inside the project.

No other restricted operation is currently planned.
