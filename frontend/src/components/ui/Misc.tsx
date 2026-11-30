import type { ReactNode } from "react";
import { Loader2, Inbox, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

export function PageHeader({
  title,
  subtitle,
  actions,
  breadcrumb,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {breadcrumb && <div className="mb-1 text-xs text-text-subtle">{breadcrumb}</div>}
        <h1 className="text-xl font-semibold tracking-tight text-text sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  icon,
  action,
  compact,
}: {
  title: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "px-4 py-8" : "px-6 py-14")}>
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-muted text-text-subtle">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <p className="text-sm font-medium text-text">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-xs text-text-muted">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin text-text-muted", className)} />;
}

export function LoadingBlock({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-text-muted">
      <Spinner />
      {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-critical/30 bg-critical/10 text-critical">
        <ShieldAlert className="h-5 w-5" />
      </div>
      <p className="text-sm font-medium text-text">Request failed</p>
      <p className="max-w-md text-xs text-text-muted">{message}</p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function InfoNote({
  children,
  tone = "info",
  icon,
}: {
  children: ReactNode;
  tone?: "info" | "warning" | "danger" | "neutral";
  icon?: ReactNode;
}) {
  const tones = {
    info: "border-info/30 bg-info/8 text-info",
    warning: "border-medium/30 bg-medium/8 text-medium",
    danger: "border-critical/30 bg-critical/8 text-critical",
    neutral: "border-border bg-surface-muted text-text-muted",
  };
  return (
    <div className={cn("flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed", tones[tone])}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="text-text-muted">{children}</div>
    </div>
  );
}

export function KeyValue({
  label,
  value,
  mono,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-text-subtle">{label}</dt>
      <dd className={cn("mt-0.5 break-words text-sm text-text", mono && "font-mono text-xs")}>{value ?? "—"}</dd>
    </div>
  );
}

export function ProgressBar({ value, tone = "bg-accent" }: { value: number; tone?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
      <div className={cn("h-full rounded-full transition-all", tone)} style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }} />
    </div>
  );
}

export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: string; label: ReactNode; count?: number }[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-border">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          onClick={() => onChange(tab.key)}
          className={cn(
            "relative -mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition-colors",
            value === tab.key
              ? "border-accent font-medium text-text"
              : "border-transparent text-text-muted hover:text-text",
          )}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold tabular text-text-muted">
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
