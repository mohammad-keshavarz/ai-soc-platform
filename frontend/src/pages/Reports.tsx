import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Download, FileSpreadsheet, FileText, Info, ShieldCheck } from "lucide-react";
import { api, errorMessage, http } from "@/services/api";
import type { Report } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState, InfoNote } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { StatusBadge, Tag } from "@/components/ui/Badge";
import { formatBytes, formatDateTime, titleCase } from "@/lib/utils";

interface ReportKinds {
  kinds: { key: string; label: string }[];
  formats: string[];
}

async function downloadReport(report: Report) {
  const response = await http.get(`/reports/${report.id}/download`, { responseType: "blob" });
  const blob = new Blob([response.data], { type: report.format === "pdf" ? "application/pdf" : "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${report.kind}-${report.id}.${report.format}`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const [page, setPage] = useState(1);

  const kinds = useQuery({ queryKey: ["report-kinds"], queryFn: () => api.get<ReportKinds>("/reports/kinds"), staleTime: 300_000 });
  const { data, isLoading } = useList<Report>("reports", "/reports", { page, size: 12, sort: "created_at", order: "desc" });

  const [kind, setKind] = useState("soc_operations");
  const [format, setFormat] = useState("pdf");
  const [title, setTitle] = useState("");

  const generateMutation = useMutation({
    mutationFn: () => api.post<Report>("/reports", { kind, format, title: title.trim() || null }),
    onSuccess: (report) => {
      toast.success(t("reports.generated"));
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      void downloadReport(report).catch(() => undefined);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const downloadMutation = useMutation({
    mutationFn: (report: Report) => downloadReport(report),
    onError: (err) => toast.error(errorMessage(err)),
  });

  const kindLabel = (key: string) => kinds.data?.kinds.find((k) => k.key === key)?.label ?? titleCase(key);

  return (
    <div className="space-y-4">
      <PageHeader title={t("reports.title")} subtitle={t("reports.subtitle")} />

      {has("report:generate") && (
        <Card>
          <CardHeader title={t("reports.generate")} />
          <CardBody className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t("reports.kind")}>
                <Select value={kind} onChange={(e) => setKind(e.target.value)}>
                  {(kinds.data?.kinds ?? []).map((item) => (
                    <option key={item.key} value={item.key}>{item.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("reports.format")}>
                <Select value={format} onChange={(e) => setFormat(e.target.value)}>
                  {(kinds.data?.formats ?? ["pdf", "csv"]).map((fmt) => (
                    <option key={fmt} value={fmt}>{fmt.toUpperCase()}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t("common.name")}>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("common.optional")} />
              </Field>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-text-subtle">
                <Info className="h-3.5 w-3.5" />
                {t("reports.complianceNote")}
              </span>
              <Button
                variant="primary"
                loading={generateMutation.isPending}
                icon={format === "pdf" ? <FileText className="h-4 w-4" /> : <FileSpreadsheet className="h-4 w-4" />}
                onClick={() => generateMutation.mutate()}
              >
                {t("reports.generate")}
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      <InfoNote icon={<ShieldCheck className="h-3.5 w-3.5" />} tone="neutral">
        {t("about.brandingNote")}
      </InfoNote>

      <Card>
        <CardHeader title={t("reports.history")} subtitle={`${data?.total ?? 0} ${t("common.results")}`} />
        <div className="divide-y divide-border/60">
          {isLoading && <div className="p-4"><div className="skeleton h-16 rounded-lg" /></div>}
          {data?.items.map((report) => (
            <div key={report.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-navy/10 text-brand-navy dark:bg-brand-gold/10 dark:text-brand-gold">
                {report.format === "pdf" ? <FileText className="h-4 w-4" /> : <FileSpreadsheet className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-text">{report.title}</p>
                <p className="text-[11px] text-text-subtle">
                  {kindLabel(report.kind)} · {t("reports.generatedBy")} {report.generated_by ?? "—"} · {formatDateTime(report.created_at, locale)}
                </p>
              </div>
              <Tag>{report.format.toUpperCase()}</Tag>
              <span className="text-[11px] text-text-subtle">{formatBytes(report.size_bytes)}</span>
              <StatusBadge status={report.status} />
              <Button size="sm" variant="secondary" icon={<Download className="h-3.5 w-3.5" />} onClick={() => downloadMutation.mutate(report)}>
                {t("reports.download")}
              </Button>
            </div>
          ))}
          {data?.items.length === 0 && !isLoading && <EmptyState compact icon={<FileText className="h-4 w-4" />} title={t("reports.emptyTitle")} hint={t("reports.emptyHint")} />}
        </div>
        {data && data.pages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-2">
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("common.previous")}</Button>
            <span className="text-xs text-text-muted">{page} / {data.pages}</span>
            <Button size="sm" variant="ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>{t("common.next")}</Button>
          </div>
        )}
      </Card>
    </div>
  );
}
