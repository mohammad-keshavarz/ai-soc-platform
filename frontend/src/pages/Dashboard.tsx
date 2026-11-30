import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  CheckSquare,
  FolderKanban,
  Gauge,
  Radar,
  Server,
  ShieldAlert,
  Workflow,
  ArrowUpRight,
} from "lucide-react";
import { api } from "@/services/api";
import type { DashboardOverview } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { PageHeader, ErrorState, InfoNote } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader, StatCard } from "@/components/ui/Card";
import { SeverityBadge, StatusBadge } from "@/components/ui/Badge";
import { BarList, SeverityDonut, TrendChart } from "@/components/charts/Charts";
import { formatDateTime, formatNumber, relativeTime, titleCase } from "@/lib/utils";

export default function DashboardPage() {
  const { t, i18n } = useTranslation();
  const { user, has } = useAuth();
  const locale = i18n.language;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["dashboard", "overview"],
    queryFn: () => api.get<DashboardOverview>("/dashboard/overview"),
    refetchInterval: 60_000,
  });

  if (error) {
    return <ErrorState message={(error as Error).message} onRetry={() => refetch()} />;
  }

  const stats = data?.stats;
  const greeting = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("dashboard.title")}
        subtitle={`${greeting}, ${user?.full_name?.split(" ")[0] ?? ""} — ${t("dashboard.subtitle")}`}
        actions={
          <Link
            to="/incidents"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-text transition-colors hover:border-border-strong"
          >
            {t("nav.incidents")}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-6">
        <StatCard
          label={t("dashboard.openAlerts")}
          value={formatNumber(stats?.alerts_open, locale)}
          hint={`${formatNumber(stats?.alerts_critical, locale)} ${t("dashboard.criticalAlerts").toLowerCase()}`}
          tone={stats?.alerts_critical ? "critical" : "default"}
          icon={<Bell className="h-4 w-4" />}
        />
        <StatCard
          label={t("dashboard.openIncidents")}
          value={formatNumber(stats?.incidents_open, locale)}
          hint={`${formatNumber(stats?.incidents_p1, locale)} P1`}
          tone={stats?.incidents_p1 ? "high" : "default"}
          icon={<FolderKanban className="h-4 w-4" />}
        />
        <StatCard
          label={t("dashboard.events24h")}
          value={formatNumber(stats?.events_24h, locale)}
          hint={t("nav.siem")}
          icon={<Activity className="h-4 w-4" />}
        />
        <StatCard
          label={t("dashboard.criticalAssets")}
          value={formatNumber(stats?.assets_critical, locale)}
          hint={`${formatNumber(stats?.assets_total, locale)} ${t("dashboard.assets").toLowerCase()}`}
          icon={<Server className="h-4 w-4" />}
        />
        <StatCard
          label={t("dashboard.openVulnerabilities")}
          value={formatNumber(stats?.vulnerabilities_open, locale)}
          hint={`${formatNumber(stats?.vulnerabilities_critical, locale)} critical`}
          tone={stats?.vulnerabilities_critical ? "high" : "default"}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <StatCard
          label={t("dashboard.pendingApprovals")}
          value={formatNumber(stats?.pending_approvals, locale)}
          hint={t("nav.approvals")}
          tone={stats?.pending_approvals ? "accent" : "default"}
          icon={<CheckSquare className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title={t("dashboard.eventsTimeline")}
            subtitle={`${t("dashboard.agentTasks")}: ${formatNumber(stats?.agent_tasks_24h, locale)}`}
            action={
              <span className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[10px] text-text-muted">
                24h
              </span>
            }
          />
          <CardBody className="pt-3">
            {data && <TrendChart data={data.events_timeline} height={240} />}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t("dashboard.alertsBySeverity")} />
          <CardBody className="pt-2">
            {data && (
              <>
                <SeverityDonut
                  data={data.alerts_by_severity}
                  centerLabel={t("dashboard.openAlerts")}
                  centerValue={formatNumber(stats?.alerts_open, locale)}
                />
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {data.alerts_by_severity.map((entry) => (
                    <div key={entry.severity} className="flex items-center justify-between rounded-lg border border-border px-2.5 py-1.5">
                      <SeverityBadge severity={entry.severity} />
                      <span className="text-xs font-semibold text-text tabular">{entry.count}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title={t("dashboard.recentAlerts")}
            action={
              <Link to="/alerts" className="text-xs text-brand-gold hover:underline">
                {t("common.view")}
              </Link>
            }
          />
          <div className="divide-y divide-border/60">
            {isLoading && <div className="p-5"><div className="skeleton h-24 rounded-lg" /></div>}
            {data?.recent_alerts.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-text-subtle">{t("dashboard.noActivity")}</p>
            )}
            {data?.recent_alerts.map((alert) => (
              <Link
                key={alert.id}
                to="/alerts"
                className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-hover/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-text">{alert.title}</span>
                  <span className="block text-[11px] text-text-subtle">{relativeTime(alert.created_at, locale)}</span>
                </span>
                <StatusBadge status={alert.status} />
                <SeverityBadge severity={alert.severity} />
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title={t("dashboard.mitreCoverage")} />
          <CardBody>
            {data && <BarList items={data.top_mitre} emptyLabel={t("dashboard.noActivity")} />}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader
            title={t("dashboard.recentIncidents")}
            action={
              <Link to="/incidents" className="text-xs text-brand-gold hover:underline">
                {t("common.view")}
              </Link>
            }
          />
          <div className="divide-y divide-border/60">
            {data?.recent_incidents.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-text-subtle">{t("dashboard.noActivity")}</p>
            )}
            {data?.recent_incidents.map((incident) => (
              <Link
                key={incident.id}
                to={`/incidents/${incident.id}`}
                className="flex items-center gap-2 px-5 py-3 transition-colors hover:bg-surface-hover/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text">{incident.title}</p>
                  <p className="text-[11px] text-text-subtle">
                    {incident.reference} · {formatDateTime(incident.created_at, locale)}
                  </p>
                </div>
                <SeverityBadge severity={incident.severity} />
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader
            title={t("dashboard.recentAgentActivity")}
            action={
              <Link to="/agents" className="text-xs text-brand-gold hover:underline">
                {t("common.view")}
              </Link>
            }
          />
          <div className="divide-y divide-border/60">
            {data?.recent_agent_tasks.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-text-subtle">{t("dashboard.noActivity")}</p>
            )}
            {data?.recent_agent_tasks.map((task) => (
              <div key={task.id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-navy/10 text-brand-navy dark:bg-brand-gold/10 dark:text-brand-gold">
                  <Bot className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-text">{titleCase(task.agent_key)}</p>
                  <p className="text-[11px] text-text-subtle">
                    {titleCase(task.task_type)} · {relativeTime(task.created_at, locale)}
                  </p>
                </div>
                <span className="text-[11px] text-text-muted tabular">{Math.round(task.confidence * 100)}%</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title={t("dashboard.assetHealth")} />
          <CardBody>
            <div className="space-y-3">
              {data?.asset_health.map((entry) => (
                <div key={entry.name} className="flex items-center justify-between text-xs">
                  <span className="text-text-muted">{titleCase(entry.name)}</span>
                  <span className="font-semibold text-text tabular">{entry.count}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("dashboard.mtta")}</p>
                <p className="mt-0.5 text-sm font-semibold text-text tabular">
                  {stats?.mean_time_to_acknowledge_minutes != null
                    ? `${stats.mean_time_to_acknowledge_minutes} ${t("dashboard.minutes")}`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("dashboard.mttr")}</p>
                <p className="mt-0.5 text-sm font-semibold text-text tabular">
                  {stats?.mean_time_to_resolve_hours != null
                    ? `${stats.mean_time_to_resolve_hours} ${t("dashboard.hours")}`
                    : "—"}
                </p>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t("dashboard.alertsTimeline")} />
          <CardBody className="pt-3">
            {data && (
              <TrendChart
                data={data.alerts_timeline}
                height={180}
                color="var(--info)"
                labelFormatter={(value) => new Date(value).toLocaleDateString(locale === "fa" ? "fa-IR" : "en-GB", { month: "short", day: "numeric" })}
              />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("dashboard.incidentsByStatus")} />
          <CardBody className="space-y-2.5">
            {data?.incidents_by_status.map((entry) => (
              <div key={entry.severity} className="flex items-center gap-2">
                <span className="w-24 truncate text-xs text-text-muted">{titleCase(entry.severity)}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-brand-gold"
                    style={{ width: `${Math.min(100, entry.count * 12)}%` }}
                  />
                </div>
                <span className="w-6 text-end text-xs font-semibold text-text tabular">{entry.count}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      {has("agent:view") && (
        <InfoNote icon={<Gauge className="h-3.5 w-3.5" />} tone="neutral">
          {t("agents.providerNote")}
        </InfoNote>
      )}
    </div>
  );
}
