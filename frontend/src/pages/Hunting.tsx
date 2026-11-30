import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Crosshair,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Zap,
} from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { DetectionRule, Event, HuntQuery, HuntResult, Page } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState, InfoNote } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea, Switch } from "@/components/ui/Field";
import { SeverityBadge, Tag } from "@/components/ui/Badge";
import { Modal, ConfirmDialog } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Misc";
import { formatDateTime, relativeTime, titleCase } from "@/lib/utils";

const EXAMPLES = [
  "event_type:auth_failure",
  "src_ip:198.51.100.23",
  "event_type:network_flow raw.bytes_out>50000000",
  "message~powershell",
  "host:web-prod-01.corp.local outcome:failure",
];

export default function HuntingPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState("hunt");
  return (
    <div>
      <PageHeader title={t("hunting.title")} subtitle={t("hunting.subtitle")} />
      <Tabs
        tabs={[
          { key: "hunt", label: t("hunting.title") },
          { key: "rules", label: t("dashboard.enabledRules") },
          { key: "mitre", label: "MITRE ATT&CK" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="mt-4">
        {tab === "hunt" && <HuntTab />}
        {tab === "rules" && <RulesTab />}
        {tab === "mitre" && <MitreTab />}
      </div>
    </div>
  );
}

function HuntTab() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("event_type:auth_failure");
  const [saveAs, setSaveAs] = useState("");
  const [result, setResult] = useState<HuntResult | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HuntQuery | null>(null);

  const hunts = useQuery({
    queryKey: ["hunts"],
    queryFn: () => api.get<HuntQuery[]>("/detections/hunts"),
  });

  const runMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<HuntResult>("/detections/hunts", payload),
    onSuccess: (data) => {
      setResult(data);
      if (saveAs.trim()) {
        queryClient.invalidateQueries({ queryKey: ["hunts"] });
        toast.success(t("hunting.save"));
        setSaveAs("");
      }
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (hunt: HuntQuery) => api.del(`/detections/hunts/${hunt.id}`),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["hunts"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div className="space-y-4">
        <Card>
          <CardHeader title={t("hunting.query")} subtitle={t("hunting.queryHint")} />
          <CardBody className="space-y-3">
            <Textarea value={query} onChange={(e) => setQuery(e.target.value)} rows={3} className="font-mono text-xs" placeholder={t("hunting.placeholder")} />
            <div className="flex flex-wrap items-center gap-2">
              <Input value={saveAs} onChange={(e) => setSaveAs(e.target.value)} placeholder={t("hunting.saveName")} className="h-9 max-w-[200px] text-xs" />
              <Button size="sm" variant="primary" icon={<Play className="h-3.5 w-3.5" />} loading={runMutation.isPending} onClick={() => runMutation.mutate({ query, limit: 200, save_as: saveAs.trim() || undefined })}>
                {t("hunting.run")}
              </Button>
              <span className="text-[11px] text-text-subtle">{t("hunting.examples")}:</span>
              {EXAMPLES.slice(0, 3).map((example) => (
                <button key={example} onClick={() => setQuery(example)} className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-text-muted hover:text-text">
                  {example}
                </button>
              ))}
            </div>
          </CardBody>
        </Card>

        {!result && <InfoNote icon={<Crosshair className="h-3.5 w-3.5" />}>{t("hunting.emptyHint")}</InfoNote>}

        {result && (
          <Card>
            <CardHeader
              title={t("hunting.matched", { count: result.matched })}
              subtitle={t("hunting.duration", { ms: result.duration_ms })}
            />
            {result.events.length === 0 ? (
              <EmptyState compact title={t("hunting.noMatches")} />
            ) : (
              <div className="max-h-[520px] overflow-auto divide-y divide-border/60">
                {result.events.map((event) => (
                  <EventRow key={event.id} event={event} locale={locale} />
                ))}
              </div>
            )}
          </Card>
        )}
      </div>

      <Card>
        <CardHeader title={t("hunting.saved")} />
        <div className="divide-y divide-border/60">
          {hunts.data?.length === 0 && <p className="px-4 py-8 text-center text-xs text-text-subtle">{t("hunting.emptyTitle")}</p>}
          {hunts.data?.map((hunt) => (
            <div key={hunt.id} className="group px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <button onClick={() => { setQuery(hunt.query); setResult(null); }} className="min-w-0 text-start">
                  <p className="truncate text-xs font-medium text-text hover:text-brand-gold">{hunt.name}</p>
                  <p className="truncate font-mono text-[10px] text-text-subtle">{hunt.query}</p>
                </button>
                <Button size="icon" variant="ghost" className="opacity-0 group-hover:opacity-100" onClick={() => setDeleteTarget(hunt)}>
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
              <p className="mt-1 text-[10px] text-text-subtle">
                {hunt.result_count} {t("common.results")} · {relativeTime(hunt.last_run_at, locale)}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
        title={t("hunting.deleteSaved")}
        message={`${t("common.confirmDelete")} ${t("common.irreversible")}`}
        confirmLabel={t("common.delete")}
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

function EventRow({ event, locale }: { event: Event; locale: string }) {
  return (
    <div className="px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={event.severity} />
        <span className="text-[11px] font-medium text-text">{event.event_type}</span>
        <span className="text-[10px] text-text-subtle">{event.source}</span>
        <span className="ms-auto text-[10px] text-text-subtle">{formatDateTime(event.timestamp, locale)}</span>
      </div>
      <p className="mt-1 truncate font-mono text-[11px] text-text-muted" title={event.message}>{event.message}</p>
      <p className="mt-0.5 text-[10px] text-text-subtle">
        {event.src_ip ?? "—"} → {event.dst_ip ?? "—"} · {event.host ?? "—"} · {event.user_name ?? "—"}
      </p>
    </div>
  );
}

function RulesTab() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    severity: "medium",
    tactics: "",
    logic: '{\n  "conditions": [\n    { "field": "event_type", "op": "equals", "value": "auth_failure" }\n  ],\n  "threshold": { "count": 5, "window_minutes": 10 }\n}',
  });

  const { data, isLoading } = useList<DetectionRule>("detection-rules", "/detections/rules", { page, size: 50, sort: "name", order: "asc" });

  const toggleMutation = useMutation({
    mutationFn: ({ rule, enabled }: { rule: DetectionRule; enabled: boolean }) => api.patch<DetectionRule>(`/detections/rules/${rule.id}`, { enabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["detection-rules"] }),
    onError: (err) => toast.error(errorMessage(err)),
  });

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<DetectionRule>("/detections/rules", payload),
    onSuccess: () => {
      toast.success(t("common.created"));
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["detection-rules"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const runMutation = useMutation({
    mutationFn: () => api.post<{ evaluated: number; alerts_created: number }>("/detections/run?hours=24"),
    onSuccess: (result) => {
      toast.success(`${result.evaluated} evaluated · ${result.alerts_created} alerts`);
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-text-muted">{data?.total ?? 0} {t("dashboard.enabledRules")}</p>
        <div className="flex gap-2">
          {has("detection:manage") && (
            <>
              <Button size="sm" variant="outline" icon={<Zap className="h-3.5 w-3.5" />} loading={runMutation.isPending} onClick={() => runMutation.mutate()}>
                {t("common.run")} (24h)
              </Button>
              <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setOpen(true)}>
                {t("common.add")}
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {isLoading && Array.from({ length: 4 }).map((_, index) => <Card key={index}><div className="skeleton m-4 h-24 rounded-lg" /></Card>)}
        {data?.items.map((rule) => (
          <Card key={rule.id}>
            <CardBody className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text">{rule.name}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-text-muted">{rule.description}</p>
                </div>
                <SeverityBadge severity={rule.severity} />
              </div>
              <div className="flex flex-wrap gap-1">
                {rule.mitre_tactics.map((tactic) => <Tag key={tactic}>{tactic}</Tag>)}
                {rule.mitre_techniques.map((technique) => <Tag key={technique}>{technique}</Tag>)}
              </div>
              <div className="flex items-center justify-between border-t border-border pt-2 text-[10px] text-text-subtle">
                <span>{rule.matches_count} matches · {rule.last_match_at ? relativeTime(rule.last_match_at) : t("common.never")}</span>
                <Switch
                  checked={rule.enabled}
                  disabled={!has("detection:manage")}
                  onChange={(enabled) => toggleMutation.mutate({ rule, enabled })}
                  label={rule.enabled ? t("common.enabled") : t("common.disabled")}
                />
              </div>
            </CardBody>
          </Card>
        ))}
        {data?.items.length === 0 && <Card className="lg:col-span-2"><EmptyState title={t("common.noData")} /></Card>}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("common.add")}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={() => {
                try {
                  const logic = JSON.parse(form.logic);
                  if (!form.name.trim()) throw new Error("name");
                  createMutation.mutate({
                    name: form.name,
                    description: form.description || null,
                    severity: form.severity,
                    language: "simple",
                    logic,
                    mitre_tactics: form.tactics.split(",").map((item) => item.trim()).filter(Boolean),
                    enabled: true,
                  });
                } catch {
                  toast.error("Provide a rule name and valid logic JSON.");
                }
              }}
            >
              {t("common.create")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("common.name")} required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t("common.description")}>
            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label={t("common.severity")}>
            <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              {["critical", "high", "medium", "low", "info"].map((value) => <option key={value} value={value}>{t(`severity.${value}`)}</option>)}
            </Select>
          </Field>
          <Field label="MITRE tactics" hint="comma separated">
            <Input value={form.tactics} onChange={(e) => setForm({ ...form, tactics: e.target.value })} placeholder="Credential Access" />
          </Field>
          <Field label="Logic (JSON)">
            <Textarea value={form.logic} onChange={(e) => setForm({ ...form, logic: e.target.value })} rows={10} className="font-mono text-xs" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function MitreTab() {
  const { t } = useTranslation();
  const coverage = useQuery({
    queryKey: ["mitre-coverage"],
    queryFn: () => api.get<{ tactics: { name: string; rules: number; covered: boolean }[]; total_rules: number; covered_tactics: number }>("/detections/mitre"),
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card><CardBody><p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("dashboard.enabledRules")}</p><p className="mt-1 text-2xl font-semibold text-text">{coverage.data?.total_rules ?? 0}</p></CardBody></Card>
        <Card><CardBody><p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("dashboard.mitreCoverage")}</p><p className="mt-1 text-2xl font-semibold text-text">{coverage.data?.covered_tactics ?? 0}/14</p></CardBody></Card>
        <Card><CardBody><p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("common.total")}</p><p className="mt-1 text-2xl font-semibold text-text">{coverage.data?.tactics.reduce((sum, tactic) => sum + tactic.rules, 0) ?? 0}</p></CardBody></Card>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {coverage.data?.tactics.map((tactic) => (
          <div
            key={tactic.name}
            className={`flex items-center justify-between rounded-xl border px-3 py-2.5 ${tactic.covered ? "border-success/30 bg-success/8" : "border-border bg-surface"}`}
          >
            <div className="flex items-center gap-2">
              {tactic.covered ? <ShieldCheck className="h-3.5 w-3.5 text-success" /> : <span className="h-3.5 w-3.5 rounded-full border border-border" />}
              <span className="text-xs text-text">{tactic.name}</span>
            </div>
            <span className={`text-xs font-semibold tabular ${tactic.covered ? "text-success" : "text-text-subtle"}`}>{tactic.rules}</span>
          </div>
        ))}
      </div>
      <InfoNote>{t("agents.providerNote")}</InfoNote>
    </div>
  );
}
