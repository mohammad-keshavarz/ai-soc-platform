# External SOC Tool Integrations

**Modular; not mandatory; platform useful when integrations are unavailable.** Adapter interface +
registry. **No invented internal APIs/protocols.** **Do not install additional system software or change
existing services without explicit user approval.** Prefer an existing safely-usable installation.
**No active scanning outside explicitly authorized assets/networks.** No sensitive data to external
services without approval. **Verify official documentation** before any integration; evaluate
compatibility, resource requirements, supported APIs + auth, actual necessity. **No Docker mandatory.**

## Integration record
`key`, `name`, `kind`, `description`, `status` (`not_configured`/`healthy`/`degraded`/`unreachable`),
`enabled`, `base_url`, `auth_type`, **`config` non-secret only (secrets in env; masked `***`)**,
`capabilities`, `last_check_at`, `last_error`, `latency_ms`, `docs_url`. `POST /integrations/{id}/check`
live reachability probe; `GET /integrations/health`. **Installing/connecting is explicit human-approved.**

## Candidates (not mandatory; verify official docs + auth + resource cost; request approval to install)

| Tool | Category | Official docs (verify) |
|---|---|---|
| **Wazuh** | SIEM/XDR/HIDS | documentation.wazuh.com (API) |
| **OpenSearch** | search/log indexing | opensearch.org/docs (API) |
| **TheHive** | case management | docs.strangebee.com/thehive (API) |
| **Cortex** | observable analysis/response | docs.strangebee.com/cortex (API) |
| **MISP** | threat intel sharing | misp-project.org (OpenAPI) |
| **OpenCTI** | threat intel KB | docs.opencti.io (API) |
| **Suricata** | network IDS/IPS/NSM | docs.suricata.io |
| **Zeek** | network security monitor | docs.zeek.org |
| **YARA** | malware pattern matching | yara.readthedocs.io |
| **Sigma** | detection format | sigmahq.io/docs |
| **Velociraptor** | DFIR endpoint | docs.velociraptor.app |
| **Greenbone / OpenVAS** | vuln scanning | greenbone.github.io/docs |
| **Nmap** | discovery | nmap.org/book (authorized only) |
| **Shuffle SOAR** | orchestration | shuffler.io/docs |
| **MITRE ATT&CK** | knowledge base | attack.mitre.org |
| **DFIR-IRIS** | IR investigation | docs.dfir-iris.org |

16-entry **integration catalog seeded** at first run (`not_configured`, disabled; verified `docs_url`).

## Network security monitoring
Support **authorized** telemetry collection, analysis, detection, investigation. Evaluate **Suricata +
Zeek**. **No unauthorized network scanning/monitoring.** 

## DFIR
Evaluate appropriate forensic/IR tools (Velociraptor, DFIR-IRIS, etc.). Evidence collection, chain of
custody, integrity (SHA-256 + verify), timelines, forensic reporting. See `docs/SECURITY.md`.

## SOAR
Playbooks + integration actions + approval gates + execution logs + retry/failure + human-in-the-loop.
**Shuffle** as external SOAR option. Restricted actions require approval.

## Threat intelligence
IOC IP/domain/URL/hash/file; feeds; enrichment; actor/campaign where supported; confidence + source.
**MISP/OpenCTI** options. No fabricated indicators.

## Discovery
`POST /assets/discovery/run` **authorized scope only**; never blanket scan; **not performed without
approval**. **Nmap** optional, authorized. No active scanning outside authorized assets.

## Not mandatory / resource
No Docker, no mandatory Redis/OpenSearch/etc. **Approval before installing system software/changing
services.** Integrations must not destabilize the host. See `docs/SECURITY.md`.
