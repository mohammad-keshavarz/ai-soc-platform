# Database

**PostgreSQL 18 is the primary relational database.** SQLAlchemy 2 + Alembic. Dialect-portable schema;
SQLite supported for isolated dev/tests. **Never destructive; never overwrites an existing DB/schema;
separate test DB; no system-wide PostgreSQL config changes.**

> On the audited machine PostgreSQL is **not installed**. The app runs on SQLite; Alembic migration
> `0001_initial` is PostgreSQL-compatible. Installing PostgreSQL + creating `ai_soc_platform` /
> `ai_soc_app` is **restricted and requires explicit user approval** (see `docs/INSTALLATION.md`).
> `scripts/setup-postgres.sh` checks existence first, is idempotent, never drops/overwrites.

## Connection

`DATABASE_URL`. PostgreSQL form:
`postgresql+psycopg://ai_soc_app:<password>@localhost:5432/ai_soc_platform`. Password comes from env,
never source. `psycopg[binary]` 3.3.9. Pool: `pool_size=10`, `max_overflow=20`, `pool_pre_ping`.
SQLite: `PRAGMA foreign_keys=ON`, `journal_mode=WAL`. Intended DB `ai_soc_platform`, role `ai_soc_app`.
**Before creating either, the script checks whether they already exist; if so it leaves them untouched
and asks before proceeding.**

## Migrations (Alembic)

`backend/alembic.ini`, `backend/migrations/`. `env.py` loads `DATABASE_URL` + full `Base.metadata`,
`compare_type`, `render_as_batch` for SQLite, `with_variant(postgresql.JSONB, 'postgresql')`. JSON/JSONB.

```bash
cd backend
alembic upgrade head        # bash ../scripts/dev.sh migrate
alembic downgrade -1        # reversible; verified up/down on SQLite
alembic revision --autogenerate -m "..."
```

Initial `0001_initial`. **No destructive migrations against existing data.** Dev auto-creates schema +
seeds (`db/bootstrap.ensure_schema` + `seed_system`); production uses Alembic only.

## Schema

`Base` declarative. Tenancy: `organizations`, `organization_id`. Money/none N/A. Timestamps UTC.
**Identity:** `users`(email unique, bcrypt, is_active, is_superuser, org, roles, prefs, last_login),
`roles`, `permissions`, `user_roles`, `role_permissions`, `refresh_tokens`(hashed fingerprint, revoked,
expiry, ip/ua), `api_tokens`, `audit_log`. **SOC:** `assets`(hostname/ip/mac, type, os, criticality,
status, owner, location, dept, exposure, tags, services, attributes, last_seen, org; vuln mapping;
history `asset_history`), `vulnerabilities`(cve, title, severity, cvss, status, remediation, refs,
exploit, due; `asset_vulnerabilities`), `events`(normalized; src/dst ip/port, proto, host, user,
action, outcome, mitre, raw untrusted, org; retention), `log_sources`, `alerts`, `incidents`(reference,
severity, priority, status, category, assignee, reporter, mitre, sla, timestamps; `incident_timeline`;
`evidence`), `evidence`(kind, sha256, size, collected_by/at, chain_of_custody, integrity_verified,
artifact path inside data/evidence), `threat_indicators`(ioc type, value, confidence, severity, source,
tlp, status, kill_chain, actor, campaign, enrichment), `detection_rules`(language, logic, sigma_yaml,
mitre, enabled, stats), `hunt_queries`. **Automation:** `agent_definitions`, `agent_tasks`, `playbooks`,
`playbook_runs`, `approval_requests`, `integrations`(non-secret config; secrets in env), `reports`.
**Audit records** immutable-style append; **retention** via `*_RETENTION_DAYS` policy.

## Indexes & constraints

FKs + indexes on FKs; unique (`users.email`, `roles.name`, `permissions.code`, `organizations.slug`,
`integrations.key`, `agent_definitions.key`, `refresh_tokens.fingerprint`, `evidence`…); hot filters
(status/severity/type/time/org); non-null where required; check-friendly enums as strings.

## Bootstrap

`db/bootstrap.bootstrap()` (dev/test): `ensure_schema` + `seed_system` idempotent: permissions, roles
(`admin`,`soc_manager`,`analyst`,`responder`,`viewer`), default org, bootstrap admin, 10 agents,
16 integrations, builtin detection rules, 4 playbooks. **Does not overwrite existing rows.**

## Tests

Separate test DB (`data/_pytest_tmp.db`, removed); SQLite tmp; never production. Migration verified
`upgrade head`/`downgrade base`. **PostgreSQL path not run here (not installed); needs approval.**
