import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Search, CornerDownLeft, Loader2 } from "lucide-react";
import { api } from "@/services/api";
import type { SearchResults } from "@/services/types";
import { Modal } from "@/components/ui/Modal";
import { cn, titleCase } from "@/lib/utils";
import { severityStyle } from "@/lib/severity";

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTerm("");
      setDebounced("");
      setActive(0);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(term.trim()), 220);
    return () => window.clearTimeout(timer);
  }, [term]);

  const { data, isFetching } = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.get<SearchResults>("/search", { q: debounced, limit: 5 }),
    enabled: open && debounced.length >= 2,
    staleTime: 15_000,
  });

  const flat = useMemo(() => {
    if (!data) return [] as { title: string; subtitle: string; href: string; severity: string; group: string }[];
    return Object.entries(data.groups).flatMap(([group, items]) =>
      items.map((item) => ({ ...item, group })),
    );
  }, [data]);

  useEffect(() => setActive(0), [debounced]);

  const go = (href: string) => {
    onClose();
    navigate(href);
  };

  return (
    <Modal open={open} onClose={onClose} title={t("common.search")} size="lg">
      <div className="-mx-1 space-y-3">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-elevated px-3">
          <Search className="h-4 w-4 text-text-subtle" />
          <input
            ref={inputRef}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((index) => Math.min(index + 1, Math.max(flat.length - 1, 0)));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((index) => Math.max(index - 1, 0));
              } else if (event.key === "Enter" && flat[active]) {
                go(flat[active].href);
              }
            }}
            placeholder={t("common.searchPlaceholder")}
            className="h-11 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-text-subtle"
          />
          {isFetching && <Loader2 className="h-4 w-4 animate-spin text-text-subtle" />}
        </div>

        {debounced.length < 2 && (
          <p className="px-1 py-6 text-center text-xs text-text-subtle">
            {t("common.search")} — {t("nav.assets")}, {t("nav.alerts")}, {t("nav.incidents")}, {t("nav.intel")}…
          </p>
        )}

        {debounced.length >= 2 && flat.length === 0 && !isFetching && (
          <p className="px-1 py-6 text-center text-xs text-text-subtle">{t("common.noResults")}</p>
        )}

        <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
          {flat.map((item, index) => (
            <li key={`${item.group}-${item.href}`}>
              <button
                onMouseEnter={() => setActive(index)}
                onClick={() => go(item.href)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-start",
                  index === active ? "bg-surface-hover" : "hover:bg-surface-hover/60",
                )}
              >
                <span
                  className={cn("h-2 w-2 shrink-0 rounded-full", severityStyle(item.severity).dot)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-text">{item.title}</span>
                  <span className="block truncate text-[11px] text-text-subtle">{item.subtitle}</span>
                </span>
                <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-text-subtle">
                  {titleCase(item.group)}
                </span>
                {index === active && <CornerDownLeft className="h-3.5 w-3.5 text-text-subtle" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
