import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Download,
  Plus,
  Radar,
  Search,
  Server,
  ShieldOff,
  Upload,
} from "lucide-react";
import { api, errorMessage } from "@/services/api";
import type { Asset, Page } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader } from "@/components/ui/Misc";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea, Field } from "@/components/ui/Field";
import { DataTable, Pagination, type Column } from "@/components/ui/Table";
import { SeverityBadge, StatusBadge, Tag } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatDateTime, formatNumber, titleCase, downloadText, csvEscape } from "@/lib/utils";

const ASSET_TYPES = ["server", "workstation", "network", "database", "cloud", "container", "iot", "other"];
const CRITICALITIES = ["critical", "high", "medium", "low"];
const EXPOSURES = ["internal", "external", "dmz", "cloud"];
const STATUSES = ["active", "inactive", "isolated", "decommissioned"];

interface AssetForm {
  name: string;
  hostname: string;
  ip_address: string;
  mac_address: string;
  asset_type: string;
  os: string;
  criticality: string;
  exposure: string;
  owner: string;
  location: string;
  department: string;
  tags: string;
}

const EMPTY_FORM: AssetForm = {
  name: "",
  hostname: "",
  ip_address: "",
  mac_address: "",
  asset_type: "server",
  os: "",
  criticality: "medium",
  exposure: "internal",
  owner: "",
  location: "",
  department: "",
  tags: "",
};

