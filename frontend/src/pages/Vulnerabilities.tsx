import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertTriangle, Bug, Plus, Search } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Asset, Page, Vulnerability } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, ErrorState } from "@/components/ui/Misc";
import { Card, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { DataTable, Pagination, type Column } from "@/components/ui/Table";
import { SeverityBadge, StatusBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatDate, titleCase } from "@/lib/utils";

const SEVERITIES = ["critical", "high", "medium", "low", "info"];
const STATUSES = ["open", "in_progress", "remediated", "accepted", "false_positive"];

export default function VulnerabilitiesPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [page, setPage] = useState(1);
  const [term, setTerm] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    cve_id: "",
    severity: "high",
    cvss_score: "",
    status: "open",
    description: "",
    remediation: "",
    due_at: "",
    exploit_available: false,
    asset_ids: [] as string[],
  });

  const params = useMemo(
    () => ({
      page,
      size: 20,
      q: term || undefined,
      severity: severity || undefined,
      status: status || undefined,
      sort: "severity",
      order: "asc" as const,
    }),
    [page, term, severity, status],
  );

  const { data, isLoading, error } = useList<Vulnerability>("vulnerabilities", "/vulnerabilities", params);

  const summary = useQuery({
    queryKey: ["vuln-summary"],
    queryFn: () =>
      api.get<{ by_severity: Record<string, number>; by_status: Record<string, number>; total: number; exploitable: number; overdue: number }>(
        "/vulnerabilities/summary",
      ),
  });

  const assets = useQuery({
    queryKey: ["assets", "picker"],
    queryFn: () => api.get<Page<Asset>>("/assets", { size: 200, sort: "name", order: "asc" }),
    enabled: createOpen,
  });

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<Vulnerability>("/vulnerabilities", payload),
    onSuccess: () => {
      toast.success(t("common.created"));
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ["vulnerabilities"] });
      queryClient.invalidateQueries({ queryKey: ["vuln-summary"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      api.patch<Vulnerability>(`/vulnerabilities/${id}`, payload),
    onSuccess: () => {
      toast.success(t("common.updated"));
      queryClient.invalidateQueries({ queryKey: ["vulnerabilities"] });
      queryClient.invalidateQueries({ queryKey: ["vuln-summary"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const columns: Column<Vulnerability>[] = [
    {
      key: "title",
      header: t("vulns.title"),
      render: (vuln) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-text">{vuln.title}</p>
          <p className="text-[11px] text-text-subtle">
            {vuln.cve_id ?? t("common.none")} · {vuln.category ? titleCase(vuln.category) : titleCase(vuln.source)}
          </p>
        </div>
      ),
    },
    { key: "severity", header: t("common.severity"), render: (v) => <SeverityBadge severity={v.severity} /> },
    {
      key: "cvss",
      header: t("vulns.cvss"),
      render: (v) => <span className={`text-xs tabular ${(v.cvss_score ?? 0) >= 9 ? "font-semibold text-critical" : "text-text-muted"}`}>{v.cvss_score?.toFixed(1) ?? "—"}</span>,
    },
    {
      key: "status",
      header: t("common.status"),
      render: (v) =>
        has("vuln:manage") ? (
          <select
            value={v.status}
            onChange={(event) => updateMutation.mutate({ id: v.id, payload: { status: event.target.value } })}
            className="h-7 rounded-md border border-border bg-bg-elevated px-1.5 text-[11px] text-text"
          >
            {STATUSES.map((value) => <option key={value} value={value}>{t(`status.${value}`)}</option>)}
          </select>
        ) : (
          <StatusBadge status={v.status} />
        ),
    },
    {
      key: "exploit",
      header: t("vulns.exploit"),
      render: (v) =>
        v.exploit_available ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-critical">
            <AlertTriangle className="h-3 w-3" /> {t("common.yes")}
          </span>
        ) : (
          <span className="text-[11px] text-text-subtle">{t("common.no")}</span>
        ),
    },
    {
      key: "assets",
      header: t("vulns.affected"),
      render: (v) => <span className="text-xs text-text-muted tabular">{v.affected_assets}</span>,
    },
    {
      key: "due",
      header: t("vulns.due"),
      render: (v) => (
        <span className={`whitespace-nowrap text-[11px] ${v.due_at && new Date(v.due_at) < new Date() && v.status === "open" ? "text-critical" : "text-text-muted"}`}>
          {formatDate(v.due_at, locale)}
        </span>
      ),
    },
  ];

  if (error) return <ErrorState message={errorMessage(error)} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("vulns.title")}
        subtitle={t("vulns.subtitle")}
        actions={
          has("vuln:manage") ? (
            <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateOpen(true)}>
              {t("vulns.add")}
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {SEVERITIES.map((value) => (
          <StatCard
            key={value}
            label={t(`severity.${value}`)}
            value={summary.data?.by_severity[value] ?? 0}
            tone={value === "critical" ? "critical" : value === "high" ? "high" : "default"}
            icon={<Bug className="h-4 w-4" />}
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
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-9 w-auto min-w-[130px] text-xs">
            <option value="">{t("common.status")}: {t("common.all")}</option>
            {STATUSES.map((value) => <option key={value} value={value}>{t(`status.${value}`)}</option>)}
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(v) => v.id}
          loading={isLoading}
          empty={
            <div className="py-12 text-center">
              <Bug className="mx-auto mb-2 h-6 w-6 text-text-subtle" />
              <p className="text-sm font-medium text-text">{t("vulns.emptyTitle")}</p>
              <p className="mt-1 text-xs text-text-muted">{t("vulns.emptyHint")}</p>
            </div>
          }
        />
        {data && data.total > 0 && <Pagination page={data.page} pages={data.pages} total={data.total} size={data.size} onPage={setPage} />}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t("vulns.add")}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>{t("common.cancel")}</Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={() => {
                if (!form.title.trim()) return toast.error(t("common.required"));
                createMutation.mutate({
                  title: form.title,
                  cve_id: form.cve_id || null,
                  severity: form.severity,
                  cvss_score: form.cvss_score ? Number(form.cvss_score) : null,
                  status: form.status,
                  description: form.description || null,
                  remediation: form.remediation || null,
                  due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
                  exploit_available: form.exploit_available,
                  asset_ids: form.asset_ids,
                  source: "manual",
                });
              }}
            >
              {t("common.create")}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("vulns.title")} required className="sm:col-span-2">
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label={t("vulns.cve")}>
            <Input value={form.cve_id} onChange={(e) => setForm({ ...form, cve_id: e.target.value })} placeholder="CVE-2026-0001" />
          </Field>
          <Field label={t("vulns.cvss")}>
            <Input type="number" min={0} max={10} step={0.1} value={form.cvss_score} onChange={(e) => setForm({ ...form, cvss_score: e.target.value })} />
          </Field>
          <Field label={t("common.severity")}>
            <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              {SEVERITIES.map((value) => <option key={value} value={value}>{t(`severity.${value}`)}</option>)}
            </Select>
          </Field>
          <Field label={t("common.status")}>
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUSES.map((value) => <option key={value} value={value}>{t(`status.${value}`)}</option>)}
            </Select>
          </Field>
          <Field label={t("vulns.due")}>
            <Input type="date" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} />
          </Field>
          <Field label={t("vulns.exploit")}>
            <Select value={form.exploit_available ? "true" : "false"} onChange={(e) => setForm({ ...form, exploit_available: e.target.value === "true" })}>
              <option value="false">{t("common.no")}</option>
              <option value="true">{t("common.yes")}</option>
            </Select>
          </Field>
          <Field label={t("vulns.summary")} className="sm:col-span-2">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label={t("vulns.remediation")} className="sm:col-span-2">
            <Textarea value={form.remediation} onChange={(e) => setForm({ ...form, remediation: e.target.value })} />
          </Field>
          <Field label={t("vulns.affected")} className="sm:col-span-2" hint="Ctrl/Cmd click to select multiple">
            <select
              multiple
              value={form.asset_ids}
              onChange={(event) =>
                setForm({ ...form, asset_ids: Array.from(event.target.selectedOptions).map((option) => option.value) })
              }
              className="h-32 w-full rounded-xl border border-border bg-bg-elevated px-2 py-1 text-xs text-text"
            >
              {assets.data?.items.map((asset) => (
                <option key={asset.id} value={asset.id}>{asset.name} — {asset.ip_address ?? asset.hostname ?? ""}</option>
              ))}
            </select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
