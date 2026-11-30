import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Activity, Ban, Globe2, Network, Radio } from "lucide-react";
import { api } from "@/services/api";
import type { Event, Page } from "@/services/types";
import { PageHeader, EmptyState, InfoNote, ErrorState } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader, StatCard } from "@/components/ui/Card";
import { SeverityBadge } from "@/components/ui/Badge";
import { DataTable, type Column } from "@/components/ui/Table";
import { BarList } from "@/components/charts/Charts";
import { formatDateTime, formatNumber } from "@/lib/utils";

export default function NetworkPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;

  const events = useQuery({
    queryKey: ["network-events"],
    queryFn: () => api.get<Page<Event>>("/events", { size: 200, sort: "timestamp", order: "desc" }),
    refetchInterval: 60_000,
  });

  const flows = useMemo(() => {
    return (events.data?.items ?? []).filter(
      (event) =>
        event.dst_ip ||
        event.protocol ||
        /flow|network|dns|scan|conn/i.test(event.event_type),
    );
  }, [events.data]);

  const stats = useMemo(() => {
    const byProtocol: Record<string, number> = {};
    const byDestination: Record<string, number> = {};
    const byPort: Record<string, number> = {};
    let blocked = 0;
    flows.forEach((flow) => {
      if (flow.protocol) byProtocol[flow.protocol] = (byProtocol[flow.protocol] ?? 0) + 1;
      if (flow.dst_ip) byDestination[flow.dst_ip] = (byDestination[flow.dst_ip] ?? 0) + 1;
      if (flow.dst_port) byPort[String(flow.dst_port)] = (byPort[String(flow.dst_port)] ?? 0) + 1;
      if (/block|deny|drop/i.test(flow.outcome ?? "")) blocked += 1;
    });
    const top = (record: Record<string, number>) =>
      Object.entries(record)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);
    return { byProtocol: top(byProtocol), byDestination: top(byDestination), byPort: top(byPort), blocked };
  }, [flows]);

  if (events.error) return <ErrorState message={(events.error as Error).message} onRetry={() => events.refetch()} />;

  const columns: Column<Event>[] = [
    { key: "time", header: t("audit.time"), render: (event) => <span className="whitespace-nowrap text-[11px] text-text-muted tabular">{formatDateTime(event.timestamp, locale)}</span> },
    { key: "severity", header: t("common.severity"), render: (event) => <SeverityBadge severity={event.severity} /> },
    { key: "src", header: t("siem.srcIp"), render: (event) => <span className="font-mono text-[11px]">{event.src_ip ?? "—"}{event.src_port ? `:${event.src_port}` : ""}</span> },
    { key: "dst", header: t("siem.dstIp"), render: (event) => <span className="font-mono text-[11px]">{event.dst_ip ?? "—"}{event.dst_port ? `:${event.dst_port}` : ""}</span> },
    { key: "protocol", header: t("siem.protocol"), render: (event) => <span className="text-[11px] uppercase text-text-muted">{event.protocol ?? "—"}</span> },
    { key: "host", header: t("siem.host"), render: (event) => <span className="text-[11px] text-text-muted">{event.host ?? "—"}</span> },
    {
      key: "outcome",
      header: t("siem.outcome"),
      render: (event) => (
        <span className={`text-[11px] ${/block|deny|drop/i.test(event.outcome ?? "") ? "font-medium text-critical" : "text-text-muted"}`}>
          {event.outcome ?? "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title={t("network.title")} subtitle={t("network.subtitle")} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t("network.flows")} value={formatNumber(flows.length, locale)} icon={<Network className="h-4 w-4" />} />
        <StatCard label={t("network.blocked")} value={formatNumber(stats.blocked, locale)} tone={stats.blocked ? "critical" : "default"} icon={<Ban className="h-4 w-4" />} />
        <StatCard label={t("network.protocols")} value={stats.byProtocol.length} icon={<Radio className="h-4 w-4" />} />
        <StatCard label={t("network.topDestinations")} value={stats.byDestination.length} icon={<Globe2 className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title={t("network.topDestinations")} />
          <CardBody><BarList items={stats.byDestination} emptyLabel={t("network.noFlows")} /></CardBody>
        </Card>
        <Card>
          <CardHeader title={t("network.protocols")} />
          <CardBody><BarList items={stats.byProtocol} emptyLabel={t("network.noFlows")} tone="bg-info" /></CardBody>
        </Card>
        <Card>
          <CardHeader title={t("siem.port")} />
          <CardBody><BarList items={stats.byPort} emptyLabel={t("network.noFlows")} tone="bg-high" /></CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title={t("network.flows")}
          subtitle={`${flows.length} / ${events.data?.total ?? 0} ${t("siem.events")}`}
          action={<Activity className="h-4 w-4 text-text-subtle" />}
        />
        <DataTable
          columns={columns}
          rows={flows.slice(0, 50)}
          rowKey={(event) => event.id}
          loading={events.isLoading}
          dense
          empty={<EmptyState icon={<Network className="h-5 w-5" />} title={t("network.noFlows")} hint={t("network.noFlowsHint")} />}
        />
      </Card>

      <InfoNote icon={<Radio className="h-3.5 w-3.5" />}>{t("network.integrationNote")}</InfoNote>
    </div>
  );
}
