import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Check, CheckSquare, Clock, ShieldAlert, X } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Approval } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState, InfoNote, Tabs } from "@/components/ui/Misc";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Textarea } from "@/components/ui/Field";
import { StatusBadge, Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime, relativeTime, titleCase } from "@/lib/utils";

export default function ApprovalsPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [decision, setDecision] = useState<{ approval: Approval; kind: "approved" | "rejected" } | null>(null);
  const [note, setNote] = useState("");

  const params = useMemo(
    () => ({ page, size: 20, status: status === "all" ? undefined : status, sort: "created_at", order: "desc" as const }),
    [page, status],
  );

  const { data, isLoading } = useList<Approval>("approvals", "/approvals", params);

  const decideMutation = useMutation({
    mutationFn: ({ id, kind, note }: { id: string; kind: string; note: string }) =>
      api.post<Approval>(`/approvals/${id}/decide`, { decision: kind, note: note || null }),
    onSuccess: (_result, variables) => {
      toast.success(variables.kind === "approved" ? t("approvals.approvedMsg") : t("approvals.rejectedMsg"));
      setDecision(null);
      setNote("");
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["assets"] });
      queryClient.invalidateQueries({ queryKey: ["playbooks"] });
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const riskTone: Record<string, string> = {
    low: "border-low/30 bg-low/10 text-low",
    medium: "border-medium/30 bg-medium/10 text-medium",
    high: "border-high/30 bg-high/10 text-high",
    critical: "border-critical/30 bg-critical/10 text-critical",
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t("approvals.title")} subtitle={t("approvals.subtitle")} />

      <InfoNote tone="warning" icon={<ShieldAlert className="h-3.5 w-3.5" />}>
        {t("about.aiPolicyText")}
      </InfoNote>

      <Tabs
        tabs={[
          { key: "pending", label: t("common.pending") },
          { key: "approved", label: t("status.approved") },
          { key: "rejected", label: t("status.rejected") },
          { key: "all", label: t("common.all") },
        ]}
        value={status}
        onChange={(value) => { setStatus(value); setPage(1); }}
      />

      <div className="grid gap-3 xl:grid-cols-2">
        {isLoading && Array.from({ length: 4 }).map((_, index) => <Card key={index}><div className="skeleton m-4 h-32 rounded-lg" /></Card>)}

        {data?.items.map((approval) => (
          <Card key={approval.id}>
            <CardBody className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-gold/12 text-brand-gold">
                    <CheckSquare className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-text">{approval.title}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-text-subtle">{approval.action}</p>
                  </div>
                </div>
                <Badge tone={riskTone[approval.risk_level] ?? riskTone.medium}>{titleCase(approval.risk_level)}</Badge>
              </div>

              {approval.reason && <p className="rounded-lg border border-border bg-surface-muted/50 px-3 py-2 text-[11px] leading-relaxed text-text-muted">{approval.reason}</p>}

              <div className="grid grid-cols-2 gap-2 text-[11px] text-text-muted">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("approvals.requestedBy")}</p>
                  <p className="text-text">{approval.requested_by ?? "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("common.created_at")}</p>
                  <p className="text-text">{relativeTime(approval.created_at, locale)}</p>
                </div>
                {approval.decided_by && (
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("approvals.decidedBy")}</p>
                    <p className="text-text">{approval.decided_by}</p>
                  </div>
                )}
                {approval.decided_at && (
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("common.updated_at")}</p>
                    <p className="text-text">{formatDateTime(approval.decided_at, locale)}</p>
                  </div>
                )}
              </div>

              {Object.keys(approval.payload ?? {}).length > 0 && (
                <pre className="max-h-24 overflow-auto rounded-lg border border-border bg-surface-muted p-2 font-mono text-[10px] text-text-subtle">
                  {JSON.stringify(approval.payload, null, 2)}
                </pre>
              )}

              <div className="flex items-center justify-between border-t border-border pt-2.5">
                <span className="flex items-center gap-1 text-[10px] text-text-subtle">
                  <Clock className="h-3 w-3" />
                  {approval.status === "pending" ? t("status.pending") : titleCase(approval.status)}
                </span>
                {approval.status === "pending" && has("approval:decide") ? (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="ghost" icon={<X className="h-3.5 w-3.5" />} onClick={() => { setDecision({ approval, kind: "rejected" }); setNote(""); }}>
                      {t("approvals.reject")}
                    </Button>
                    <Button size="sm" variant="primary" icon={<Check className="h-3.5 w-3.5" />} onClick={() => { setDecision({ approval, kind: "approved" }); setNote(""); }}>
                      {t("approvals.approve")}
                    </Button>
                  </div>
                ) : (
                  <StatusBadge status={approval.status} />
                )}
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      {data?.items.length === 0 && !isLoading && (
        <Card>
          <EmptyState icon={<CheckSquare className="h-5 w-5" />} title={t("approvals.emptyTitle")} hint={t("approvals.emptyHint")} />
        </Card>
      )}

      {data && data.pages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("common.previous")}</Button>
          <span className="text-xs text-text-muted">{page} / {data.pages}</span>
          <Button size="sm" variant="ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>{t("common.next")}</Button>
        </div>
      )}

      <Modal
        open={Boolean(decision)}
        onClose={() => setDecision(null)}
        title={decision?.kind === "approved" ? t("approvals.approve") : t("approvals.reject")}
        description={decision?.approval.title}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDecision(null)}>{t("common.cancel")}</Button>
            <Button
              variant={decision?.kind === "approved" ? "primary" : "danger"}
              loading={decideMutation.isPending}
              onClick={() =>
                decision &&
                decideMutation.mutate({ id: decision.approval.id, kind: decision.kind, note })
              }
            >
              {decision?.kind === "approved" ? t("approvals.approve") : t("approvals.reject")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-text-muted">
            {decision?.kind === "approved" ? t("approvals.approveConfirm") : t("approvals.rejectConfirm")}
          </p>
          <Field label={t("approvals.note")}>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
