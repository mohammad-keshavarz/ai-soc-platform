# Configuration

Typed `pydantic-settings`. Every value can be set via environment or project-root `.env`.
**`.env` is git-ignored; `.env.example` is the committed template; no real secrets in source/docs/logs.**
Nothing is hard-coded. See `backend/app/core/config.py`.

## Core

| Variable | Default | Purpose |
|---|---|---|
| `APP_NAME` | `AI SOC Platform` | product name |
| `ENVIRONMENT` | `development` | `development`/`test`/`production` |
| `API_PREFIX` | `/api/v1` | API base |
| `DEBUG` | `false` | debug |
| `DATABASE_URL` | `sqlite:///./data/ai_soc.db` | SQLAlchemy URL; `postgresql+psycopg://...` for PG |
| `DATABASE_ECHO` | `false` | SQL echo (avoid in prod; may log data) |

## Security

| Variable | Default | Purpose |
|---|---|---|
| `SECRET_KEY` | auto-generated | JWT HMAC secret; **set long random in prod; never committed** |
| `ACCESS_TOKEN_TTL_MINUTES` | `30` | JWT access TTL |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | refresh TTL; rotated; revocable |
| `JWT_ALGORITHM` | `HS256` | JWT alg |
| `PASSWORD_MIN_LENGTH` | `10` | password policy |
| `CORS_ORIGINS` | localhost dev | comma-separated; **not `*` in prod** |
| `RATE_LIMIT_PER_MINUTE` | `240` | per-client+path rate limit |
| `LOGIN_RATE_LIMIT_PER_MINUTE` | `10` | login rate limit |
| `BOOTSTRAP_ADMIN_EMAIL` / `_PASSWORD` / `_NAME` | `admin@ai-soc.local` / placeholder | first-run admin only; **change password immediately**; only used when user table empty |

## AI provider (trust boundary)

| Variable | Default | Purpose |
|---|---|---|
| `AI_PROVIDER` | `rules` | `rules` (offline, no external data) or `openai` (OpenAI-compatible) |
| `AI_BASE_URL` | OpenAI | provider base |
| `AI_API_KEY` | empty | **secret; never logged**; required for `openai` |
| `AI_MODEL` | `gpt-4o-mini` | model name |
| `AI_TIMEOUT_SECONDS` | `45` | per-call timeout |
| `AI_MAX_OUTPUT_TOKENS` | `900` | output cap |
| `AI_ALLOW_EXTERNAL_DATA` | `false` | **must be explicitly `true` before any org data is sent externally** |

**Local LLM not required.** Default `rules` engine is fully functional offline. No sensitive data
leaves the boundary unless `AI_PROVIDER=openai` **and** `AI_ALLOW_EXTERNAL_DATA=true` **and** a key.

## Retention

| Variable | Default | Purpose |
|---|---|---|
| `EVENT_RETENTION_DAYS` | `90` | event retention policy |
| `AUDIT_RETENTION_DAYS` | `365` | audit retention policy |

## Demo

`ENABLE_DEMO_DATA=false` default; demo data only in isolated dev/test, **never presented as real
production telemetry**.

## Frontend

Vite env `VITE_*`; API base `/api/v1` with Vite proxy to backend `127.0.0.1:8000`; `/ws` proxied.
No secrets in frontend. Theme/locale persisted in `localStorage`; synced to user prefs.
