import type { ReactNode } from "react";
import { cn, titleCase } from "@/lib/utils";
import { severityStyle, statusTone } from "@/lib/severity";

export function Badge({
  children,
  className,
  tone,
}: {
  children: ReactNode;
  className?: string;
  tone?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium",
        tone ?? "border-border bg-surface-muted text-text-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const style = severityStyle(severity);
  return (
    <Badge tone={style.chip}>
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      {titleCase(severity)}
    </Badge>
  );
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge tone={statusTone(status)}>{label ?? titleCase(status)}</Badge>;
}

export function CountBadge({ value, tone }: { value: number | string; tone?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular",
        tone ?? "bg-surface-muted text-text-muted",
      )}
    >
      {value}
    </span>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-border bg-surface-muted px-1.5 py-0.5 text-[11px] text-text-muted">
      {children}
    </span>
  );
}

export function TlpBadge({ tlp }: { tlp: string }) {
  const colors: Record<string, string> = {
    white: "border-border text-text",
    green: "border-low/40 text-low bg-low/10",
    amber: "border-medium/40 text-medium bg-medium/10",
    red: "border-critical/40 text-critical bg-critical/10",
  };
  return <Badge tone={colors[tlp] ?? colors.white}>{tlp.toUpperCase()}</Badge>;
}
