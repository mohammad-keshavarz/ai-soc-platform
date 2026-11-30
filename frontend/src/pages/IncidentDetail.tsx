import { useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileUp,
  History,
  Paperclip,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldX,
  StickyNote,
  Workflow,
} from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Asset, Evidence, IncidentDetail, Page, Playbook, PlaybookRun, TimelineEntry } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { PageHeader, ErrorState, LoadingBlock, KeyValue, InfoNote, EmptyState } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { SeverityBadge, StatusBadge, Tag } from "@/components/ui/Badge";
import { Modal, ConfirmDialog } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Misc";
import { formatBytes, formatDateTime, relativeTime, titleCase } from "@/lib/utils";

const STATUSES = ["new", "triage", "investigating", "contained", "resolved", "closed"];

export default function IncidentDetailPage() {
  const { incidentId } = useParams<{ incidentId: string }>();
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();

  const [tab, setTab] = useState("timeline");
  const [note, setNote] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [playbookOpen, setPlaybookOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [editForm, setEditForm] = useState({ description: "", impact: "", root_cause: "", resolution: "" });

  const incidentQuery = useQuery({
    queryKey: ["incident", incidentId],
    queryFn: () => api.get<IncidentDetail>(`/incidents/${incidentId}`),
    enabled: Boolean(incidentId),
  });

  const assetQuery = useQuery({
    queryKey: ["asset", incidentQuery.data?.asset_id],
    queryFn: () => api.get<Asset>(`/assets/${incidentQuery.data?.asset_id}`),
    enabled: Boolean(incidentQuery.data?.asset_id),
  });

  const playbooksQuery = useQuery({
    queryKey: ["playbooks", "picker"],
    queryFn: () => api.get<Page<Playbook>>("/playbooks", { size: 100, enabled: "true" }),
    enabled: playbookOpen,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["incident", incidentId] });
    queryClient.invalidateQueries({ queryKey: ["incidents"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.patch<IncidentDetail>(`/incidents/${incidentId}`, payload),
    onSuccess: () => {
      toast.success(t("common.updated"));
      invalidate();
      setEditOpen(false);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const noteMutation = useMutation({
    mutationFn: (payload: { message: string; kind: string }) => api.post<TimelineEntry>(`/incidents/${incidentId}/timeline`, payload),
    onSuccess: () => {
      setNote("");
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const verifyMutation = useMutation({
    mutationFn: (evidenceId: string) => api.post<Evidence>(`/incidents/${incidentId}/evidence/${evidenceId}/verify`),
    onSuccess: (evidence) => {
      toast[evidence.integrity_verified ? "success" : "error"](
        evidence.integrity_verified ? t("incidents.integrityOk") : t("incidents.integrityFail"),
      );
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const runMutation = useMutation({
    mutationFn: (playbook: Playbook) =>
      api.post<PlaybookRun>(`/playbooks/${playbook.id}/run`, {
        context: { incident_id: incidentId, asset_id: incidentQuery.data?.asset_id },
      }),
    onSuccess: (run) => {
      if (run.status === "awaiting_approval") {
        toast.info(t("playbooks.awaitingApproval"));
        queryClient.invalidateQueries({ queryKey: ["approvals"] });
      } else {
        toast.success(t("playbooks.runStarted"));
      }
      setPlaybookOpen(false);
      queryClient.invalidateQueries({ queryKey: ["playbooks"] });
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (incidentQuery.isLoading) return <LoadingBlock label={t("common.loading")} />;
  if (incidentQuery.error || !incidentQuery.data) {
    return <ErrorState message={errorMessage(incidentQuery.error)} onRetry={() => incidentQuery.refetch()} />;
  }

  const incident = incidentQuery.data;
  const canManage = has("incident:manage");
  const canRespond = has("incident:respond");

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={
          <Link to="/incidents" className="inline-flex items-center gap-1 hover:text-text">
            <ArrowLeft className="h-3 w-3 rtl:rotate-180" />
            {t("incidents.title")}
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {incident.title}
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs">{incident.reference}</span>
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
            <span className="rounded-md border border-border bg-surface-muted px-1.5 py-0.5 text-[11px] font-semibold text-text-muted">{incident.priority}</span>
            <span className="text-xs text-text-subtle">{titleCase(incident.category)}</span>
          </span>
        }
        actions={
          <>
            {canManage && (
              <Select
                value={incident.status}
                onChange={(event) => updateMutation.mutate({ status: event.target.value })}
                className="h-9 w-auto min-w-[140px] text-xs"
              >
                {STATUSES.map((value) => <option key={value} value={value}>{t(`status.${value}`)}</option>)}
              </Select>
            )}
            {canManage && (
              <Button size="sm" variant="outline" icon={<StickyNote className="h-3.5 w-3.5" />} onClick={() => { setEditForm({ description: incident.description ?? "", impact: incident.impact ?? "", root_cause: incident.root_cause ?? "", resolution: incident.resolution ?? "" }); setEditOpen(true); }}>
                {t("common.edit")}
              </Button>
            )}
            {has("playbook:run") && (
              <Button size="sm" variant="secondary" icon={<Workflow className="h-3.5 w-3.5" />} onClick={() => setPlaybookOpen(true)}>
                {t("incidents.runPlaybook")}
              </Button>
            )}
            {canManage && !["resolved", "closed"].includes(incident.status) && (
              <Button size="sm" variant="primary" icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => setCloseOpen(true)}>
                {t("incidents.closeIncident")}
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Card>
            <CardHeader title={t("common.details")} subtitle={titleCase(incident.category)} />
            <CardBody className="space-y-3">
              <p className="text-sm leading-relaxed text-text-muted">
                {incident.description || <span className="text-text-subtle">{t("common.none")}</span>}
              </p>
              <dl className="grid gap-4 sm:grid-cols-2">
                <KeyValue label={t("incidents.impact")} value={incident.impact} />
                <KeyValue label={t("incidents.rootCause")} value={incident.root_cause} />
                <KeyValue label={t("incidents.resolution")} value={incident.resolution} />
                <KeyValue
                  label={t("assets.title")}
                  value={assetQuery.data ? <Link to={`/assets/${assetQuery.data.id}`} className="text-brand-gold hover:underline">{assetQuery.data.name}</Link> : "—"}
                />
              </dl>
              {incident.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                  {incident.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
                </div>
              )}
              {incident.mitre_tactics.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                  <span className="text-[10px] uppercase tracking-wide text-text-subtle">MITRE</span>
                  {incident.mitre_tactics.map((tactic) => <Tag key={tactic}>{tactic}</Tag>)}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <div className="px-5 pt-4">
              <Tabs
                tabs={[
                  { key: "timeline", label: t("incidents.timeline"), count: incident.timeline.length },
                  { key: "evidence", label: t("incidents.evidence"), count: incident.evidence.length },
                ]}
                value={tab}
                onChange={setTab}
              />
            </div>
            {tab === "timeline" ? (
              <CardBody className="space-y-4">
                {canManage && (
                  <div className="space-y-2">
                    <Textarea
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder={t("incidents.notePlaceholder")}
                      rows={3}
                    />
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Plus className="h-3.5 w-3.5" />}
                        disabled={!note.trim()}
                        loading={noteMutation.isPending}
                        onClick={() => noteMutation.mutate({ message: note.trim(), kind: "note" })}
                      >
                        {t("incidents.addNote")}
                      </Button>
                    </div>
                  </div>
                )}

                {incident.timeline.length === 0 && <EmptyState compact title={t("dashboard.noActivity")} />}
                <ol className="relative space-y-4 border-s border-border ps-4">
                  {incident.timeline.map((entry) => (
                    <TimelineItem key={entry.id} entry={entry} locale={locale} />
                  ))}
                </ol>
              </CardBody>
            ) : (
              <EvidencePanel
                incident={incident}
                canManage={canManage}
                onVerify={(id) => verifyMutation.mutate(id)}
                verifying={verifyMutation.isPending}
                onChanged={invalidate}
                locale={locale}
              />
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t("common.details")} />
            <CardBody>
              <dl className="space-y-3.5">
                <KeyValue label={t("incidents.reporter")} value={incident.reporter} />
                <KeyValue label={t("incidents.detected")} value={formatDateTime(incident.detected_at, locale)} />
                <KeyValue label={t("incidents.contained")} value={formatDateTime(incident.contained_at, locale)} />
                <KeyValue label={t("incidents.resolved")} value={formatDateTime(incident.resolved_at, locale)} />
                <KeyValue label={t("incidents.slaDue")} value={formatDateTime(incident.sla_due_at, locale)} />
                <KeyValue label={t("common.created_at")} value={formatDateTime(incident.created_at, locale)} />
                <KeyValue label={t("common.updated_at")} value={relativeTime(incident.updated_at, locale)} />
              </dl>
            </CardBody>
          </Card>

          <InfoNote icon={<ShieldCheck className="h-3.5 w-3.5" />}>
            {t("dfir.integrityNote")}
          </InfoNote>

          {canRespond && (
            <Card>
              <CardHeader title={t("incidents.openPlaybooks")} />
              <CardBody className="space-y-2">
                <Button size="sm" variant="outline" className="w-full" icon={<Play className="h-3.5 w-3.5" />} onClick={() => setPlaybookOpen(true)}>
                  {t("incidents.runPlaybook")}
                </Button>
                <p className="text-[11px] leading-relaxed text-text-subtle">{t("playbooks.subtitle")}</p>
              </CardBody>
            </Card>
          )}
        </div>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t("common.edit")}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>{t("common.cancel")}</Button>
            <Button
              variant="primary"
              loading={updateMutation.isPending}
              onClick={() =>
                updateMutation.mutate({
                  description: editForm.description || null,
                  impact: editForm.impact || null,
                  root_cause: editForm.root_cause || null,
                  resolution: editForm.resolution || null,
                })
              }
            >
              {t("common.save")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("common.description")}>
            <Textarea value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} rows={4} />
          </Field>
          <Field label={t("incidents.impact")}>
            <Textarea value={editForm.impact} onChange={(e) => setEditForm({ ...editForm, impact: e.target.value })} />
          </Field>
          <Field label={t("incidents.rootCause")}>
            <Textarea value={editForm.root_cause} onChange={(e) => setEditForm({ ...editForm, root_cause: e.target.value })} />
          </Field>
          <Field label={t("incidents.resolution")}>
            <Textarea value={editForm.resolution} onChange={(e) => setEditForm({ ...editForm, resolution: e.target.value })} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={playbookOpen}
        onClose={() => setPlaybookOpen(false)}
        title={t("incidents.runPlaybook")}
        description={t("playbooks.subtitle")}
        size="lg"
      >
        <div className="space-y-2">
          {playbooksQuery.data?.items.length === 0 && <EmptyState compact title={t("playbooks.emptyTitle")} />}
          {playbooksQuery.data?.items.map((playbook) => (
            <div key={playbook.id} className="flex items-start gap-3 rounded-xl border border-border p-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-navy/10 text-brand-navy dark:bg-brand-gold/10 dark:text-brand-gold">
                <Workflow className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-text">{playbook.name}</p>
                <p className="text-[11px] text-text-muted">{playbook.description}</p>
                <p className="mt-1 text-[10px] text-text-subtle">
                  {playbook.steps.length} {t("playbooks.steps")} · {titleCase(playbook.trigger)} · v{playbook.version}
                </p>
              </div>
              <Button size="sm" variant="secondary" loading={runMutation.isPending && runMutation.variables?.id === playbook.id} onClick={() => runMutation.mutate(playbook)}>
                {t("common.run")}
              </Button>
            </div>
          ))}
        </div>
      </Modal>

      <ConfirmDialog
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        onConfirm={() => updateMutation.mutate({ status: "closed" })}
        title={t("incidents.closeIncident")}
        message={`${t("common.confirm")} — ${incident.reference}`}
        confirmLabel={t("common.confirm")}
        tone="primary"
        loading={updateMutation.isPending}
      />
    </div>
  );
}

function TimelineItem({ entry, locale }: { entry: TimelineEntry; locale: string }) {
  const icons: Record<string, React.ReactNode> = {
    note: <StickyNote className="h-3 w-3" />,
    status: <RefreshCw className="h-3 w-3" />,
    evidence: <Paperclip className="h-3 w-3" />,
    system: <History className="h-3 w-3" />,
  };
  return (
    <li className="relative">
      <span className="absolute -start-[22px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface text-text-subtle">
        {icons[entry.kind] ?? <History className="h-3 w-3" />}
      </span>
      <p className="text-xs leading-relaxed text-text">{entry.message}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-text-subtle">
        <Clock className="h-2.5 w-2.5" />
        {formatDateTime(entry.created_at, locale)}
        {entry.actor && <span>· {entry.actor}</span>}
        <span className="rounded border border-border px-1 py-0.5">{titleCase(entry.kind)}</span>
      </p>
    </li>
  );
}

function EvidencePanel({
  incident,
  canManage,
  onVerify,
  verifying,
  onChanged,
  locale,
}: {
  incident: IncidentDetail;
  canManage: boolean;
  onVerify: (id: string) => void;
  verifying: boolean;
  onChanged: () => void;
  locale: string;
}) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("name", file.name);
      await api.upload<Evidence>(`/incidents/${incident.id}/evidence/upload`, form);
      toast.success(t("incidents.uploadEvidence"));
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const chain = useMemo(() => {
    const map: Record<string, Record<string, unknown>[]> = {};
    incident.evidence.forEach((item) => {
      map[item.id] = item.chain_of_custody;
    });
    return map;
  }, [incident.evidence]);

  return (
    <CardBody className="space-y-3">
      {canManage && (
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
            }}
          />
          <Button size="sm" variant="outline" icon={<FileUp className="h-3.5 w-3.5" />} loading={uploading} onClick={() => fileRef.current?.click()}>
            {t("incidents.uploadEvidence")}
          </Button>
          <span className="text-[11px] text-text-subtle">SHA-256</span>
        </div>
      )}

      {incident.evidence.length === 0 && <EmptyState compact title={t("common.noData")} hint={t("dfir.integrityNote")} />}

      <div className="space-y-2">
        {incident.evidence.map((item) => (
          <div key={item.id} className="rounded-xl border border-border">
            <div className="flex flex-wrap items-start gap-3 p-3">
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.integrity_verified ? "bg-success/10 text-success" : "bg-medium/10 text-medium"}`}>
                {item.integrity_verified ? <ShieldCheck className="h-4 w-4" /> : <ShieldX className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-text">{item.name}</p>
                <p className="text-[11px] text-text-subtle">
                  {titleCase(item.kind)} · {formatBytes(item.size_bytes)} · {formatDateTime(item.collected_at, locale)}
                </p>
                {item.sha256 && (
                  <p className="mt-0.5 truncate font-mono text-[10px] text-text-subtle" title={item.sha256}>
                    {item.sha256}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] ${item.integrity_verified ? "border-success/30 bg-success/10 text-success" : "border-medium/30 bg-medium/10 text-medium"}`}>
                  {item.integrity_verified ? t("dfir.verified") : t("dfir.unverified")}
                </span>
                {item.kind === "file" && canManage && (
                  <Button size="sm" variant="ghost" loading={verifying} onClick={() => onVerify(item.id)}>
                    {t("incidents.verifyIntegrity")}
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setExpanded(expanded === item.id ? null : item.id)}>
                  {t("incidents.chainOfCustody")}
                </Button>
              </div>
            </div>
            {expanded === item.id && (
              <div className="border-t border-border bg-surface-muted/40 px-3 py-2">
                <ol className="space-y-1.5">
                  {chain[item.id]?.map((entry, index) => (
                    <li key={index} className="flex flex-wrap items-center gap-2 text-[10px] text-text-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-gold" />
                      <span className="font-medium">{String(entry.action ?? "")}</span>
                      <span>{String(entry.actor ?? "")}</span>
                      <span className="text-text-subtle">{formatDateTime(String(entry.at ?? ""), locale)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        ))}
      </div>
    </CardBody>
  );
}
