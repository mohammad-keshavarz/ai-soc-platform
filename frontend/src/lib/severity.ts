export const SEVERITIES = ["critical", "high", "medium", "low", "info"] as const;
export type SeverityKey = (typeof SEVERITIES)[number];

const SEVERITY_STYLES: Record<string, { chip: string; dot: string; bar: string; hex: string }> = {
  critical: {
    chip: "bg-critical/12 text-critical border-critical/30",
    dot: "bg-critical",
    bar: "bg-critical",
    hex: "var(--critical)",
  },
  high: {
    chip: "bg-high/12 text-high border-high/30",
    dot: "bg-high",
    bar: "bg-high",
    hex: "var(--high)",
  },
  medium: {
    chip: "bg-medium/14 text-medium border-medium/30",
    dot: "bg-medium",
    bar: "bg-medium",
    hex: "var(--medium)",
  },
  low: {
    chip: "bg-low/12 text-low border-low/30",
    dot: "bg-low",
    bar: "bg-low",
    hex: "var(--low)",
  },
  info: {
    chip: "bg-info/12 text-info border-info/30",
    dot: "bg-info",
    bar: "bg-info",
    hex: "var(--info)",
  },
};

export function severityStyle(severity?: string | null) {
  return SEVERITY_STYLES[severity ?? "info"] ?? SEVERITY_STYLES.info;
}

export function severityHex(severity?: string | null): string {
  return severityStyle(severity).hex;
}

const STATUS_TONE: Record<string, string> = {
  open: "bg-info/12 text-info border-info/30",
  new: "bg-info/12 text-info border-info/30",
  triage: "bg-medium/14 text-medium border-medium/30",
  investigating: "bg-medium/14 text-medium border-medium/30",
  in_progress: "bg-medium/14 text-medium border-medium/30",
  acknowledged: "bg-info/12 text-info border-info/30",
  contained: "bg-high/12 text-high border-high/30",
  resolved: "bg-success/12 text-success border-success/30",
  remediated: "bg-success/12 text-success border-success/30",
  closed: "bg-surface-muted text-text-muted border-border",
  false_positive: "bg-surface-muted text-text-muted border-border",
  active: "bg-success/12 text-success border-success/30",
  healthy: "bg-success/12 text-success border-success/30",
  ok: "bg-success/12 text-success border-success/30",
  completed: "bg-success/12 text-success border-success/30",
  approved: "bg-success/12 text-success border-success/30",
  success: "bg-success/12 text-success border-success/30",
  enabled: "bg-success/12 text-success border-success/30",
  isolated: "bg-high/12 text-high border-high/30",
  pending: "bg-medium/14 text-medium border-medium/30",
  queued: "bg-info/12 text-info border-info/30",
  running: "bg-info/12 text-info border-info/30",
  awaiting_approval: "bg-brand-gold/15 text-brand-gold border-brand-gold/40",
  degraded: "bg-high/12 text-high border-high/30",
  unreachable: "bg-critical/12 text-critical border-critical/30",
  failed: "bg-critical/12 text-critical border-critical/30",
  failure: "bg-critical/12 text-critical border-critical/30",
  rejected: "bg-critical/12 text-critical border-critical/30",
  expired: "bg-surface-muted text-text-muted border-border",
  blocked: "bg-critical/12 text-critical border-critical/30",
  inactive: "bg-surface-muted text-text-muted border-border",
  not_configured: "bg-surface-muted text-text-muted border-border",
  decommissioned: "bg-surface-muted text-text-muted border-border",
  accepted: "bg-info/12 text-info border-info/30",
};

export function statusTone(status?: string | null): string {
  return STATUS_TONE[status ?? ""] ?? "bg-surface-muted text-text-muted border-border";
}

export const SEVERITY_RANK: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};
