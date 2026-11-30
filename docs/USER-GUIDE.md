# User Guide

Professional SOC GUI. **Persian (RTL) + English (LTR); light + dark; official logo; responsive;
accessible.** Login required. Role-based: you see only what your role permits.

## Sign in
Open frontend. Official logo. Enter email + password. Change bootstrap password immediately. Session
JWT + auto refresh. Sign out. **Persian/English** toggle; **light/dark** toggle; prefs saved.

## Navigation
Overview · Operations (Assets, Vulnerabilities, SIEM & Logs, Alerts, Incidents, DFIR, Network) ·
Intelligence (Threat Intelligence, Threat Hunting) · Automation (SOAR Playbooks, Approvals, AI Agents) ·
Administration (Reports, Integrations, Users & Roles, Audit, About, Settings). Global **search (⌘/Ctrl-K)**
+ filters. 

## SOC Dashboard (`/`)
Real backend stats; alerts/incidents by severity/status; events timeline; top MITRE; recent alerts/
incidents/agent tasks; asset health; realtime. **No fake telemetry.**

## Assets (`/assets`)
Inventory; classification; ownership/criticality; network/service; exposure; tags; history; search/
filter/sort/pagination; create/edit; authorized discovery (`/assets/discovery/run`, approved scope);
**isolate requires human approval.** Detail `/assets/:id`.

## Vulnerabilities (`/vulnerabilities`)
Inventory; severity + CVSS risk prioritization; CVE; asset mapping; remediation tracking; due; summary;
search/filter; reports.

## SIEM & Logs (`/siem`)
Ingest; normalization; correlation; search/filter; detection rules; alerts; log-source health; hunting.

## Events & Alerts (`/alerts`)
Triage; severity; status; MITRE; entities; linked events; acknowledge/close; **promote to incident**;
filters. (`/network` for network telemetry.)

## Incidents (`/incidents`, `/incidents/:id`)
Classification; severity/priority; investigation timeline; **evidence** + SHA-256 + **chain of custody
+ verify**; assignment; collaboration notes; response recommendations; containment/remediation;
closure + post-incident reports; MITRE. **High-impact response requires human approval.**

## Threat Intelligence (`/threat-intel`)
IOC management (IP/domain/URL/hash/file); feeds; **enrichment**; actor/campaign; confidence; source;
TLP; status; import; search/filter.

## Threat Hunting (`/hunting`)
Rule-based + **Sigma-compatible** (where feasible); **MITRE ATT&CK**; hunting queries; investigation;
detection performance; saved hunts; run.

## Network Security (`/network`)
Authorized NSM; **Suricata/Zeek** optional; telemetry; detection; investigation. **No unauthorized
scanning/monitoring.**

## SOAR & Automation (`/playbooks`, `/approvals`)
Playbooks; workflow; integration actions; **approval gates**; execution logs; retry/failure;
**human-in-the-loop.** Run; history. 

## Approvals (`/approvals`)
Review high-impact pending; approve/reject + note. **No auto-approve.** Required for isolate/block/
disable/contain/policy/destructive/etc. Audited.

## AI Agents (`/agents`)
10 roles; roster; run task; activity; findings kinds; recommendations; confidence; provider; limits;
permissions. **Agents recommend; humans approve restricted actions.** No external data without
admin consent. 

## DFIR (`/dfir`)
Evidence; integrity; chain of custody; timelines; investigation records; forensic reporting; verify.
**Preserve evidence integrity.**

## Reports & Compliance (`/reports`)
SOC operational, incident, vulnerability, threat-intel, asset, automation, audit reports; **PDF + CSV**;
**official logo header**; **branding**; generated reports; download. **Supports evidence collection;
not claiming certification.**

## Integrations (`/integrations`)
Registry; health; `check`; enable/configure (non-secret); docs; platform health; **no mandatory installs;
approval to install/connect.** 

## Users, Roles, Permissions, Settings (`/settings`, `/audit`)
Users; roles; permissions; org; **RBAC**; preferences (language/theme); change password; **audit log**.
admin/soc_manager/analyst/responder/viewer. 

## About (`/about`)
Product info; version; official branding; AI trust policy; fonts (Vazirmatn OFL). 

## States
Loading skeletons; empty; error + retry; success toasts; validation; permission-denied; 404. Realtime.
No dead buttons; every action calls the real API.
