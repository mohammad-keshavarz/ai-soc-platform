import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollText } from "lucide-react";
import type { AuditEntry } from "@/services/types";
import { useList } from "@/hooks/useList";
import { PageHeader, EmptyState } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge, Tag } from "@/components/ui/Badge";
import { formatDateTime } from "@/lib/utils";

export default function AuditPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");

  const { data, isLoading } = useList<AuditEntry>("audit", "/audit", {
    page,
    size: 25,
    sort: "created_at",
    order: "desc",
    q: q || undefined,
  });

  return (
    <div>
      <PageHeader title={t("audit.title")} subtitle={t("audit.subtitle")} />

      <div className="mb-3">
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          placeholder={t("common.searchPlaceholder")}
          className="h-9 w-full max-w-sm rounded-xl border border-border bg-bg-elevated px-3 text-sm text-text placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
        />
      </div>

      <Card>
        <CardHeader title={t("audit.title")} subtitle={`${data?.total ?? 0} ${t("common.results")}`} />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wide text-text-subtle">
                  <th className="px-4 py-2.5 text-start font-medium">{t("audit.time")}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t("audit.actor")}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t("audit.action")}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t("audit.resource")}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t("common.status")}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t("audit.ip")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {isLoading && (
                  <tr><td colSpan={6} className="px-4 py-6"><div className="skeleton h-6 rounded-lg" /></td></tr>
                )}
                {data?.items.map((entry) => (
                  <tr key={entry.id} className="hover:bg-surface-hover">
                    <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-text-subtle">{formatDateTime(entry.created_at, locale)}</td>
                    <td className="px-4 py-2.5 text-xs text-text-muted">{entry.actor_email ?? "—"}</td>
                    <td className="px-4 py-2.5"><Tag>{entry.action}</Tag></td>
                    <td className="px-4 py-2.5 text-xs text-text-muted">
                      {entry.resource_type}{entry.resource_id ? <span className="text-text-subtle"> · {entry.resource_id.slice(0, 8)}</span> : null}
                    </td>
                    <td className="px-4 py-2.5"><StatusBadge status={entry.status} /></td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-text-subtle">{entry.ip_address ?? "—"}</td>
                  </tr>
                ))}
                {data?.items.length === 0 && !isLoading && (
                  <tr><td colSpan={6}><EmptyState compact icon={<ScrollText className="h-4 w-4" />} title={t("audit.emptyTitle")} hint={t("audit.emptyHint")} /></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardBody>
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