export default function AssetsPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { has } = useAuth();

  const [page, setPage] = useState(1);
  const [term, setTerm] = useState("");
  const [criticality, setCriticality] = useState("");
  const [status, setStatus] = useState("");
  const [exposure, setExposure] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [form, setForm] = useState<AssetForm>(EMPTY_FORM);

  const params = useMemo(
    () => ({
      page,
      size: 20,
      q: term || undefined,
      criticality: criticality || undefined,
      status: status || undefined,
      exposure: exposure || undefined,
      sort: "name",
      order: "asc" as const,
    }),
    [page, term, criticality, status, exposure],
  );

  const { data, isLoading, error } = useList<Asset>("assets", "/assets", params);

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<Asset>("/assets", payload),
    onSuccess: () => {
      toast.success(t("common.created"));
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      queryClient.invalidateQueries({ queryKey: ["assets"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const submit = () => {
    if (!form.name.trim()) {
      toast.error(t("common.required"));
      return;
    }
    createMutation.mutate({
      ...form,
      hostname: form.hostname || null,
      ip_address: form.ip_address || null,
      mac_address: form.mac_address || null,
      os: form.os || null,
      owner: form.owner || null,
      location: form.location || null,
      department: form.department || null,
      tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
    });
  };

  const columns: Column<Asset>[] = [
    {
      key: "name",
      header: t("assets.name"),
      render: (asset) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-text-muted">
            <Server className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <Link
              to={`/assets/${asset.id}`}
              onClick={(event) => event.stopPropagation()}
              className="block truncate text-sm font-medium text-text hover:text-brand-gold"
            >
              {asset.name}
            </Link>
            <span className="block truncate text-[11px] text-text-subtle">
              {asset.hostname ?? asset.ip_address ?? "—"}
            </span>
          </div>
        </div>
      ),
    },
    { key: "type", header: t("assets.type"), render: (a) => <span className="text-xs">{titleCase(a.asset_type)}</span> },
    { key: "criticality", header: t("assets.criticality"), render: (a) => <SeverityBadge severity={a.criticality} /> },
    {
      key: "exposure",
      header: t("assets.exposure"),
      render: (a) => <span className="text-xs text-text-muted">{titleCase(a.exposure)}</span>,
    },
    { key: "status", header: t("common.status"), render: (a) => <StatusBadge status={a.status} /> },
    {
      key: "vulns",
      header: t("assets.vulnerabilities"),
      render: (a) => (
        <span className={`text-xs tabular ${a.vulnerability_count ? "font-semibold text-high" : "text-text-subtle"}`}>
          {a.vulnerability_count}
        </span>
      ),
    },
    {
      key: "last_seen",
      header: t("assets.lastSeen"),
      render: (a) => <span className="whitespace-nowrap text-[11px] text-text-muted">{formatDateTime(a.last_seen_at, locale)}</span>,
    },
  ];

  const exportCsv = () => {
    if (!data) return;
    const header = ["name", "hostname", "ip_address", "type", "criticality", "exposure", "status", "owner", "tags"];
    const rows = data.items.map((asset) =>
      [asset.name, asset.hostname, asset.ip_address, asset.asset_type, asset.criticality, asset.exposure, asset.status, asset.owner, asset.tags.join("|")].map(csvEscape).join(","),
    );
    downloadText(`assets-${new Date().toISOString().slice(0, 10)}.csv`, [header.join(","), ...rows].join("\n"));
  };

  return (
    <div>
      <PageHeader
        title={t("assets.title")}
        subtitle={t("assets.subtitle")}
        actions={
          <>
            <Button size="sm" variant="outline" icon={<Download className="h-3.5 w-3.5" />} onClick={exportCsv} disabled={!data?.items.length}>
              {t("common.export")}
            </Button>
            {has("asset:discover") && (
              <Button size="sm" variant="outline" icon={<Radar className="h-3.5 w-3.5" />} onClick={() => setDiscoverOpen(true)}>
                {t("assets.discover")}
              </Button>
            )}
            {has("asset:manage") && (
              <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateOpen(true)}>
                {t("assets.add")}
              </Button>
            )}
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-subtle" />
            <Input
              value={term}
              onChange={(event) => {
                setTerm(event.target.value);
                setPage(1);
              }}
              placeholder={t("common.searchPlaceholder")}
              className="h-9 ps-8 text-xs"
            />
          </div>
          <Select value={criticality} onChange={(e) => { setCriticality(e.target.value); setPage(1); }} className="h-9 w-auto min-w-[130px] text-xs">
            <option value="">{t("assets.criticality")}: {t("common.all")}</option>
            {CRITICALITIES.map((value) => (
              <option key={value} value={value}>{t(`severity.${value}`)}</option>
            ))}
          </Select>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-9 w-auto min-w-[120px] text-xs">
            <option value="">{t("common.status")}: {t("common.all")}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>{t(`status.${value}`)}</option>
            ))}
          </Select>
          <Select value={exposure} onChange={(e) => { setExposure(e.target.value); setPage(1); }} className="h-9 w-auto min-w-[120px] text-xs">
            <option value="">{t("assets.exposure")}: {t("common.all")}</option>
            {EXPOSURES.map((value) => (
              <option key={value} value={value}>{t(`assets.exposures.${value}`)}</option>
            ))}
          </Select>
        </div>

        <DataTable
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(asset) => asset.id}
          loading={isLoading}
          onRowClick={(asset) => navigate(`/assets/${asset.id}`)}
          empty={
            <div className="py-12 text-center">
              <Server className="mx-auto mb-2 h-6 w-6 text-text-subtle" />
              <p className="text-sm font-medium text-text">{t("assets.emptyTitle")}</p>
              <p className="mt-1 text-xs text-text-muted">{error ? errorMessage(error) : t("assets.emptyHint")}</p>
            </div>
          }
        />
        {data && data.total > 0 && (
          <Pagination page={data.page} pages={data.pages} total={data.total} size={data.size} onPage={setPage} />
        )}
      </Card>

      {/* Create asset */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t("assets.add")}
        description={t("assets.subtitle")}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>{t("common.cancel")}</Button>
            <Button variant="primary" onClick={submit} loading={createMutation.isPending}>{t("common.create")}</Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("assets.name")} required className="sm:col-span-2">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="web-prod-01" />
          </Field>
          <Field label={t("assets.hostname")}>
            <Input value={form.hostname} onChange={(e) => setForm({ ...form, hostname: e.target.value })} />
          </Field>
          <Field label={t("assets.ip")}>
            <Input value={form.ip_address} onChange={(e) => setForm({ ...form, ip_address: e.target.value })} placeholder="10.20.30.11" />
          </Field>
          <Field label={t("assets.type")}>
            <Select value={form.asset_type} onChange={(e) => setForm({ ...form, asset_type: e.target.value })}>
              {ASSET_TYPES.map((value) => <option key={value} value={value}>{t(`assets.types.${value}`)}</option>)}
            </Select>
          </Field>
          <Field label={t("assets.os")}>
            <Input value={form.os} onChange={(e) => setForm({ ...form, os: e.target.value })} placeholder="Ubuntu 26.04" />
          </Field>
          <Field label={t("assets.criticality")}>
            <Select value={form.criticality} onChange={(e) => setForm({ ...form, criticality: e.target.value })}>
              {CRITICALITIES.map((value) => <option key={value} value={value}>{t(`severity.${value}`)}</option>)}
            </Select>
          </Field>
          <Field label={t("assets.exposure")}>
            <Select value={form.exposure} onChange={(e) => setForm({ ...form, exposure: e.target.value })}>
              {EXPOSURES.map((value) => <option key={value} value={value}>{t(`assets.exposures.${value}`)}</option>)}
            </Select>
          </Field>
          <Field label={t("assets.owner")}>
            <Input value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
          </Field>
          <Field label={t("assets.department")}>
            <Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          </Field>
          <Field label={t("assets.location")}>
            <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </Field>
          <Field label={t("assets.tags")} hint="comma separated" className="sm:col-span-2">
            <Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="production, web" />
          </Field>
        </div>
      </Modal>

      <DiscoveryModal open={discoverOpen} onClose={() => setDiscoverOpen(false)} />
    </div>
  );
}

function DiscoveryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<"manual_import" | "nmap">("manual_import");
  const [scope, setScope] = useState("");
  const [hosts, setHosts] = useState(
    '[\n  { "name": "app-prod-01", "hostname": "app-prod-01.corp.local", "ip_address": "10.20.30.21", "asset_type": "server", "criticality": "high" }\n]',
  );

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post<{ status: string; message?: string; created?: number; updated?: number }>("/assets/discovery/run", payload),
    onSuccess: (result) => {
      if (result.status === "approval_required") {
        toast.info(result.message ?? "Approval required");
      } else {
        toast.success(`${t("assets.discovered")} — ${result.created ?? 0} new, ${result.updated ?? 0} updated`);
        queryClient.invalidateQueries({ queryKey: ["assets"] });
      }
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const submit = () => {
    if (method === "nmap") {
      if (!scope.trim()) {
        toast.error(t("common.required"));
        return;
      }
      mutation.mutate({ method, scope, note: "Requested from asset discovery dialog." });
      return;
    }
    try {
      const parsed = JSON.parse(hosts);
      if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("empty");
      mutation.mutate({ method, hosts: parsed });
    } catch {
      toast.error("Provide a JSON array of hosts.");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("assets.discoveryTitle")}
      description={t("assets.discoveryHint")}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={submit} loading={mutation.isPending} icon={method === "nmap" ? <ShieldOff className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}>
            {method === "nmap" ? t("assets.activeScan") : t("assets.importHosts")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("assets.discover")}>
          <Select value={method} onChange={(e) => setMethod(e.target.value as "manual_import" | "nmap")}>
            <option value="manual_import">{t("assets.importHosts")}</option>
            <option value="nmap">{t("assets.activeScan")}</option>
          </Select>
        </Field>
        {method === "nmap" ? (
          <Field label={t("assets.scope")} hint="Active scanning is routed to the approval queue and never started automatically.">
            <Input value={scope} onChange={(e) => setScope(e.target.value)} placeholder="10.20.30.0/24" />
          </Field>
        ) : (
          <Field label={t("assets.importHosts")}>
            <Textarea value={hosts} onChange={(e) => setHosts(e.target.value)} rows={9} className="font-mono text-xs" />
          </Field>
        )}
      </div>
    </Modal>
  );
}
