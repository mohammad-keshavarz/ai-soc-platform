import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronUp,
  Plus,
  Play,
  ShieldAlert,
  Trash2,
  Workflow,
} from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Playbook, PlaybookRun, PlaybookStep } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState, InfoNote, Tabs } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea, Checkbox } from "@/components/ui/Field";
import { StatusBadge, Tag } from "@/components/ui/Badge";
import { Modal, ConfirmDialog } from "@/components/ui/Modal";
import { formatDateTime, relativeTime, titleCase } from "@/lib/utils";

const TRIGGERS = ["manual", "alert", "incident", "schedule", "webhook"];

export default function PlaybooksPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState("playbooks");
  return (
    <div>
      <PageHeader title={t("playbooks.title")} subtitle={t("playbooks.subtitle")} />
      <Tabs
        tabs={[
          { key: "playbooks", label: t("playbooks.title") },
          { key: "runs", label: t("playbooks.runs") },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="mt-4">{tab === "playbooks" ? <PlaybookList /> : <RunHistory />}</div>
    </div>
  );
}

function PlaybookList() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [page, setPage] = useState(1);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Playbook | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Playbook | null>(null);
  const [runTarget, setRunTarget] = useState<Playbook | null>(null);
  const [contextJson, setContextJson] = useState("{}");

  const { data, isLoading } = useList<Playbook>("playbooks", "/playbooks", { page, size: 12, sort: "created_at", order: "desc" });

  const catalog = useQuery({
    queryKey: ["playbook-catalog"],
    queryFn: () => api.get<{ actions: { action: string; description: string; requires_approval: boolean }[] }>("/playbooks/catalog"),
    staleTime: 300_000,
  });

  const runMutation = useMutation({
    mutationFn: ({ playbook, context }: { playbook: Playbook; context: Record<string, unknown> }) =>
      api.post<PlaybookRun>(`/playbooks/${playbook.id}/run`, { context }),
    onSuccess: (run) => {
      if (run.status === "awaiting_approval") {
        toast.info(t("playbooks.awaitingApproval"));
        queryClient.invalidateQueries({ queryKey: ["approvals"] });
      } else {
        toast.success(t("playbooks.runStarted"));
      }
      setRunTarget(null);
      queryClient.invalidateQueries({ queryKey: ["playbooks"] });
      queryClient.invalidateQueries({ queryKey: ["playbook-runs"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (playbook: Playbook) => api.del(`/playbooks/${playbook.id}`),
    onSuccess: () => {
      toast.success(t("common.deleted"));
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["playbooks"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-text-muted">{data?.total ?? 0} {t("playbooks.title")}</p>
        {has("playbook:manage") && (
          <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { setEditing(null); setEditorOpen(true); }}>
            {t("playbooks.add")}
          </Button>
        )}
      </div>

      {isLoading && <div className="grid gap-3 lg:grid-cols-2">{[0, 1, 2, 3].map((key) => <Card key={key}><div className="skeleton m-4 h-32 rounded-lg" /></Card>)}</div>}

      <div className="grid gap-3 lg:grid-cols-2">
        {data?.items.map((playbook) => (
          <Card key={playbook.id}>
            <CardBody className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-navy/10 text-brand-navy dark:bg-brand-gold/10 dark:text-brand-gold">
                    <Workflow className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text">{playbook.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-text-muted">{playbook.description}</p>
                  </div>
                </div>
                <StatusBadge status={playbook.enabled ? "enabled" : "disabled"} />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <Tag>{titleCase(playbook.category)}</Tag>
                <Tag>{titleCase(playbook.trigger)}</Tag>
                <Tag>v{playbook.version}</Tag>
                <Tag>{playbook.steps.length} {t("playbooks.steps")}</Tag>
                <Tag>{playbook.run_count} {t("playbooks.runs")}</Tag>
              </div>

              <div className="flex items-center justify-between border-t border-border pt-2.5">
                <span className="text-[10px] text-text-subtle">
                  {playbook.requires_approval ? t("playbooks.requiresApproval") : t("common.none")} · {relativeTime(playbook.updated_at, locale)}
                </span>
                <div className="flex gap-1.5">
                  {has("playbook:manage") && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => { setEditing(playbook); setEditorOpen(true); }}>{t("common.edit")}</Button>
                      <Button size="icon" variant="ghost" onClick={() => setDeleteTarget(playbook)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </>
                  )}
                  {has("playbook:run") && (
                    <Button size="sm" variant="secondary" icon={<Play className="h-3 w-3" />} disabled={!playbook.enabled} onClick={() => { setRunTarget(playbook); setContextJson("{}"); }}>
                      {t("common.run")}
                    </Button>
                  )}
                </div>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      {data?.items.length === 0 && !isLoading && (
        <Card><EmptyState icon={<Workflow className="h-5 w-5" />} title={t("playbooks.emptyTitle")} hint={t("playbooks.emptyHint")} /></Card>
      )}

      {editorOpen && (
        <PlaybookEditor
          open={editorOpen}
          playbook={editing}
          catalog={catalog.data?.actions ?? []}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            queryClient.invalidateQueries({ queryKey: ["playbooks"] });
          }}
        />
      )}

      <Modal
        open={Boolean(runTarget)}
        onClose={() => setRunTarget(null)}
        title={`${t("playbooks.run")} — ${runTarget?.name ?? ""}`}
        description={t("playbooks.requiresApproval")}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRunTarget(null)}>{t("common.cancel")}</Button>
            <Button
              variant="primary"
              icon={<Play className="h-3.5 w-3.5" />}
              loading={runMutation.isPending}
              onClick={() => {
                if (!runTarget) return;
                try {
                  const context = JSON.parse(contextJson || "{}");
                  runMutation.mutate({ playbook: runTarget, context });
                } catch {
                  toast.error("Context must be valid JSON.");
                }
              }}
            >
              {t("common.run")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            {runTarget?.steps.map((step, index) => (
              <div key={index} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-xs">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-muted text-[10px] text-text-muted">{index + 1}</span>
                <span className="flex-1 truncate text-text">{step.name}</span>
                <Tag>{step.action}</Tag>
                {step.requires_approval && <ShieldAlert className="h-3.5 w-3.5 text-high" />}
              </div>
            ))}
          </div>
          <Field label="Context (JSON)">
            <Textarea value={contextJson} onChange={(e) => setContextJson(e.target.value)} rows={4} className="font-mono text-xs" />
          </Field>
          <InfoNote tone="warning" icon={<ShieldAlert className="h-3.5 w-3.5" />}>{t("approvals.subtitle")}</InfoNote>
        </div>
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

function PlaybookEditor({
  open,
  playbook,
  catalog,
  onClose,
  onSaved,
}: {
  open: boolean;
  playbook: Playbook | null;
  catalog: { action: string; description: string; requires_approval: boolean }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: playbook?.name ?? "",
    description: playbook?.description ?? "",
    category: playbook?.category ?? "general",
    trigger: playbook?.trigger ?? "manual",
    enabled: playbook?.enabled ?? true,
    requires_approval: playbook?.requires_approval ?? true,
  });
  const [steps, setSteps] = useState<PlaybookStep[]>(
    playbook?.steps?.length
      ? playbook.steps
      : [{ name: "Notify responders", action: "notify", params: { message: "Playbook started." }, requires_approval: false }],
  );

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      playbook ? api.patch<Playbook>(`/playbooks/${playbook.id}`, payload) : api.post<Playbook>("/playbooks", payload),
    onSuccess: () => {
      toast.success(playbook ? t("common.updated") : t("common.created"));
      onSaved();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const updateStep = (index: number, patch: Partial<PlaybookStep>) => {
    setSteps((current) => current.map((step, i) => (i === index ? { ...step, ...patch } : step)));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={playbook ? t("common.edit") : t("playbooks.add")}
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            onClick={() => {
              if (!form.name.trim()) return toast.error(t("common.required"));
              mutation.mutate({ ...form, steps });
            }}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("common.name")} required className="sm:col-span-2">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t("common.description")} className="sm:col-span-2">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
          </Field>
          <Field label={t("playbooks.category")}>
            <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          </Field>
          <Field label={t("playbooks.trigger")}>
            <Select value={form.trigger} onChange={(e) => setForm({ ...form, trigger: e.target.value })}>
              {TRIGGERS.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </Select>
          </Field>
          <Checkbox label={t("common.enabled")} checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
          <Checkbox label={t("playbooks.requiresApproval")} checked={form.requires_approval} onChange={(e) => setForm({ ...form, requires_approval: e.target.checked })} />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-medium text-text-muted">{t("playbooks.steps")}</p>
            <Button
              size="sm"
              variant="outline"
              icon={<Plus className="h-3 w-3" />}
              onClick={() => setSteps((current) => [...current, { name: "", action: "notify", params: {}, requires_approval: false }])}
            >
              {t("playbooks.addStep")}
            </Button>
          </div>
          <div className="space-y-2">
            {steps.map((step, index) => (
              <div key={index} className="rounded-xl border border-border p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_180px_auto]">
                  <Input
                    value={step.name}
                    onChange={(e) => updateStep(index, { name: e.target.value })}
                    placeholder={t("playbooks.stepName")}
                    className="h-9 text-xs"
                  />
                  <Select
                    value={step.action}
                    onChange={(e) => {
                      const action = catalog.find((item) => item.action === e.target.value);
                      updateStep(index, { action: e.target.value, requires_approval: action?.requires_approval ?? step.requires_approval });
                    }}
                    className="h-9 text-xs"
                  >
                    {catalog.length === 0 && <option value={step.action}>{step.action}</option>}
                    {catalog.map((item) => (
                      <option key={item.action} value={item.action}>{item.action}{item.requires_approval ? " ⚠" : ""}</option>
                    ))}
                  </Select>
                  <Button size="icon" variant="ghost" onClick={() => setSteps((current) => current.filter((_, i) => i !== index))}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                  <Textarea
                    value={JSON.stringify(step.params ?? {}, null, 0)}
                    onChange={(e) => {
                      try {
                        updateStep(index, { params: JSON.parse(e.target.value || "{}") });
                      } catch {
                        /* keep last valid params while typing */
                      }
                    }}
                    rows={1}
                    className="font-mono text-[11px]"
                    placeholder='{"message": "..."}'
                  />
                  <Checkbox
                    label={t("playbooks.requiresApproval")}
                    checked={Boolean(step.requires_approval)}
                    onChange={(e) => updateStep(index, { requires_approval: e.target.checked })}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {catalog.length > 0 && (
          <InfoNote icon={<ShieldAlert className="h-3.5 w-3.5" />}>
            {catalog.filter((item) => item.requires_approval).map((item) => item.action).join(", ")} — {t("playbooks.requiresApproval")}
          </InfoNote>
        )}
      </div>
    </Modal>
  );
}

function RunHistory() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const { data, isLoading } = useList<PlaybookRun>("playbook-runs", "/playbooks/runs", { page, size: 20, sort: "created_at", order: "desc" });

  const playbooks = useQuery({
    queryKey: ["playbooks", "names"],
    queryFn: () => api.get<{ items: Playbook[] }>("/playbooks", { size: 100 }),
  });
  const names = new Map(playbooks.data?.items.map((playbook) => [playbook.id, playbook.name]));

  return (
    <Card>
      <CardHeader title={t("playbooks.runs")} subtitle={`${data?.total ?? 0} ${t("common.results")}`} />
      <div className="divide-y divide-border/60">
        {isLoading && <div className="p-4"><div className="skeleton h-20 rounded-lg" /></div>}
        {data?.items.map((run) => (
          <div key={run.id} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={run.status} />
              <span className="text-xs font-medium text-text">{names.get(run.playbook_id) ?? run.playbook_id.slice(0, 8)}</span>
              <span className="text-[11px] text-text-subtle">{run.triggered_by ?? "—"}</span>
              <span className="ms-auto text-[11px] text-text-subtle">{formatDateTime(run.created_at, locale)}</span>
              <Button size="icon" variant="ghost" onClick={() => setExpanded(expanded === run.id ? null : run.id)}>
                {expanded === run.id ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </Button>
            </div>
            {run.error && <p className="mt-1 text-[11px] text-critical">{run.error}</p>}
            {expanded === run.id && (
              <ol className="mt-2 space-y-1.5 border-s border-border ps-3">
                {run.steps_log.map((entry, index) => (
                  <li key={index} className="text-[11px]">
                    <span className={`font-medium ${entry.status === "failed" ? "text-critical" : entry.status === "awaiting_approval" ? "text-high" : "text-text"}`}>
                      {entry.status}
                    </span>{" "}
                    <span className="text-text-muted">{entry.step}</span>
                    <span className="text-text-subtle"> — {entry.detail}</span>
                  </li>
                ))}
                {run.steps_log.length === 0 && <li className="text-[11px] text-text-subtle">{t("dashboard.noActivity")}</li>}
              </ol>
            )}
          </div>
        ))}
        {data?.items.length === 0 && !isLoading && <EmptyState compact title={t("common.noData")} />}
      </div>
      {data && data.pages > 1 && (
        <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-2">
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("common.previous")}</Button>
          <span className="text-xs text-text-muted">{page} / {data.pages}</span>
          <Button size="sm" variant="ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>{t("common.next")}</Button>
        </div>
      )}
    </Card>
  );
}
