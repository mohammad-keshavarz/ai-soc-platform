import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Link2, Plus, Radar, Search, Trash2, Upload } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Indicator } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState, KeyValue, InfoNote } from "@/components/ui/Misc";
import { Card, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { DataTable, Pagination, type Column } from "@/components/ui/Table";
import { SeverityBadge, StatusBadge, Tag, TlpBadge } from "@/components/ui/Badge";
import { Modal, ConfirmDialog } from "@/components/ui/Modal";
import { BarList } from "@/components/charts/Charts";
import { formatDateTime, formatNumber, relativeTime, titleCase } from "@/lib/utils";

const TYPES = ["ip", "domain", "url", "md5", "sha1", "sha256", "email", "filename", "registry"];
const SEVERITIES = ["critical", "high", "medium", "low", "info"];
const TLPS = ["white", "green", "amber", "red"];

export default function ThreatIntelPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [page, setPage] = useState(1);
  const [term, setTerm] = useState("");
  const [type, setType] = useState("");
  const [severity, setSeverity] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selected, setSelected] = useState<Indicator | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Indicator | null>(null);

  const params = useMemo(
    () => ({ page, size: 20, q: term || undefined, indicator_type: type || undefined, severity: severity || undefined, sort: "created_at", order: "desc" as const }),
    [page, term, type, severity],
  );

  const { data, isLoading } = useList<Indicator>("intel", "/intel", params);

  const summary = useQuery({
    queryKey: ["intel-summary"],
    queryFn: () => api.get<{ by_type: { name: string; count: number }[]; by_severity: Record<string, number>; total: number; high_confidence: number }>("/intel/summary"),
  });

  const enrichMutation = useMutation({
    mutationFn: (indicator: Indicator) => api.post<Indicator>(`/intel/${indicator.id}/enrich`),
    onSuccess: (updated) => {
      toast.success(`${t("intel.enrich")} — ${updated.enrichment.local_event_matches ?? 0} ${t("intel.matches").toLowerCase()}`);
      setSelected(updated);
      queryClient.invalidateQueries({ queryKey: ["intel"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (indicator: Indicator) => api.del(`/intel/${indicator.id}`),
    onSuccess: () => {
      toast.success(t("common.deleted"));
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["intel"] });
      queryClient.invalidateQueries({ queryKey: ["intel-summary"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const columns: Column<Indicator>[] = [
    { key: "type", header: t("intel.type"), render: (item) => <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] uppercase text-text-muted">{item.indicator_type}</span> },
    {
      key: "value",
      header: t("intel.value"),
      render: (item) => (
        <button onClick={() => setSelected(item)} className="max-w-[280px] truncate text-start font-mono text-xs text-text hover:text-brand-gold" title={item.value}>
          {item.value}
        </button>
      ),
    },
    { key: "severity", header: t("common.severity"), render: (item) => <SeverityBadge severity={item.severity} /> },
    {
      key: "confidence",
      header: t("intel.confidence"),
      render: (item) => (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-12 overflow-hidden rounded-full bg-surface-muted">
            <div className={`h-full rounded-full ${item.confidence >= 80 ? "bg-success" : item.confidence >= 50 ? "bg-medium" : "bg-text-subtle"}`} style={{ width: `${item.confidence}%` }} />
          </div>
          <span className="text-[11px] text-text-muted tabular">{item.confidence}</span>
        </div>
      ),
    },
    { key: "tlp", header: t("intel.tlp"), render: (item) => <TlpBadge tlp={item.tlp} /> },
    { key: "source", header: t("intel.source"), render: (item) => <span className="text-[11px] text-text-muted">{item.source}</span> },
    {
      key: "matches",
      header: t("intel.matches"),
      render: (item) => (
        <span className={`text-xs tabular ${Number(item.enrichment?.local_event_matches ?? 0) > 0 ? "font-semibold text-high" : "text-text-subtle"}`}>
          {String(item.enrichment?.local_event_matches ?? "—")}
        </span>
      ),
    },
    { key: "last_seen", header: t("intel.lastSeen"), render: (item) => <span className="whitespace-nowrap text-[11px] text-text-muted">{relativeTime(item.last_seen, locale)}</span> },
    {
      key: "actions",
      header: "",
      render: (item) => (
        <div className="flex items-center justify-end gap-1">
          {has("intel:manage") && (
            <>
              <Button size="icon" variant="ghost" onClick={() => enrichMutation.mutate(item)} aria-label={t("intel.enrich")}>
                <Link2 className="h-3.5 w-3.5" />
              </Button>
              <Button size="icon" variant="ghost" onClick={() => setDeleteTarget(item)} aria-label={t("common.delete")}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("intel.title")}
        subtitle={t("intel.subtitle")}
        actions={
          has("intel:manage") ? (
            <>
              <Button size="sm" variant="outline" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => setImportOpen(true)}>
                {t("intel.import")}
              </Button>
              <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setAddOpen(true)}>
                {t("intel.add")}
              </Button>
            </>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {SEVERITIES.slice(0, 4).map((value) => (
          <StatCard
            key={value}
            label={t(`severity.${value}`)}
            value={formatNumber(summary.data?.by_severity[value] ?? 0, locale)}
            tone={value === "critical" ? "critical" : value === "high" ? "high" : "default"}
            icon={<Radar className="h-4 w-4" />}
            onClick={() => { setSeverity(severity === value ? "" : value); setPage(1); }}
          />
        ))}
        <StatCard label={t("intel.highConfidence")} value={formatNumber(summary.data?.high_confidence ?? 0, locale)} tone="low" icon={<Link2 className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <Card>
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-subtle" />
              <Input value={term} onChange={(e) => { setTerm(e.target.value); setPage(1); }} placeholder={t("common.searchPlaceholder")} className="h-9 ps-8 text-xs" />
            </div>
            <Select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className="h-9 w-auto min-w-[120px] text-xs">
              <option value="">{t("intel.type")}</option>
              {TYPES.map((value) => <option key={value} value={value}>{t(`intel.types.${value}`)}</option>)}
            </Select>
            <Select value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1); }} className="h-9 w-auto min-w-[120px] text-xs">
              <option value="">{t("common.severity")}</option>
              {SEVERITIES.map((value) => <option key={value} value={value}>{t(`severity.${value}`)}</option>)}
            </Select>
          </div>
          <DataTable
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(item) => item.id}
            loading={isLoading}
            dense
            empty={<EmptyState icon={<Radar className="h-5 w-5" />} title={t("intel.emptyTitle")} hint={t("intel.emptyHint")} />}
          />
          {data && data.total > 0 && <Pagination page={data.page} pages={data.pages} total={data.total} size={data.size} onPage={setPage} />}
        </Card>

        <Card>
          <div className="border-b border-border px-4 py-3 text-sm font-semibold text-text">{t("intel.byType")}</div>
          <div className="p-4">
            <BarList items={summary.data?.by_type ?? []} emptyLabel={t("intel.emptyTitle")} />
          </div>
        </Card>
      </div>

      <IndicatorModal open={addOpen} onClose={() => setAddOpen(false)} />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.value ?? ""} description={selected ? titleCase(selected.indicator_type) : ""} size="lg">
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={selected.severity} />
              <StatusBadge status={selected.status} />
              <TlpBadge tlp={selected.tlp} />
              {selected.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
            </div>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <KeyValue label={t("intel.confidence")} value={`${selected.confidence}%`} />
              <KeyValue label={t("intel.source")} value={selected.source} />
              <KeyValue label={t("intel.actor")} value={selected.actor} />
              <KeyValue label={t("intel.campaign")} value={selected.campaign} />
              <KeyValue label={t("intel.killChain")} value={selected.kill_chain} />
              <KeyValue label={t("intel.firstSeen")} value={formatDateTime(selected.first_seen, locale)} />
              <KeyValue label={t("intel.lastSeen")} value={formatDateTime(selected.last_seen, locale)} />
            </dl>
            {selected.description && <p className="rounded-lg border border-border bg-surface-muted/50 p-3 text-xs text-text-muted">{selected.description}</p>}
            <div>
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-text-subtle">{t("intel.enrichment")}</p>
              <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-surface-muted p-3 font-mono text-[11px] text-text-muted">
                {JSON.stringify(selected.enrichment ?? {}, null, 2)}
              </pre>
            </div>
            {has("intel:manage") && (
              <div className="flex justify-end">
                <Button size="sm" variant="primary" icon={<Link2 className="h-3.5 w-3.5" />} loading={enrichMutation.isPending} onClick={() => enrichMutation.mutate(selected)}>
                  {t("intel.enrich")}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
        title={t("common.delete")}
        message={`${t("common.confirmDelete")} ${t("common.irreversible")}`}
        confirmLabel={t("common.delete")}
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

function IndicatorModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    indicator_type: "ip",
    value: "",
    confidence: 60,
    severity: "high",
    source: "manual",
    description: "",
    tlp: "amber",
    actor: "",
    campaign: "",
    tags: "",
  });

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<Indicator>("/intel", payload),
    onSuccess: () => {
      toast.success(t("common.created"));
      onClose();
      setForm({ ...form, value: "", description: "", actor: "", campaign: "", tags: "" });
      queryClient.invalidateQueries({ queryKey: ["intel"] });
      queryClient.invalidateQueries({ queryKey: ["intel-summary"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("intel.add")}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            onClick={() => {
              if (form.value.trim().length < 2) return toast.error(t("common.required"));
              mutation.mutate({
                ...form,
                description: form.description || null,
                actor: form.actor || null,
                campaign: form.campaign || null,
                tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
              });
            }}
          >
            {t("common.create")}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("intel.type")}>
          <Select value={form.indicator_type} onChange={(e) => setForm({ ...form, indicator_type: e.target.value })}>
            {TYPES.map((value) => <option key={value} value={value}>{t(`intel.types.${value}`)}</option>)}
          </Select>
        </Field>
        <Field label={t("intel.value")} required>
          <Input value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="font-mono" placeholder="198.51.100.23" />
        </Field>
        <Field label={t("common.severity")}>
          <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
            {SEVERITIES.map((value) => <option key={value} value={value}>{t(`severity.${value}`)}</option>)}
          </Select>
        </Field>
        <Field label={t("intel.confidence")}>
          <Input type="number" min={0} max={100} value={form.confidence} onChange={(e) => setForm({ ...form, confidence: Number(e.target.value) })} />
        </Field>
        <Field label={t("intel.tlp")}>
          <Select value={form.tlp} onChange={(e) => setForm({ ...form, tlp: e.target.value })}>
            {TLPS.map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}
          </Select>
        </Field>
        <Field label={t("intel.source")}>
          <Input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
        </Field>
        <Field label={t("intel.actor")}><Input value={form.actor} onChange={(e) => setForm({ ...form, actor: e.target.value })} /></Field>
        <Field label={t("intel.campaign")}><Input value={form.campaign} onChange={(e) => setForm({ ...form, campaign: e.target.value })} /></Field>
        <Field label={t("intel.tags")} className="sm:col-span-2" hint="comma separated">
          <Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
        </Field>
        <Field label={t("common.description")} className="sm:col-span-2">
          <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [json, setJson] = useState(
    '[\n  { "indicator_type": "ip", "value": "203.0.113.66", "confidence": 85, "severity": "high", "source": "feed-import", "tlp": "amber" },\n  { "indicator_type": "domain", "value": "malicious.example", "confidence": 70, "severity": "medium", "source": "feed-import" }\n]',
  );

  const mutation = useMutation({
    mutationFn: (indicators: unknown[]) => api.post<{ created: number; skipped: number }>("/intel/import", { indicators }),
    onSuccess: (result) => {
      toast.success(`${result.created} created · ${result.skipped} skipped`);
      onClose();
      queryClient.invalidateQueries({ queryKey: ["intel"] });
      queryClient.invalidateQueries({ queryKey: ["intel-summary"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("intel.import")}
      description="JSON array of indicators. Duplicates are skipped."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            onClick={() => {
              try {
                const parsed = JSON.parse(json);
                if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("empty");
                mutation.mutate(parsed);
              } catch {
                toast.error("Provide a JSON array of indicators.");
              }
            }}
          >
            {t("intel.import")}
          </Button>
        </>
      }
    >
      <Field label="JSON">
        <Textarea value={json} onChange={(e) => setJson(e.target.value)} rows={12} className="font-mono text-xs" />
      </Field>
      <div className="mt-3">
        <InfoNote>{t("integrations.configHint")}</InfoNote>
      </div>
    </Modal>
  );
}
