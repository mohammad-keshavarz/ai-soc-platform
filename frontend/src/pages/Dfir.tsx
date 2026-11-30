import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Fingerprint, History, Paperclip, Plus, ShieldCheck, ShieldQuestion, Upload } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Evidence, Incident, IncidentDetail, Page } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { PageHeader, EmptyState, InfoNote, LoadingBlock, ErrorState } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { StatusBadge, Tag } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatBytes, formatDateTime, titleCase } from "@/lib/utils";

export default function DfirPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [selected, setSelected] = useState<string>("");
  const [addOpen, setAddOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const incidents = useQuery({
    queryKey: ["incidents", "dfir"],
    queryFn: () => api.get<Page<Incident>>("/incidents", { size: 100 }),
  });

  const incidentId = selected || incidents.data?.items[0]?.id || "";

  const detail = useQuery({
    queryKey: ["incident", incidentId],
    queryFn: () => api.get<IncidentDetail>(`/incidents/${incidentId}`),
    enabled: Boolean(incidentId),
  });

  const evidence: Evidence[] = detail.data?.evidence ?? [];
  const verified = evidence.filter((e) => e.integrity_verified).length;
  const custodyEvents = evidence.reduce((sum, e) => sum + (e.chain_of_custody?.length ?? 0), 0);

  const verifyMutation = useMutation({
    mutationFn: (evidenceId: string) => api.post<Evidence>(`/incidents/${incidentId}/evidence/${evidenceId}/verify`),
    onSuccess: (ev) => {
      toast[ev.integrity_verified ? "success" : "error"](ev.integrity_verified ? t("common.success") : t("dfir.unverified"));
      queryClient.invalidateQueries({ queryKey: ["incident", incidentId] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const addEvidenceMutation = useMutation({
    mutationFn: (form: { name: string; kind: string; sha256: string; description: string }) =>
      api.post<Evidence>(`/incidents/${incidentId}/evidence`, {
        name: form.name,
        kind: form.kind,
        sha256: form.sha256 || null,
        description: form.description || null,
      }),
    onSuccess: () => {
      toast.success(t("common.created"));
      setAddOpen(false);
      queryClient.invalidateQueries({ queryKey: ["incident", incidentId] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      form.append("name", file.name);
      form.append("kind", "artifact");
      return api.upload<Evidence>(`/incidents/${incidentId}/evidence/upload`, form);
    },
    onSuccess: () => {
      toast.success(t("common.created"));
      queryClient.invalidateQueries({ queryKey: ["incident", incidentId] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const verifyAll = async () => {
    for (const item of evidence.filter((e) => e.sha256)) {
      try {
        await api.post(`/incidents/${incidentId}/evidence/${item.id}/verify`);
      } catch {
        /* individual failures are reflected per item */
      }
    }
    queryClient.invalidateQueries({ queryKey: ["incident", incidentId] });
    toast.success(t("common.success"));
  };

  return (
    <div>
      <PageHeader title={t("dfir.title")} subtitle={t("dfir.subtitle")} />
      <InfoNote icon={<Fingerprint className="h-3.5 w-3.5" />}>{t("dfir.integrityNote")}</InfoNote>

      {incidents.isLoading ? (
        <LoadingBlock />
      ) : incidents.isError ? (
        <ErrorState message={errorMessage(incidents.error)} onRetry={() => incidents.refetch()} />
      ) : (incidents.data?.items.length ?? 0) === 0 ? (
        <Card className="mt-4"><EmptyState icon={<Fingerprint className="h-5 w-5" />} title={t("dfir.noIncident")} /></Card>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label={t("dfir.selectIncident")} className="flex-1">
              <Select value={incidentId} onChange={(e) => setSelected(e.target.value)}>
                {incidents.data?.items.map((incident) => (
                  <option key={incident.id} value={incident.id}>
                    {incident.reference} — {incident.title}
                  </option>
                ))}
              </Select>
            </Field>
            {has("incident:respond") && (
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setAddOpen(true)}>
                  {t("common.add")}
                </Button>
                <Button size="sm" variant="outline" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => fileRef.current?.click()}>
                  {t("common.upload")}
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) uploadMutation.mutate(file);
                    e.target.value = "";
                  }}
                />
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardBody><p className="text-xs uppercase tracking-wide text-text-muted">{t("dfir.evidenceItems")}</p><p className="mt-1 text-2xl font-semibold tabular">{evidence.length}</p></CardBody></Card>
            <Card><CardBody><p className="text-xs uppercase tracking-wide text-text-muted">{t("dfir.verified")}</p><p className="mt-1 text-2xl font-semibold tabular text-low">{verified}</p></CardBody></Card>
            <Card><CardBody><p className="text-xs uppercase tracking-wide text-text-muted">{t("dfir.unverified")}</p><p className="mt-1 text-2xl font-semibold tabular text-medium">{evidence.length - verified}</p></CardBody></Card>
            <Card><CardBody><p className="text-xs uppercase tracking-wide text-text-muted">{t("dfir.custodyEvents")}</p><p className="mt-1 text-2xl font-semibold tabular">{custodyEvents}</p></CardBody></Card>
          </div>

          <Card>
            <CardHeader
              title={t("nav.dfir")}
              action={
                has("incident:respond") && evidence.some((e) => e.sha256) ? (
                  <Button size="sm" variant="outline" icon={<ShieldCheck className="h-3.5 w-3.5" />} onClick={verifyAll}>{t("dfir.verifyAll")}</Button>
                ) : undefined
              }
            />
            <div className="divide-y divide-border/60">
              {detail.isLoading && <div className="p-4"><div className="skeleton h-16 rounded-lg" /></div>}
              {evidence.map((item) => (
                <div key={item.id} className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.integrity_verified ? <ShieldCheck className="h-4 w-4 text-low" /> : <ShieldQuestion className="h-4 w-4 text-medium" />}
                    <span className="text-sm font-medium text-text">{item.name}</span>
                    <Tag>{titleCase(item.kind)}</Tag>
                    <StatusBadge status={item.integrity_verified ? "verified" : "unverified"} />
                    <span className="ms-auto text-[11px] text-text-subtle">{formatBytes(item.size_bytes)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-subtle">
                    <span>{t("common.by")} {item.collected_by ?? "—"}</span>
                    <span>{formatDateTime(item.collected_at ?? item.created_at, locale)}</span>
                    {item.sha256 && <span className="font-mono" title={item.sha256}>SHA-256 {item.sha256.slice(0, 16)}…</span>}
                  </div>
                  {item.description && <p className="text-xs text-text-muted">{item.description}</p>}
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[10px] text-text-subtle">
                      <History className="h-3 w-3" />
                      {t("dfir.custodyEvents")}: {item.chain_of_custody?.length ?? 0}
                    </span>
                    {has("incident:respond") && item.sha256 && (
                      <Button size="sm" variant="ghost" icon={<ShieldCheck className="h-3 w-3" />} onClick={() => verifyMutation.mutate(item.id)}>
                        {t("common.verify")}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {evidence.length === 0 && !detail.isLoading && <EmptyState compact icon={<Paperclip className="h-4 w-4" />} title={t("common.noData")} />}
            </div>
          </Card>
        </div>
      )}

      <AddEvidenceModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={(form) => addEvidenceMutation.mutate(form)}
        loading={addEvidenceMutation.isPending}
      />
    </div>
  );
}

function AddEvidenceModal({
  open,
  onClose,
  onSubmit,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (form: { name: string; kind: string; sha256: string; description: string }) => void;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ name: "", kind: "log", sha256: "", description: "" });
  const KINDS = ["log", "memory", "disk", "network", "screenshot", "artifact", "other"];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("common.add")}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            variant="primary"
            loading={loading}
            onClick={() => {
              if (!form.name.trim()) return toast.error(t("common.required"));
              onSubmit(form);
            }}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("common.name")} required>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label={t("common.type")}>
          <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            {KINDS.map((kind) => <option key={kind} value={kind}>{titleCase(kind)}</option>)}
          </Select>
        </Field>
        <Field label="SHA-256">
          <Input value={form.sha256} onChange={(e) => setForm({ ...form, sha256: e.target.value })} className="font-mono text-xs" placeholder={t("common.optional")} />
        </Field>
        <Field label={t("common.description")}>
          <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
        </Field>
      </div>
    </Modal>
  );
}
