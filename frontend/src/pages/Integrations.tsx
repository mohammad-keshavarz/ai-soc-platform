import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Activity, CheckCircle2, Cpu, Database, ExternalLink, HeartPulse, Plug, RefreshCw, ShieldAlert } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { HealthStatus, Integration, Page } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { PageHeader, EmptyState, InfoNote, LoadingBlock, ErrorState } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Switch } from "@/components/ui/Field";
import { StatusBadge, Tag } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime, formatNumber, titleCase } from "@/lib/utils";

interface IntegrationHealth {
  total: number;
  by_status: Record<string, number>;
  enabled: number;
  items: { key: string; name: string; kind: string; status: string; enabled: boolean; latency_ms: number | null; last_check_at: string | null; last_error: string | null }[];
}

export default function IntegrationsPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [page, setPage] = useState(1);
  const [configure, setConfigure] = useState<Integration | null>(null);

  const list = useQuery({
    queryKey: ["integrations", page],
    queryFn: () => api.get<Page<Integration>>("/integrations", { page, size: 12 }),
  });
  const health = useQuery({ queryKey: ["integrations-health"], queryFn: () => api.get<IntegrationHealth>("/integrations/health") });
  const platform = useQuery({ queryKey: ["health"], queryFn: () => api.get<HealthStatus>("/health") });

  const checkMutation = useMutation({
    mutationFn: (id: string) => api.post<Integration>(`/integrations/${id}/check`),
    onSuccess: () => {
      toast.success(t("integrations.checked"));
      queryClient.invalidateQueries({ queryKey: ["integrations"] });
      queryClient.invalidateQueries({ queryKey: ["integrations-health"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => api.patch<Integration>(`/integrations/${id}`, { enabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["integrations"] }),
    onError: (err) => toast.error(errorMessage(err)),
  });

  const canManage = has("integration:manage");

  return (
    <div className="space-y-4">
      <PageHeader title={t("integrations.title")} subtitle={t("integrations.subtitle")} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody>
            <p className="text-xs uppercase tracking-wide text-text-muted">{t("integrations.platformHealth")}</p>
            <div className="mt-2"><StatusBadge status={platform.data?.status ?? "unknown"} /></div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs uppercase tracking-wide text-text-muted">{t("integrations.database")}</p>
            <p className="mt-2 text-sm font-medium text-text">{platform.data?.database ?? "—"}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs uppercase tracking-wide text-text-muted">{t("integrations.aiProvider")}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-text"><Cpu className="h-4 w-4 text-brand-gold" />{platform.data?.ai_provider ?? "—"}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs uppercase tracking-wide text-text-muted">{t("integrations.uptime")}</p>
            <p className="mt-2 text-sm font-medium tabular">{platform.data ? `${Math.floor(platform.data.uptime_seconds / 60)}m` : "—"}</p>
          </CardBody>
        </Card>
      </div>

      <InfoNote icon={<ShieldAlert className="h-3.5 w-3.5" />} tone="warning">{t("integrations.configHint")}</InfoNote>

      {list.isLoading ? (
        <LoadingBlock />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <Card>
          <CardHeader
            title={t("integrations.title")}
            subtitle={`${health.data?.enabled ?? 0} / ${health.data?.total ?? 0} ${t("integrations.enabled").toLowerCase()}`}
            action={health.data && <span className="inline-flex items-center gap-1.5 text-xs text-text-muted"><HeartPulse className="h-3.5 w-3.5" />{formatNumber(health.data.total, locale)}</span>}
          />
          <div className="divide-y divide-border/60">
            {list.data?.items.map((integration) => (
              <div key={integration.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-muted text-brand-gold"><Plug className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium text-text">{integration.name}</p>
                    <Tag>{integration.kind}</Tag>
                  </div>
                  <p className="truncate text-[11px] text-text-subtle">{integration.description ?? integration.key}</p>
                </div>
                <StatusBadge status={integration.status} />
                {integration.latency_ms != null && <span className="text-[11px] text-text-subtle tabular">{integration.latency_ms} ms</span>}
                {integration.last_check_at && <span className="hidden text-[11px] text-text-subtle lg:inline">{formatDateTime(integration.last_check_at, locale)}</span>}
                <div className="flex items-center gap-1.5">
                  {integration.docs_url && (
                    <a href={integration.docs_url} target="_blank" rel="noreferrer" className="rounded-lg p-1.5 text-text-muted hover:bg-surface-hover hover:text-text" title={t("integrations.docs")}>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {canManage && (
                    <>
                      <Switch checked={integration.enabled} onChange={(next) => toggleMutation.mutate({ id: integration.id, enabled: next })} label="" />
                      <Button size="sm" variant="ghost" onClick={() => setConfigure(integration)}>{t("integrations.configure")}</Button>
                      <Button size="sm" variant="outline" icon={<RefreshCw className="h-3 w-3" />} loading={checkMutation.isPending} onClick={() => checkMutation.mutate(integration.id)}>{t("integrations.check")}</Button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {list.data?.items.length === 0 && <EmptyState compact icon={<Plug className="h-4 w-4" />} title={t("integrations.emptyTitle")} hint={t("integrations.emptyHint")} />}
          </div>
          {list.data && list.data.pages > 1 && (
            <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-2">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("common.previous")}</Button>
              <span className="text-xs text-text-muted">{page} / {list.data.pages}</span>
              <Button size="sm" variant="ghost" disabled={page >= list.data.pages} onClick={() => setPage(page + 1)}>{t("common.next")}</Button>
            </div>
          )}
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardBody className="flex items-center gap-2 text-xs text-text-muted"><CheckCircle2 className="h-4 w-4 text-low" />{t("integrations.connection")}</CardBody></Card>
        <Card><CardBody className="flex items-center gap-2 text-xs text-text-muted"><Database className="h-4 w-4 text-info" />{t("integrations.database")}</CardBody></Card>
        <Card><CardBody className="flex items-center gap-2 text-xs text-text-muted"><Activity className="h-4 w-4 text-brand-gold" />{titleCase(platform.data?.status ?? "unknown")}</CardBody></Card>
      </div>

      {configure && (
        <ConfigureModal
          integration={configure}
          onClose={() => setConfigure(null)}
          onSaved={() => {
            setConfigure(null);
            queryClient.invalidateQueries({ queryKey: ["integrations"] });
          }}
        />
      )}
    </div>
  );
}

function ConfigureModal({ integration, onClose, onSaved }: { integration: Integration; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const [baseUrl, setBaseUrl] = useState(integration.base_url ?? "");

  const mutation = useMutation({
    mutationFn: () => api.patch<Integration>(`/integrations/${integration.id}`, { base_url: baseUrl.trim() || null }),
    onSuccess: () => {
      toast.success(t("common.success"));
      onSaved();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`${t("integrations.configure")} — ${integration.name}`}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" loading={mutation.isPending} onClick={() => mutation.mutate()}>{t("common.save")}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("integrations.baseUrl")} hint={t("integrations.configHint")}>
          <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://…" />
        </Field>
        <InfoNote tone="neutral">{t("integrations.configHint")}</InfoNote>
      </div>
    </Modal>
  );
}
