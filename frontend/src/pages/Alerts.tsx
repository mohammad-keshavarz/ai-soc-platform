import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Bell,
  Check,
  CheckCheck,
  Crosshair,
  ExternalLink,
  Search,
  ShieldX,
} from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Alert, Incident } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState, InfoNote, KeyValue } from "@/components/ui/Misc";
import { Card, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { DataTable, Pagination, type Column } from "@/components/ui/Table";
import { SeverityBadge, StatusBadge, Tag } from "@/components/ui/Badge";
import { Modal, ConfirmDialog } from "@/components/ui/Modal";
import { formatDateTime, formatNumber, relativeTime, titleCase } from "@/lib/utils";

const SEVERITIES = ["critical", "high", "medium", "low"];
const STATUSES = ["open", "acknowledged", "investigating", "closed", "false_positive"];

export default function AlertsPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { has } = useAuth();
  const [page, setPage] = useState(1);
  const [term, setTerm] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Alert | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);

  const params = useMemo(
    () => ({ page, size: 20, q: term || undefined, severity: severity || undefined, status: status || undefined, sort: "created_at", order: "desc" as const }),
    [page, term, severity, status],
  );

  const { data, isLoading } = useList<Alert>("alerts", "/alerts", params);

  const summary = useQuery({
    queryKey: ["alert-summary"],
    queryFn: () => api.get<{ by_severity: Record<string, number>; by_status: Record<string, number>; total_open: number }>("/alerts/summary"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) => api.patch<Alert>(`/alerts/${id}`, payload),
    onSuccess: (updated) => {
      toast.success(t("common.updated"));
      setSelected((current) => (current && current.id === updated.id ? updated : current));
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      queryClient.invalidateQueries({ queryKey: ["alert-summary"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const promoteMutation = useMutation({
    mutationFn: (alert: Alert) =>
      api.post<Incident>(`/alerts/${alert.id}/promote`, {
        title: alert.title,
        description: alert.description,
        severity: alert.severity,
        priority: alert.severity === "critical" ? "P1" : alert.severity === "high" ? "P2" : "P3",
        category: "other",
        asset_id: alert.asset_id,
        mitre_tactics: alert.mitre_tactics,
        alert_ids: [alert.id],
      }),
    onSuccess: (incident) => {
      toast.success(t("alerts.promoted"));
      setSelected(null);
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      navigate(`/incidents/${incident.id}`);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const closeMutation = useMutation({
    mutationFn: (alert: Alert) => api.post<{ status: string }>(`/alerts/${alert.id}/close`),
    onSuccess: () => {
      toast.info(t("approvals.title"));
      setCloseOpen(false);
      setSelected(null);
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const columns: Column<Alert>[] = [    { key: "severity", header: t("common.severity"), width: "110px", render: (alert) => <SeverityBadge severity={alert.severity} /> },
    {
      key: "title",
      header: t("alerts.title"),
      render: (alert) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-text">{alert.title}</p>
          <p className="truncate text-[11px] text-text-subtle">{alert.rule_name ?? alert.source}</p>
        </div>
      ),
    },
    { key: "status", header: t("common.status"), render: (alert) => <StatusBadge status={alert.status} /> },
    {
      key: "risk",
      header: t("alerts.riskScore"),
      render: (alert) => (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-surface-muted">
            <div
              className={`h-full rounded-full ${alert.risk_score >= 80 ? "bg-critical" : alert.risk_score >= 60 ? "bg-high" : "bg-medium"}`}
              style={{ width: `${Math.min(100, alert.risk_score)}%` }}
            />
          </div>
          <span className="text-[11px] text-text-muted tabular">{Math.round(alert.risk_score)}</span>
        </div>
      ),
    },
    {
      key: "confidence",
      header: t("alerts.confidence"),
      render: (alert) => <span className="text-[11px] text-text-muted tabular">{alert.confidence}%</span>,
    },
    {
      key: "created",
      header: t("common.created_at"),
      render: (alert) => <span className="whitespace-nowrap text-[11px] text-text-muted">{relativeTime(alert.created_at, locale)}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title={t("alerts.title")} subtitle={t("alerts.subtitle")} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {SEVERITIES.map((value) => (
          <StatCard
            key={value}
            label={t(`severity.${value}`)}
            value={formatNumber(summary.data?.by_severity[value] ?? 0, locale)}
            tone={value === "critical" ? "critical" : value === "high" ? "high" : "default"}
            icon={<Bell className="h-4 w-4" />}
            onClick={() => { setSeverity(severity === value ? "" : value); setPage(1); }}
          />
        ))}
        <StatCard label={t("common.total")} value={formatNumber(summary.data?.total_open ?? 0, locale)} icon={<Crosshair className="h-4 w-4" />} />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-subtle" />
            <Input value={term} onChange={(e) => { setTerm(e.target.value); setPage(1); }} placeholder={t("common.searchPlaceholder")} className="h-9 ps-8 text-xs" />
          </div>
          <Select value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1); }} className="h-9 w-auto min-w-[130px] text-xs">
            <option value="">{t("common.severity")}: {t("common.all")}</option>
            {SEVERITIES.map((value) => <option key={value} value={value}>{t(`severity.${value}`)}</option>)}
          </Select>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-9 w-auto min-w-[140px] text-xs">
            <option value="">{t("common.status")}: {t("common.all")}</option>
            {STATUSES.map((value) => <option key={value} value={value}>{t(`status.${value}`)}</option>)}
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(alert) => alert.id}
          loading={isLoading}
          onRowClick={(alert) => setSelected(alert)}
          empty={<EmptyState icon={<Bell className="h-5 w-5" />} title={t("alerts.emptyTitle")} hint={t("alerts.emptyHint")} />}
        />
        {data && data.total > 0 && <Pagination page={data.page} pages={data.pages} total={data.total} size={data.size} onPage={setPage} />}
      </Card>

      <AlertDetail
        alert={selected}
        onClose={() => setSelected(null)}
        canManage={has("alert:manage")}
        canPromote={has("incident:manage")}
        onStatus={(status) => selected && updateMutation.mutate({ id: selected.id, payload: { status } })}
        onPromote={() => selected && promoteMutation.mutate(selected)}
        onCloseRequest={() => setCloseOpen(true)}
        promoting={promoteMutation.isPending}
      />

      <ConfirmDialog
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        onConfirm={() => selected && closeMutation.mutate(selected)}
        title={t("alerts.closeAlert")}
        message={t("approvals.approveConfirm")}
        confirmLabel={t("common.confirm")}
        loading={closeMutation.isPending}
      />
    </div>
  );
}

function AlertDetail({
  alert,
  onClose,
  canManage,
  canPromote,
  onStatus,
  onPromote,
  onCloseRequest,
  promoting,
}: {
  alert: Alert | null;
  onClose: () => void;
  canManage: boolean;
  canPromote: boolean;
  onStatus: (status: string) => void;
  onPromote: () => void;
  onCloseRequest: () => void;
  promoting: boolean;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;

  const events = useQuery({
    queryKey: ["alert-events", alert?.id],
    queryFn: () => api.get<Record<string, unknown>[]>(`/alerts/${alert?.id}/events`),
    enabled: Boolean(alert?.id),
  });

  if (!alert) return null;

  return (
    <Modal
      open={Boolean(alert)}
      onClose={onClose}
      title={alert.title}
      description={alert.rule_name ? `${t("alerts.rule")}: ${alert.rule_name}` : alert.source}
      size="lg"
      footer={
        canManage ? (
          <>
            <Button variant="ghost" onClick={onCloseRequest}>{t("alerts.closeAlert")}</Button>
            <Button variant="outline" onClick={() => onStatus("false_positive")} icon={<ShieldX className="h-3.5 w-3.5" />}>
              {t("alerts.falsePositive")}
            </Button>
            {alert.status === "open" && (
              <Button variant="secondary" onClick={() => onStatus("acknowledged")} icon={<Check className="h-3.5 w-3.5" />}>
                {t("alerts.ack")}
              </Button>
            )}
            {alert.status !== "investigating" && (
              <Button variant="secondary" onClick={() => onStatus("investigating")} icon={<CheckCheck className="h-3.5 w-3.5" />}>
                {t("alerts.investigate")}
              </Button>
            )}
            {canPromote && !alert.incident_id && (
              <Button variant="primary" onClick={onPromote} loading={promoting} icon={<ExternalLink className="h-3.5 w-3.5" />}>
                {t("alerts.promote")}
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={alert.severity} />
          <StatusBadge status={alert.status} />
          {alert.mitre_tactics.map((tactic) => <Tag key={tactic}>{tactic}</Tag>)}
        </div>

        {alert.description && <p className="rounded-xl border border-border bg-surface-muted/50 p-3 text-xs leading-relaxed text-text-muted">{alert.description}</p>}

        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <KeyValue label={t("alerts.riskScore")} value={`${Math.round(alert.risk_score)}/100`} />
          <KeyValue label={t("alerts.confidence")} value={`${alert.confidence}%`} />
          <KeyValue label={t("common.created_at")} value={formatDateTime(alert.created_at, locale)} />
          <KeyValue label={t("common.updated_at")} value={formatDateTime(alert.updated_at, locale)} />
        </dl>

        {Object.keys(alert.entities ?? {}).length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-text-subtle">{t("alerts.entities")}</p>
            <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-surface-muted p-3 font-mono text-[11px] text-text-muted">
              {JSON.stringify(alert.entities, null, 2)}
            </pre>
          </div>
        )}

        <div>
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-text-subtle">
            {t("alerts.relatedEvents")} · {events.data?.length ?? 0}
          </p>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {events.data?.length === 0 && <p className="text-xs text-text-subtle">{t("siem.noEvents")}</p>}
            {events.data?.map((event) => (
              <div key={String(event.id)} className="rounded-lg border border-border bg-bg-elevated p-2.5">
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={String(event.severity)} />
                  <span className="text-[11px] font-medium text-text">{String(event.event_type)}</span>
                  <span className="ms-auto text-[10px] text-text-subtle">{formatDateTime(String(event.timestamp), locale)}</span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-text-muted">{String(event.message ?? "")}</p>
                <p className="mt-1 text-[10px] text-text-subtle">
                  {String(event.src_ip ?? "—")} → {String(event.dst_ip ?? "—")} · {String(event.host ?? "—")}
                </p>
              </div>
            ))}
          </div>
        </div>

        {alert.incident_id && (
          <InfoNote>{titleCase("incident")}: {alert.incident_id}</InfoNote>
        )}
      </div>
    </Modal>
  );
}
