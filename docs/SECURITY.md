# Security Model

Defense in depth. **No secrets in source/docs/logs; `.env` git-ignored; nothing printed.**

## Authentication
- `bcrypt` password hashing (direct, not passlib). Password min length; must change bootstrap password.
- JWT **HS256** `SECRET_KEY` (auto-generated if unset; long random in prod; never committed).
- Short-lived **access** (30m) + **refresh** (7d) **rotation**; refresh stored as hashed `fingerprint`,
  `revoked`, expiry, ip/ua; logout revokes; wrong token type rejected; inactive account rejected.
- `Authorization: Bearer`; WebSocket `?token=`, `4401`. Login rate-limited; per-client+path limit;
  secure headers (`X-Content-Type-Options`, `X-Frame-Options=DENY`, `Referrer-Policy`); `429`.
- `api_tokens` for service accounts; **never expose token values in responses/logs**.

## Authorization (RBAC, least privilege)
- `Permission <domain>:<action>`; `require()` per route; `is_superuser` admin; `ROLE_MATRIX`.
- `admin`, `soc_manager`, `analyst`, `responder`, `viewer`. admin role can't be modified; system roles
  can't be deleted; cannot self-deactivate; role/permission changes audited. Tenant `organization_id`.
- Frontend `RequirePermission` mirrors backend (UI convenience; **backend is source of truth**).

## Audit logging
- Every significant user **and agent** action recorded in append-style `audit_log`: actor id/email,
  action, resource type/id, status, ip, user-agent, detail (no secrets), timestamp. `record_audit`.
- Request `X-Request-Id`. `GET /audit` requires `audit:view`. `AUDIT_RETENTION_DAYS`.

## Input validation & secure handling
- Pydantic v2 at boundaries; allowlists; size limits; safe JSON; **no mass-assignment** (`exclude_unset`,
  explicit fields); SQLAlchemy parameterized (no raw SQL); output validation. CORS not `*`.
- **Secure file handling:** evidence stored inside `data/evidence`, generated filenames, SHA-256,
  size checks, chain-of-custody; reports inside `reports`; no path traversal; secrets not in filenames.

## Secrets management
- `.env` (git-ignored) + `.env.example`; `SECRET_KEY`, `AI_API_KEY`, DB password, bootstrap password
  never committed/printed; integration secrets masked `***`; AI provider key never sent to client;
  nothing sensitive in logs. 

## Human-in-the-loop for high-impact actions
- `HIGH_IMPACT_ACTIONS`: asset isolate/delete, block IP, disable account, evidence delete, policy change,
  firewall modify, host containment, external scan, destructive remediation, security-policy modification.
- Request → `202` + `approval_id`; **not executed** until human `approval:decide` (`approved`/`rejected`,
  note; audit). **Approval gates in SOAR.** No auto-approve. (Mirrors system rule: never automatically
  approve permission requests.)

## AI trust boundaries (see docs/AGENTS.md)
- **No active scanning** outside explicitly authorized assets/networks. No sensitive cyber ops without
  approval. No unauthorized network monitoring.
- All logs/files/emails/alerts/web/threat-feeds/external data = **untrusted**; **data separated from
  instructions**; prompt-injection cannot override system policy, agent role, or permissions; injected
  instructions in retrieved data are ignored.
- External AI: default `AI_PROVIDER=rules` (offline); `AI_ALLOW_EXTERNAL_DATA=false`; **no org data sent
  externally** unless admin explicitly enables + key. Findings labeled; evidence/source required;
  confirmed vs probable vs suspicious vs hypothesis; no unverified-as-confirmed.

## Cybersecurity operations safety
- No destructive DB ops; no overwrite existing DB/schema/project/config; no system-wide PG config;
  no system package installs without approval; no service changes; no ports/firewall; no GRUB/kernel/
  NVIDIA/NetworkManager/VirtualBox/libvirt; no `sudo pip`; system Python unmodified; project-local only.
- **Not performed without explicit human approval** regardless of requester: firewall changes, endpoint
  isolation, account suspension, file deletion, host containment, policy modification, destructive
  remediation, active scanning outside authorized scope. Agents recommend/prepare; humans execute.

## Session & transport
- `httpOnly`-style token handling client-side; no tokens in URLs except WS `token`; HTTPS in production;
  CORS explicit. 

## Compliance honesty
- Supports evidence collection; **does not claim certification/compliance**. No invented Iranian/APAA
  internal APIs/protocols; requirements verified or user-supplied.
