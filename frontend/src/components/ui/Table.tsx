import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
import { EmptyState } from "./Misc";

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  width?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  empty,
  onRowClick,
  footer,
  dense,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  footer?: ReactNode;
  dense?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-start text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-muted/60">
            {columns.map((column) => (
              <th
                key={column.key}
                style={{ width: column.width }}
                className={cn(
                  "px-4 py-2.5 text-start text-[11px] font-semibold uppercase tracking-wide text-text-subtle",
                  column.className,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading &&
            Array.from({ length: 6 }).map((_, index) => (
              <tr key={`skeleton-${index}`} className="border-b border-border/60">
                {columns.map((column) => (
                  <td key={column.key} className="px-4 py-3">
                    <div className="skeleton h-3.5 w-full max-w-[140px] rounded" />
                  </td>
                ))}
              </tr>
            ))}
          {!loading &&
            rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  "border-b border-border/60 transition-colors last:border-0",
                  onRowClick && "cursor-pointer hover:bg-surface-hover/60",
                )}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      "px-4 text-text",
                      dense ? "py-2" : "py-3",
                      column.className,
                    )}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
        {footer && <tfoot className="border-t border-border">{footer}</tfoot>}
      </table>
      {!loading && rows.length === 0 && (empty ?? <EmptyState title="No records" />)}
    </div>
  );
}

export function Pagination({
  page,
  pages,
  total,
  size,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  size: number;
  onPage: (page: number) => void;
}) {
  const { t } = useTranslation();
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  return (
    <div className="flex flex-col gap-2 border-t border-border px-4 py-3 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between">
      <span className="tabular">
        {t("common.showing")} {from}–{to} {t("common.of")} {total}
      </span>
      <div className="flex items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          icon={<ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />}
        >
          {t("common.previous")}
        </Button>
        <span className="px-2 tabular">
          {page} / {Math.max(pages, 1)}
        </span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onPage(page + 1)}
          disabled={page >= pages}
        >
          {t("common.next")}
          <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </Button>
      </div>
    </div>
  );
}
