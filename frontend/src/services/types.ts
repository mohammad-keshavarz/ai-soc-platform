export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type Locale = "en" | "fa";
export type Theme = "light" | "dark";

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

export interface ErrorEnvelope {
  error: { code: string; message: string; detail?: unknown };
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  is_superuser: boolean;
  locale: Locale;
  theme: Theme;
  last_login_at: string | null;
  organization_id: string | null;
  created_at: string;
  roles: string[];
  permissions: string[];
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  is_system: boolean;
  permissions: string[];
}

export interface Permission {
  id: string;
  code: string;
  description: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Asset {
  id: string;
  name: string;
  hostname: string | null;
  ip_address: string | null;
  mac_address: string | null;
  asset_type: string;
  os: string | null;
  criticality: Severity;
  status: string;
  owner: string | null;
  location: string | null;
  department: string | null;
  exposure: string;
  tags: string[];
  services: { port?: number; name?: string; protocol?: string }[];
  attributes: Record<string, unknown>;
  last_seen_at: string | null;
  organization_id: string | null;
  created_at: string;
  updated_at: string;
  vulnerability_count: number;
}

export interface AssetHistoryEntry {
  id: string;
  created_at: string;
  change_type: string;
  summary: string;
  detail: Record<string, unknown>;
  actor: string | null;
}

export interface Vulnerability {
  id: string;
  cve_id: string | null;
  title: string;
  description: string | null;
  severity: Severity;
  cvss_score: number | null;
  cvss_vector: string | null;
  status: string;
  category: string | null;
  remediation: string | null;
  references: string[];
  published_at: string | null;
  due_at: string | null;
  exploit_available: boolean;
  source: string;
  created_at: string;
  updated_at: string;
  affected_assets: number;
}

export interface LogSource {
  id: string;
  name: string;
  kind: string;
  status: string;
  events_count: number;
  last_event_at: string | null;
  parser: string;
  config: Record<string, unknown>;
}

export interface Event {
  id: string;
  timestamp: string;
  ingested_at: string;
  source: string;
  event_type: string;
  severity: Severity;
  message: string;
  src_ip: string | null;
  dst_ip: string | null;
  src_port: number | null;
  dst_port: number | null;
  protocol: string | null;
  host: string | null;
  user_name: string | null;
  action: string | null;
  outcome: string | null;
  mitre_tactics: string[];
  asset_id: string | null;
}

export interface Alert {
  id: string;
  title: string;
  description: string | null;
  severity: Severity;
  status: string;
  source: string;
  rule_name: string | null;
  asset_id: string | null;
  assignee_id: string | null;
  incident_id: string | null;
  mitre_tactics: string[];
  mitre_techniques: string[];
  entities: Record<string, unknown>;
  event_ids: string[];
  confidence: number;
  risk_score: number;
  acknowledged_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimelineEntry {
  id: string;
  created_at: string;
  kind: string;
  message: string;
  actor: string | null;
  detail: Record<string, unknown>;
}

export interface Evidence {
  id: string;
  incident_id: string | null;
  name: string;
  kind: string;
  description: string | null;
  sha256: string | null;
  size_bytes: number;
  collected_by: string | null;
  collected_at: string | null;
  chain_of_custody: Record<string, unknown>[];
  integrity_verified: boolean;
  created_at: string;
}

export interface Incident {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  severity: Severity;
  priority: string;
  status: string;
  category: string;
  assignee_id: string | null;
  reporter: string | null;
  asset_id: string | null;
  mitre_tactics: string[];
  tags: string[];
  impact: string | null;
  root_cause: string | null;
  resolution: string | null;
  detected_at: string | null;
  contained_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  sla_due_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface IncidentDetail extends Incident {
  timeline: TimelineEntry[];
  evidence: Evidence[];
}

export interface Indicator {
  id: string;
  indicator_type: string;
  value: string;
  confidence: number;
  severity: Severity;
  source: string;
  description: string | null;
  tags: string[];
  tlp: string;
  status: string;
  first_seen: string | null;
  last_seen: string | null;
  kill_chain: string | null;
  actor: string | null;
  campaign: string | null;
  enrichment: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface DetectionRule {
  id: string;
  name: string;
  description: string | null;
  severity: Severity;
  language: string;
  logic: Record<string, unknown>;
  sigma_yaml: string | null;
  mitre_tactics: string[];
  mitre_techniques: string[];
  enabled: boolean;
  matches_count: number;
  last_run_at: string | null;
  last_match_at: string | null;
  author: string | null;
  created_at: string;
  updated_at: string;
}

export interface HuntQuery {
  id: string;
  name: string;
  description: string | null;
  query: string;
  result_count: number;
  last_run_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface HuntResult {
  matched: number;
  events: Event[];
  query: string;
  duration_ms: number;
}

export interface PlaybookStep {
  name: string;
  action: string;
  params: Record<string, unknown>;
  requires_approval?: boolean;
  continue_on_error?: boolean;
}

export interface Playbook {
  id: string;
  name: string;
  description: string | null;
  category: string;
  trigger: string;
  steps: PlaybookStep[];
  enabled: boolean;
  requires_approval: boolean;
  version: number;
  owner: string | null;
  created_at: string;
  updated_at: string;
  run_count: number;
}

export interface PlaybookRun {
  id: string;
  playbook_id: string;
  status: string;
  triggered_by: string | null;
  context: Record<string, unknown>;
  steps_log: { step: string; action: string; status: string; detail: string; at: string }[];
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  created_at: string;
}

export interface Approval {
  id: string;
  action: string;
  title: string;
  resource_type: string;
  resource_id: string | null;
  reason: string | null;
  payload: Record<string, unknown>;
  status: string;
  risk_level: string;
  requested_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface AgentDefinition {
  id: string;
  key: string;
  name: string;
  role: string;
  description: string | null;
  allowed_tools: string[];
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
  max_runtime_seconds: number;
  max_tokens: number;
  enabled: boolean;
  requires_approval_for_actions: boolean;
  color: string;
}

export interface AgentFinding {
  statement: string;
  kind: "confirmed" | "probable" | "suspicious" | "hypothesis";
  evidence: string[];
}

export interface AgentRecommendation {
  action: string;
  risk: string;
  requires_approval: boolean;
  rationale: string;
}

export interface AgentTask {
  id: string;
  agent_key: string;
  task_type: string;
  status: string;
  input_payload: Record<string, unknown>;
  output: Record<string, unknown>;
  summary: string | null;
  confidence: number;
  evidence: string[];
  findings: AgentFinding[];
  recommendations: AgentRecommendation[];
  provider: string;
  tokens_used: number;
  duration_ms: number;
  requested_by: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
}

export interface Integration {
  id: string;
  key: string;
  name: string;
  kind: string;
  status: string;
  enabled: boolean;
  base_url: string | null;
  auth_type: string;
  config: Record<string, unknown>;
  capabilities: string[];
  last_check_at: string | null;
  last_error: string | null;
  latency_ms: number | null;
  docs_url: string | null;
  description: string | null;
}

export interface Report {
  id: string;
  kind: string;
  title: string;
  format: string;
  status: string;
  params: Record<string, unknown>;
  summary: Record<string, unknown>;
  size_bytes: number;
  generated_by: string | null;
  created_at: string;
}

export interface AuditEntry {
  id: string;
  created_at: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  status: string;
  ip_address: string | null;
  user_agent: string | null;
  detail: Record<string, unknown>;
}

export interface DashboardStats {
  assets_total: number;
  assets_critical: number;
  vulnerabilities_open: number;
  vulnerabilities_critical: number;
  events_24h: number;
  alerts_open: number;
  alerts_critical: number;
  incidents_open: number;
  incidents_p1: number;
  indicators_active: number;
  rules_enabled: number;
  playbooks_enabled: number;
  pending_approvals: number;
  agent_tasks_24h: number;
  mean_time_to_acknowledge_minutes: number | null;
  mean_time_to_resolve_hours: number | null;
}

export interface DashboardOverview {
  stats: DashboardStats;
  alerts_by_severity: { severity: string; count: number }[];
  incidents_by_status: { severity: string; count: number }[];
  events_timeline: { bucket: string; count: number }[];
  alerts_timeline: { bucket: string; count: number }[];
  top_mitre: { name: string; count: number }[];
  recent_alerts: { id: string; title: string; severity: string; status: string; created_at: string }[];
  recent_incidents: {
    id: string;
    reference: string;
    title: string;
    severity: string;
    status: string;
    priority: string;
    created_at: string;
  }[];
  recent_agent_tasks: {
    id: string;
    agent_key: string;
    task_type: string;
    status: string;
    confidence: number;
    created_at: string;
  }[];
  asset_health: { name: string; count: number }[];
}

export interface HealthStatus {
  status: string;
  version: string;
  database: string;
  ai_provider: string;
  uptime_seconds: number;
  components: { name: string; status: string; detail: string }[];
}

export interface SearchResults {
  query: string;
  total: number;
  groups: Record<
    string,
    { id: string; title: string; subtitle: string; severity: string; href: string }[]
  >;
}
