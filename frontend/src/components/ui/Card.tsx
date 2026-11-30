import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({
  children,
  className,
  as: Component = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article";
}) {
  return (
    <Component
      className={cn(
        "rounded-[var(--radius-card)] border border-border bg-surface shadow-[var(--shadow)]",
        className,
      )}
    >
      {children}
    </Component>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 border-b border-border px-5 py-4", className)}>
      <div className="min-w-0">
        <h3 className="truncate text-sm font-semibold text-text">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
  onClick,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "default" | "critical" | "high" | "low" | "accent";
  onClick?: () => void;
}) {
  const tones: Record<string, string> = {
    default: "text-text",
    critical: "text-critical",
    high: "text-high",
    low: "text-low",
    accent: "text-brand-gold",
  };
  return (
    <div
      onClick={onClick}
      className={cn(
        "group relative overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface p-4 shadow-[var(--shadow)] transition-all",
        onClick && "cursor-pointer hover:border-border-strong hover:shadow-[var(--shadow-lg)]",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-text-muted">{label}</p>
          <p className={cn("mt-2 text-2xl font-semibold tabular", tones[tone])}>{value}</p>
          {hint && <p className="mt-1 text-xs text-text-subtle">{hint}</p>}
        </div>
        {icon && (
          <div className="rounded-lg border border-border bg-surface-muted p-2 text-text-muted transition-colors group-hover:text-brand-gold">
            {icon}
          </div>
        )}
      </div>
      <span className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-brand-gold/0 via-brand-gold/60 to-brand-gold/0 opacity-0 transition-opacity group-hover:opacity-100" />
    </div>
  );
}
