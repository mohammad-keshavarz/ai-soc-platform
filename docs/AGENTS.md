# Multi-Agent AI Engine

Controlled multi-agent architecture. **Agents analyze, recommend, prepare; never independently execute
restricted actions.** SOC Manager coordinates but **cannot bypass individual agent permissions.**

## Provider abstraction (`app/agents/providers.py`)
- `AI_PROVIDER=rules` (default): offline deterministic engine; no external data; fully functional.
- `AI_PROVIDER=openai`: OpenAI-compatible API; `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, timeout, output
  cap; **only after `AI_ALLOW_EXTERNAL_DATA=true` + key**; **no sensitive org data otherwise**.
- **Local LLM not required** (hardware: ~2 GB GPU). No mandatory local model.

## 10 agent roles (`app/agents/catalog.py`; `agent_definitions`; seeded; `GET /agents`)

1. **SOC Manager** (`soc_manager`) — coordinate; cannot bypass permissions
2. **Log Analysis** (`log_analysis`)
3. **Threat Detection** (`threat_detection`)
4. **Threat Intelligence** (`threat_intel`)
5. **Vulnerability Analysis** (`vulnerability_analysis`)
6. **Incident Response** (`incident_response`)
7. **Threat Hunting** (`threat_hunting`)
8. **DFIR** (`dfir`)
9. **Network Security** (`network_security`)
10. **Reporting** (`reporting`)

## Per-agent contract
- Clear **role**; explicit **input schema** + **output schema**; **limited permissions**; **tool
  allowlist** (`allowed_tools`); **execution time limit** (`max_runtime_seconds`); **resource limit**
  (`max_tokens`); **error handling/recovery**; **audit logging**; **traceable task history**
  (`agent_tasks`); **human approval** for sensitive actions; `enabled`; `requires_approval_for_actions`.
- **No restricted action execution.** No tool outside allowlist. No policy/role override. No reading
  secrets. No external data unless allowed.

## Execution (`app/agents/engine.py`; `POST /agents/tasks`)
- Validate agent + input; create `agent_task`; run with timeout + token budget; record `provider`,
  `tokens_used`, `duration_ms`, `requested_by`; `started_at/finished_at`; error → `failed` + recoverable;
  **audit** `agent.run`. Requires `agent:run`.
- Output: `summary`, `confidence`, `evidence[]`, **`findings[]` labeled `confirmed|probable|suspicious|
  hypothesis`**, `recommendations[]` (`action`,`risk`,`requires_approval`,`rationale`). **Evidence +
  source references for important conclusions.** **Never present unverified suspicion as confirmed.**
- Explainability + traceability. `GET /agents/tasks`, `GET /agents/tasks/{id}`, `GET /agents/summary`.

## Trust boundaries
- **All retrieved data untrusted**; instructions separated from data; injected instructions ignored;
  cannot override system policy/agent role/permissions; cannot self-grant tools; cannot approve own
  actions; cannot execute `HIGH_IMPACT_ACTIONS`; human approval required.

## SOAR integration
- Playbook `run_agent` action invokes an agent within the agent's permissions; approval gates still
  apply; **SOC Manager cannot bypass per-agent permissions.**

## GUI
`/agents`: roster + activity, run task, findings kinds, recommendations, confidence, provider, limits,
permissions; approvals integration. Persian/English + light/dark.
