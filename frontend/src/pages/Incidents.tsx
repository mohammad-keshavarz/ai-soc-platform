import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { FolderKanban, Plus, Search } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Asset, Incident, Page } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState } from "@/components/ui/Misc";
import { Card, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { DataTable, Pagination, type Column } from "@/components/ui/Table";
import { SeverityBadge, StatusBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime, formatNumber, relativeTime, titleCase } from "@/lib/utils";

const SEVERITIES = ["critical", "high", "medium", "low"];
const STATUSES = ["new", "triage", "investigating", "contained", "resolved", "closed"];
const PRIORITIES = ["P1", "P2", "P3", "P4"];
const CATEGORIES = ["phishing", "malware", "credential-access", "data-exfiltration", "insider-threat", "vulnerability", "availability", "other"];

export default function IncidentsPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [page, setPage] = useState(1);
  const [term, setTerm] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    severity: "high",
    priority: "P3",
    category: "other",
    asset_id: "",
  });

  const params = useMemo(
    () => ({ page, size: 20, q: term || undefined, severity: severity || undefined, status: status || undefined, sort: "created_at", order: "desc" as const }),
    [page, term, severity, status],
  );

  const { data, isLoading } = useList<Incident>("incidents", "/incidents", params);

  const summary = useQuery({
    queryKey: ["incident-summary"],
    queryFn: () => api.get<{ by_status: Record<string, number>; by_severity: Record<string, number>; open_total: number }>("/incidents/summary"),
  });

  const assets = useQuery({
    queryKey: ["assets", "picker"],
    queryFn: () => api.get<Page<Asset>>("/assets", { size: 200, sort: "name", order: "asc" }),
    enabled: open,
  });

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<Incident>("/incidents", payload),
    onSuccess: (incident) => {
      toast.success(t("common.created"));
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["incident-summary"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      navigate(`/incidents/${incident.id}`);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const columns: Column<Incident>[] = [
    {
      key: "title",
      header: t("incidents.title"),
      render: (incident) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-text">{incident.title}</p>
          <p className="font-mono text-[11px] text-text-subtle">{incident.reference}</p>
        </div>
      ),
    },
    { key: "severity", header: t("common.severity"), render: (i) => <SeverityBadge severity={i.severity} /> },
    {
      key: "priority",
      header: t("incidents.priority"),
      render: (i) => (
        <span className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${i.priority === "P1" ? "border-critical/30 bg-critical/10 text-critical" : i.priority === "P2" ? "border-high/30 bg-high/10 text-high" : "border-border bg-surface-muted text-text-muted"}`}>
          {i.priority}
        </span>
      ),
    },
    { key: "status", header: t("common.status"), render: (i) => <StatusBadge status={i.status} /> },
    { key: "category", header: t("incidents.category"), render: (i) => <span className="text-xs text-text-muted">{titleCase(i.category)}</span> },
    {
      key: "detected",
      header: t("incidents.detected"),
      render: (i) => <span className="whitespace-nowrap text-[11px] text-text-muted">{relativeTime(i.detected_at ?? i.created_at, locale)}</span>,
    },
    {
      key: "sla",
      header: t("incidents.slaDue"),
      render: (i) => (
        <span className={`whitespace-nowrap text-[11px] ${i.sla_due_at && new Date(i.sla_due_at) < new Date() && !["resolved", "closed"].includes(i.status) ? "font-medium text-critical" : "text-text-muted"}`}>
          {formatDateTime(i.sla_due_at, locale)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("incidents.title")}
        subtitle={t("incidents.subtitle")}
        actions={
          has("incident:manage") ? (
            <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setOpen(true)}>
              {t("incidents.add")}
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SEVERITIES.map((value) => (
          <StatCard
            key={value}
            label={t(`severity.${value}`)}
            value={formatNumber(summary.data?.by_severity[value] ?? 0, locale)}
            tone={value === "critical" ? "critical" : value === "high" ? "high" : "default"}
            icon={<FolderKanban className="h-4 w-4" />}
            onClick={() => { setSeverity(severity === value ? "" : value); setPage(1); }}
          />
        ))}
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
          rowKey={(incident) => incident.id}
          loading={isLoading}
          onRowClick={(incident) => navigate(`/incidents/${incident.id}`)}
          empty={
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title={t("incidents.emptyTitle")}
              hint={t("incidents.emptyHint")}
              action={
                <Link to="/alerts" className="text-xs text-brand-gold hover:underline">
                  {t("alerts.title")}
                </Link>
              }
            />
          }
        />
        {data && data.total > 0 && <Pagination page={data.page} pages={data.pages} total={data.total} size={data.size} onPage={setPage} />}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("incidents.add")}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={() => {
                if (form.title.trim().length < 3) return toast.error(t("common.required"));
                createMutation.mutate({
                  title: form.title,
                  description: form.description || null,
                  severity: form.severity,
                  priority: form.priority,
                  category: form.category,
                  asset_id: form.asset_id || null,
                });
              }}
            >
              {t("common.create")}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("incidents.title")} required className="sm:col-span-2">
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t("incidents.emptyTitle")} />
          </Field>
          <Field label={t("common.severity")}>
            <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              {SEVERITIES.map((value) => <option key={value} value={value}>{t(`severity.${value}`)}</option>)}
            </Select>
          </Field>
          <Field label={t("incidents.priority")}>
            <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {PRIORITIES.map((value) => <option key={value} value={value}>{value}</option>)}
            </Select>
          </Field>
          <Field label={t("incidents.category")}>
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </Select>
          </Field>
          <Field label={t("assets.title")}>
            <Select value={form.asset_id} onChange={(e) => setForm({ ...form, asset_id: e.target.value })}>
              <option value="">{t("common.none")}</option>
              {assets.data?.items.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
            </Select>
          </Field>
          <Field label={t("common.description")} className="sm:col-span-2">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
