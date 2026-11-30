# API

FastAPI. Base `/api/v1`. Interactive docs `/api/docs`, `/api/redoc`, OpenAPI `/api/openapi.json`.
JSON. Errors: `{ "error": { "code", "message", "detail" } }`. `4xx/5xx` mapped. **All operational
endpoints require auth; no endpoint exposes secrets.**

## Auth (JWT)

- `POST /auth/login` → `{access_token, refresh_token, token_type, expires_in}` (bcrypt verify; audit; rate-limited)
- `POST /auth/refresh` (rotate refresh; revoke old; reject revoked/wrong type)
- `POST /auth/logout` (revoke refresh; audit)
- `GET /auth/me`
- `PATCH /auth/me/preferences` (locale/theme)
- `POST /auth/me/password` (change; current required; audit)
- `GET /health`

Header `Authorization: Bearer <access>`. WebSocket `GET /ws?token=<access>` (rejects `4401`). Realtime
events broadcast. Refresh token storage hashed fingerprint. Access TTL 30m; refresh 7d.

## RBAC

`require(Permission.X)`. Permissions `<domain>:<action>`. Roles `admin` (all), `soc_manager`, `analyst`,
`responder`, `viewer`. `/roles`, `/permissions`, `/organizations`. `admin` role can't be modified;
system roles can't be deleted; can't deactivate self. See `docs/SECURITY.md`.

## Resources (all paginated `page`/`size`, `q`, `sort`, `order`, filters; output validated)

| Area | Routes |
|---|---|
| Users | `GET/POST /users`, `GET/PATCH/DELETE /users/{id}` (DELETE deactivates; cannot self-deactivate) |
| Audit | `GET /audit` |
| Assets | `GET/POST /assets`, `GET/PATCH/DELETE /assets/{id}`, `GET /assets/{id}/history`, `POST /assets/{id}/isolate` (→ approval), `POST /assets/discovery/run` (authorized scope; not blanket auto-scan) |
| Vulnerabilities | `GET/POST /vulnerabilities`, `GET/PATCH/DELETE /vulnerabilities/{id}`, `GET /vulnerabilities/summary`, remediation/status tracking, `organization`/asset linkage |
| Events/Logs | `POST /events`, `POST /events/ingest` (batch; normalize; detect; `202`), `GET /events`, `GET /events/{id}`, `GET /events/stats/summary`, `GET/POST /log-sources` |
| Alerts | `GET/POST /alerts`, `GET /alerts/{id}`, `PATCH /alerts/{id}`, `GET /alerts/{id}/events`, `POST /alerts/{id}/promote` (→ incident), `POST /alerts/{id}/close`, `GET /alerts/summary` |
| Incidents | `GET/POST /incidents`, `GET/PATCH /incidents/{id}`, `GET /incidents/{id}`, `POST /incidents/{id}/timeline`, `POST /incidents/{id}/evidence`, `POST /incidents/{id}/evidence/upload`, `POST /incidents/{id}/evidence/{eid}/verify`, `GET /incidents/summary` |
| Threat Intel | `GET/POST /intel`, `GET /intel/{id}`, `PATCH/DELETE /intel/{id}`, `POST /intel/{id}/enrich`, `POST /intel/import`, `GET /intel/summary` |
| Detection | `GET/POST /detections/rules`, `PATCH/DELETE /detections/rules/{id}`, `POST /detections/run`, `GET /detections/mitre`, `POST /detections/hunts`, `GET /detections/hunts`, `DELETE /detections/hunts/{id}` |
| Playbooks (SOAR) | `GET/POST /playbooks`, `GET/PATCH/DELETE /playbooks/{id}`, `POST /playbooks/{id}/run`, `GET /playbooks/{id}/runs`, `GET /playbooks/runs`, `GET /playbooks/catalog`; retry/failure; human gates |
| Approvals | `GET /approvals`, `GET /approvals/{id}`, `POST /approvals/{id}/decide` (`approved`/`rejected`, note; audit; executes only on approve; high-impact) |
| Agents | `GET /agents`, `GET /agents/summary`, `POST /agents/tasks`, `GET /agents/tasks`, `GET /agents/tasks/{id}` (explicit schemas; allowlist; limits; labeled findings; audit) |
| Integrations | `GET/POST /integrations`, `PATCH /integrations/{id}`, `POST /integrations/{id}/check`, `GET /integrations/health`, non-secret config |
| Reports | `GET /reports`, `POST /reports` (pdf/csv; official logo header; branding), `GET /reports/{id}/download`, `GET /reports/kinds` |
| Search | `GET /search?q=` |
| System | `GET /health`, `GET /dashboard/overview`, `GET /dashboard/stats`, root `GET /`, `GET /api/openapi.json` |

## Human approval

High-impact (`asset.isolate`, `network.block_ip`, `identity.disable_account`, `evidence.delete`,
`policy.change`, `firewall.modify`, `host.contain`, `scan.external`, …): request → `202` + `approval_id`
→ not executed → human `approval:decide` → execute. **No agent auto-executes restricted actions.**
Active scanning only on explicitly authorized assets/networks; never invented Iranian/APAA APIs.

## Conventions

ISO-8601 UTC; `id` UUID; `organization_id` tenant; `null` clears; lists `{items,total,page,size,pages}`;
multipart upload for evidence; secrets never returned; `X-Request-Id`, `X-Response-Time-Ms`,
security headers; `429` rate limit; `401/403/404/409/422`. No undocumented required field.
