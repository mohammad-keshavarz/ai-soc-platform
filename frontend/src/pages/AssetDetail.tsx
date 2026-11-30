import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ArrowLeft,
  Clock,
  History,
  MonitorSmartphone,
  ShieldOff,
  Tag as TagIcon,
  User,
} from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Alert, Asset, AssetHistoryEntry, Event, Page } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { PageHeader, ErrorState, KeyValue, LoadingBlock, InfoNote } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SeverityBadge, StatusBadge, Tag } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/Modal";
import { formatDateTime, formatNumber, relativeTime, titleCase } from "@/lib/utils";

export default function AssetDetailPage() {
  const { assetId } = useParams<{ assetId: string }>();
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [isolateOpen, setIsolateOpen] = useState(false);

  const assetQuery = useQuery({
    queryKey: ["asset", assetId],
    queryFn: () => api.get<Asset>(`/assets/${assetId}`),
    enabled: Boolean(assetId),
  });

  const historyQuery = useQuery({
    queryKey: ["asset-history", assetId],
    queryFn: () => api.get<AssetHistoryEntry[]>(`/assets/${assetId}/history`),
    enabled: Boolean(assetId),
  });

  const alertsQuery = useQuery({
    queryKey: ["asset-alerts", assetId],
    queryFn: () => api.get<Page<Alert>>("/alerts", { asset_id: assetId, size: 6 }),
    enabled: Boolean(assetId),
  });

  const eventsQuery = useQuery({
    queryKey: ["asset-events", assetId],
    queryFn: () => api.get<Page<Event>>("/events", { asset_id: assetId, size: 6 }),
    enabled: Boolean(assetId),
  });

  const isolateMutation = useMutation({
    mutationFn: () => api.post<{ status: string; message: string; approval_id: string }>(`/assets/${assetId}/isolate`),
    onSuccess: (result) => {
      toast.success(result.message || t("assets.isolateRequested"));
      setIsolateOpen(false);
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (assetQuery.isLoading) return <LoadingBlock label={t("common.loading")} />;
  if (assetQuery.error || !assetQuery.data) {
    return <ErrorState message={errorMessage(assetQuery.error)} onRetry={() => assetQuery.refetch()} />;
  }

  const asset = assetQuery.data;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={
          <Link to="/assets" className="inline-flex items-center gap-1 hover:text-text">
            <ArrowLeft className="h-3 w-3 rtl:rotate-180" />
            {t("assets.title")}
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {asset.name}
            <SeverityBadge severity={asset.criticality} />
            <StatusBadge status={asset.status} />
          </span>
        }
        subtitle={asset.hostname ?? asset.ip_address ?? t("assets.subtitle")}
        actions={
          has("incident:respond") && asset.status !== "isolated" ? (
            <Button variant="danger" size="sm" icon={<ShieldOff className="h-3.5 w-3.5" />} onClick={() => setIsolateOpen(true)}>
              {t("assets.isolate")}
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t("common.details")} subtitle={titleCase(asset.asset_type)} />
          <CardBody>
            <dl className="grid gap-4 sm:grid-cols-3">
              <KeyValue label={t("assets.ip")} value={asset.ip_address} mono />
              <KeyValue label={t("assets.hostname")} value={asset.hostname} mono />
              <KeyValue label={t("assets.mac")} value={asset.mac_address} mono />
              <KeyValue label={t("assets.os")} value={asset.os} />
              <KeyValue label={t("assets.exposure")} value={titleCase(asset.exposure)} />
              <KeyValue label={t("assets.owner")} value={asset.owner} />
              <KeyValue label={t("assets.department")} value={asset.department} />
              <KeyValue label={t("assets.location")} value={asset.location} />
              <KeyValue label={t("assets.lastSeen")} value={formatDateTime(asset.last_seen_at, locale)} />
            </dl>
            {asset.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-4">
                <TagIcon className="h-3.5 w-3.5 text-text-subtle" />
                {asset.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
              </div>
            )}
            {asset.services.length > 0 && (
              <div className="mt-4 border-t border-border pt-4">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-text-subtle">{t("assets.services")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {asset.services.map((service, index) => (
                    <span key={index} className="rounded-md border border-border bg-surface-muted px-2 py-0.5 font-mono text-[11px] text-text-muted">
                      {service.port ? `${service.port}/` : ""}{service.protocol ?? "tcp"} {service.name ?? ""}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardBody className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-text-muted">{t("assets.vulnerabilities")}</span>
                <span className="text-lg font-semibold text-text tabular">{asset.vulnerability_count}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-text-muted">{t("alerts.title")}</span>
                <span className="text-lg font-semibold text-text tabular">{alertsQuery.data?.total ?? 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-text-muted">{t("siem.events")}</span>
                <span className="text-lg font-semibold text-text tabular">{formatNumber(eventsQuery.data?.total, locale)}</span>
              </div>
              <Link to="/vulnerabilities" className="block rounded-lg border border-border bg-surface-muted px-3 py-2 text-center text-xs text-text-muted hover:text-text">
                {t("vulns.title")}
              </Link>
            </CardBody>
          </Card>
          <InfoNote icon={<MonitorSmartphone className="h-3.5 w-3.5" />} tone="neutral">
            {t("assets.isolateConfirm")}
          </InfoNote>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("alerts.title")} subtitle={`${t("common.total")}: ${alertsQuery.data?.total ?? 0}`} />
          <div className="divide-y divide-border/60">
            {(alertsQuery.data?.items.length ?? 0) === 0 && (
              <p className="px-5 py-8 text-center text-xs text-text-subtle">{t("alerts.emptyTitle")}</p>
            )}
            {alertsQuery.data?.items.map((alert) => (
              <Link key={alert.id} to="/alerts" className="flex items-center gap-2 px-5 py-3 hover:bg-surface-hover/50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text">{alert.title}</p>
                  <p className="text-[11px] text-text-subtle">{relativeTime(alert.created_at, locale)}</p>
                </div>
                <SeverityBadge severity={alert.severity} />
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title={t("siem.events")} subtitle={`${t("common.total")}: ${eventsQuery.data?.total ?? 0}`} />
          <div className="divide-y divide-border/60">
            {(eventsQuery.data?.items.length ?? 0) === 0 && (
              <p className="px-5 py-8 text-center text-xs text-text-subtle">{t("siem.noEvents")}</p>
            )}
            {eventsQuery.data?.items.map((event) => (
              <div key={event.id} className="px-5 py-3">
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={event.severity} />
                  <span className="truncate text-[11px] text-text-subtle">{event.event_type}</span>
                  <span className="ms-auto whitespace-nowrap text-[10px] text-text-subtle">{formatDateTime(event.timestamp, locale)}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-text-muted">{event.message}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("assets.history")} subtitle={`${historyQuery.data?.length ?? 0} ${t("common.results")}`} />
        <CardBody>
          {historyQuery.data?.length === 0 && <p className="py-6 text-center text-xs text-text-subtle">{t("dashboard.noActivity")}</p>}
          <ol className="relative space-y-4 border-s border-border ps-4">
            {historyQuery.data?.map((entry) => (
              <li key={entry.id} className="relative">
                <span className="absolute -start-[21px] top-1 flex h-2.5 w-2.5 rounded-full border-2 border-surface bg-brand-gold" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-text">{entry.summary}</span>
                  <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-text-subtle">{titleCase(entry.change_type)}</span>
                </div>
                <p className="mt-0.5 flex items-center gap-2 text-[11px] text-text-subtle">
                  <Clock className="h-3 w-3" />
                  {formatDateTime(entry.created_at, locale)}
                  {entry.actor && (
                    <span className="inline-flex items-center gap-1"><User className="h-3 w-3" />{entry.actor}</span>
                  )}
                </p>
              </li>
            ))}
          </ol>
          {historyQuery.data?.length === 0 && (
            <div className="flex items-center justify-center gap-2 text-text-subtle">
              <History className="h-4 w-4" />
            </div>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={isolateOpen}
        onClose={() => setIsolateOpen(false)}
        onConfirm={() => isolateMutation.mutate()}
        title={t("assets.isolate")}
        message={t("assets.isolateConfirm")}
        confirmLabel={t("common.confirm")}
        loading={isolateMutation.isPending}
      />

      <button onClick={() => navigate("/assets")} className="sr-only">{t("common.back")}</button>
    </div>
  );
}
