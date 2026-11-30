import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Database, Plus, Search, Send, Signal, Upload } from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Event, LogSource } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState, InfoNote } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader, StatCard } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { DataTable, Pagination, type Column } from "@/components/ui/Table";
import { SeverityBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Misc";
import { BarList } from "@/components/charts/Charts";
import { formatDateTime, formatNumber, relativeTime, titleCase } from "@/lib/utils";

const SEVERITIES = ["critical", "high", "medium", "low", "info"];

export default function SiemPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { has } = useAuth();
  const [tab, setTab] = useState("events");

  return (
    <div>
      <PageHeader title={t("siem.title")} subtitle={t("siem.subtitle")} />
      <Tabs
        tabs={[
          { key: "events", label: t("siem.events") },
          { key: "sources", label: t("siem.logSources") },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="mt-4">{tab === "events" ? <EventsTab canIngest={has("event:ingest")} locale={locale} /> : <SourcesTab canManage={has("event:manage")} locale={locale} />}</div>
    </div>
  );
}

function EventsTab({ canIngest, locale }: { canIngest: boolean; locale: string }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [term, setTerm] = useState("");
  const [source, setSource] = useState("");
  const [severity, setSeverity] = useState("");
  const [ingestOpen, setIngestOpen] = useState(false);

  const params = useMemo(
    () => ({ page, size: 25, q: term || undefined, source: source || undefined, severity: severity || undefined }),
    [page, term, source, severity],
  );

  const { data, isLoading } = useList<Event>("events", "/events", params);

  const stats = useQuery({
    queryKey: ["event-stats"],
    queryFn: () => api.get<{ by_severity: Record<string, number>; by_source: { name: string; count: number }[] }>("/events/stats/summary"),
  });

  const columns: Column<Event>[] = [
    {
      key: "timestamp",
      header: t("audit.time"),
      width: "150px",
      render: (event) => <span className="whitespace-nowrap text-[11px] text-text-muted tabular">{formatDateTime(event.timestamp, locale)}</span>,
    },
    { key: "severity", header: t("common.severity"), render: (event) => <SeverityBadge severity={event.severity} /> },
    {
      key: "type",
      header: t("siem.eventType"),
      render: (event) => (
        <div>
          <p className="text-xs font-medium text-text">{event.event_type}</p>
          <p className="text-[10px] text-text-subtle">{event.source}</p>
        </div>
      ),
    },
    {
      key: "message",
      header: t("siem.message"),
      render: (event) => <p className="max-w-md truncate text-xs text-text-muted" title={event.message}>{event.message}</p>,
    },
    {
      key: "src",
      header: t("siem.srcIp"),
      render: (event) => <span className="font-mono text-[11px] text-text-muted">{event.src_ip ?? "—"}</span>,
    },
    {
      key: "host",
      header: t("siem.host"),
      render: (event) => <span className="text-[11px] text-text-muted">{event.host ?? "—"}</span>,
    },
    {
      key: "outcome",
      header: t("siem.outcome"),
      render: (event) => <span className="text-[11px] text-text-muted">{event.outcome ? titleCase(event.outcome) : "—"}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {SEVERITIES.map((value) => (
          <StatCard
            key={value}
            label={t(`severity.${value}`)}
            value={formatNumber(stats.data?.by_severity[value] ?? 0, locale)}
            tone={value === "critical" ? "critical" : value === "high" ? "high" : "default"}
            icon={<Database className="h-4 w-4" />}
            onClick={() => { setSeverity(severity === value ? "" : value); setPage(1); }}
          />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <Card>
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-subtle" />
              <Input value={term} onChange={(e) => { setTerm(e.target.value); setPage(1); }} placeholder={t("common.searchPlaceholder")} className="h-9 ps-8 text-xs" />
            </div>
            <Select value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1); }} className="h-9 w-auto min-w-[120px] text-xs">
              <option value="">{t("common.severity")}</option>
              {SEVERITIES.map((value) => <option key={value} value={value}>{t(`severity.${value}`)}</option>)}
            </Select>
            <Input value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }} placeholder={t("siem.source")} className="h-9 w-28 text-xs" />
            {canIngest && (
              <Button size="sm" variant="primary" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => setIngestOpen(true)}>
                {t("siem.ingest")}
              </Button>
            )}
          </div>
          <DataTable
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(event) => event.id}
            loading={isLoading}
            dense
            empty={
              <EmptyState
                icon={<Database className="h-5 w-5" />}
                title={t("siem.noEvents")}
                hint={t("siem.noEventsHint")}
              />
            }
          />
          {data && data.total > 0 && <Pagination page={data.page} pages={data.pages} total={data.total} size={data.size} onPage={setPage} />}
        </Card>

        <Card>
          <CardHeader title={t("siem.eventsPerSource")} />
          <CardBody>
            <BarList items={stats.data?.by_source ?? []} emptyLabel={t("siem.noEvents")} />
          </CardBody>
        </Card>
      </div>

      <IngestModal open={ingestOpen} onClose={() => setIngestOpen(false)} />
    </div>
  );
}

function IngestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    source: "linux-auth",
    event_type: "auth_failure",
    severity: "low",
    message: "Failed password for root from 198.51.100.23 port 40222",
    src_ip: "198.51.100.23",
    dst_ip: "",
    host: "web-prod-01.corp.local",
    user_name: "root",
    outcome: "failure",
    protocol: "tcp",
    dst_port: "",
    mitre_tactics: "Credential Access",
  });

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      api.post<{ accepted: number; alerts_created: number }>("/events/ingest", { events: [payload] }),
    onSuccess: (result) => {
      toast.success(`${t("siem.ingested")} — ${result.alerts_created} ${t("siem.alertsTriggered").toLowerCase()}`);
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["event-stats"] });
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("siem.ingest")}
      description={t("siem.ingestHint")}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            variant="primary"
            icon={<Send className="h-3.5 w-3.5" />}
            loading={mutation.isPending}
            onClick={() =>
              mutation.mutate({
                ...form,
                dst_ip: form.dst_ip || null,
                dst_port: form.dst_port ? Number(form.dst_port) : null,
                mitre_tactics: form.mitre_tactics.split(",").map((item) => item.trim()).filter(Boolean),
              })
            }
          >
            {t("common.submit")}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("siem.source")}><Input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /></Field>
        <Field label={t("siem.eventType")}><Input value={form.event_type} onChange={(e) => setForm({ ...form, event_type: e.target.value })} /></Field>
        <Field label={t("common.severity")}>
          <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
            {SEVERITIES.map((value) => <option key={value} value={value}>{t(`severity.${value}`)}</option>)}
          </Select>
        </Field>
        <Field label={t("siem.host")}><Input value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} /></Field>
        <Field label={t("siem.message")} className="sm:col-span-2">
          <Textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
        </Field>
        <Field label={t("siem.srcIp")}><Input value={form.src_ip} onChange={(e) => setForm({ ...form, src_ip: e.target.value })} /></Field>
        <Field label={t("siem.dstIp")}><Input value={form.dst_ip} onChange={(e) => setForm({ ...form, dst_ip: e.target.value })} /></Field>
        <Field label={t("siem.user")}><Input value={form.user_name} onChange={(e) => setForm({ ...form, user_name: e.target.value })} /></Field>
        <Field label={t("siem.port")}><Input type="number" value={form.dst_port} onChange={(e) => setForm({ ...form, dst_port: e.target.value })} /></Field>
        <Field label={t("siem.outcome")}><Input value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })} /></Field>
        <Field label={t("siem.protocol")}><Input value={form.protocol} onChange={(e) => setForm({ ...form, protocol: e.target.value })} /></Field>
        <Field label="MITRE tactics" hint="comma separated" className="sm:col-span-2">
          <Input value={form.mitre_tactics} onChange={(e) => setForm({ ...form, mitre_tactics: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function SourcesTab({ canManage, locale }: { canManage: boolean; locale: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", kind: "syslog", parser: "generic" });

  const sources = useQuery({
    queryKey: ["log-sources"],
    queryFn: () => api.get<LogSource[]>("/log-sources"),
  });

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<LogSource>("/log-sources", payload),
    onSuccess: () => {
      toast.success(t("common.created"));
      setOpen(false);
      setForm({ name: "", kind: "syslog", parser: "generic" });
      queryClient.invalidateQueries({ queryKey: ["log-sources"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <InfoNote icon={<Signal className="h-3.5 w-3.5" />}>
        {t("siem.ingestHint")} {t("integrations.configHint")}
      </InfoNote>

      <div className="flex items-center justify-between">
        <p className="text-xs text-text-muted">{sources.data?.length ?? 0} {t("siem.logSources")}</p>
        {canManage && (
          <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setOpen(true)}>
            {t("common.add")}
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sources.data?.map((source) => (
          <Card key={source.id}>
            <CardBody className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-text">{source.name}</p>
                  <p className="text-[11px] text-text-subtle">{titleCase(source.kind)} · {source.parser}</p>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] ${source.status === "healthy" ? "border-success/30 bg-success/10 text-success" : "border-border bg-surface-muted text-text-muted"}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${source.status === "healthy" ? "bg-success" : "bg-text-subtle"}`} />
                  {t(`status.${source.status}`)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-border pt-2 text-xs">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("siem.eventsCount")}</p>
                  <p className="font-semibold text-text tabular">{formatNumber(source.events_count, locale)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-text-subtle">{t("siem.lastEvent")}</p>
                  <p className="text-text-muted">{source.last_event_at ? relativeTime(source.last_event_at, locale) : t("common.never")}</p>
                </div>
              </div>
            </CardBody>
          </Card>
        ))}
        {sources.data?.length === 0 && (
          <Card className="sm:col-span-2 xl:col-span-3">
            <EmptyState title={t("common.noData")} hint={t("siem.noEventsHint")} />
          </Card>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("siem.logSources")}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={() => {
                if (!form.name.trim()) return toast.error(t("common.required"));
                createMutation.mutate(form);
              }}
            >
              {t("common.create")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("common.name")} required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="linux-auth" />
          </Field>
          <Field label={t("common.type")}>
            <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {["syslog", "windows-event", "network", "cloud", "edr", "application"].map((value) => (
                <option key={value} value={value}>{titleCase(value)}</option>
              ))}
            </Select>
          </Field>
          <Field label={t("siem.parser")}>
            <Input value={form.parser} onChange={(e) => setForm({ ...form, parser: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
