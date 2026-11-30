import { NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { X, ShieldCheck } from "lucide-react";
import { api } from "@/services/api";
import type { Approval, Page } from "@/services/types";
import { useAuth } from "@/contexts/AppContext";
import { cn } from "@/lib/utils";
import { LogoLockup } from "./Logo";
import { NAV_SECTIONS } from "./nav";

export function Sidebar({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { has, hasAny } = useAuth();

  const { data: pending } = useQuery({
    queryKey: ["approvals", "pending-count"],
    queryFn: () => api.get<Page<Approval>>("/approvals", { status: "pending", size: 1 }),
    refetchInterval: 60_000,
  });

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
          aria-hidden
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 start-0 z-40 flex w-[264px] flex-col border-e border-white/5 bg-sidebar transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full rtl:translate-x-full lg:!translate-x-0",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/8 px-4">
          <LogoLockup onDark />
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-sidebar-muted hover:bg-white/10 hover:text-white lg:hidden"
            aria-label={t("common.close")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {NAV_SECTIONS.map((section) => {
            const items = section.items.filter((item) => !item.permission || has(item.permission));
            if (items.length === 0) return null;
            return (
              <div key={section.titleKey}>
                <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-muted/70">
                  {t(section.titleKey)}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isApprovals = item.to === "/approvals";
                    const count = pending?.total ?? 0;
                    return (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={item.to === "/"}
                          onClick={onNavigate}
                          className={({ isActive }) =>
                            cn(
                              "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors",
                              isActive
                                ? "bg-white/10 font-medium text-white"
                                : "text-sidebar-text/85 hover:bg-white/6 hover:text-white",
                            )
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <span
                                className={cn(
                                  "absolute inset-y-1.5 start-0 w-0.5 rounded-full bg-brand-gold transition-opacity",
                                  isActive ? "opacity-100" : "opacity-0 group-hover:opacity-50",
                                )}
                              />
                              <Icon
                                className={cn(
                                  "h-4 w-4 shrink-0",
                                  isActive ? "text-brand-gold" : "text-sidebar-muted group-hover:text-sidebar-text",
                                )}
                              />
                              <span className="truncate">{t(item.labelKey)}</span>
                              {isApprovals && count > 0 && (
                                <span className="ms-auto rounded-full bg-brand-gold px-1.5 py-0.5 text-[10px] font-bold text-[#17110a] tabular">
                                  {count}
                                </span>
                              )}
                            </>
                          )}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-white/8 p-3">
          <div className="flex items-start gap-2 rounded-lg bg-white/5 px-2.5 py-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-gold" />
            <p className="text-[10px] leading-relaxed text-sidebar-muted">
              {hasAny(["approval:decide"])
                ? t("about.aiPolicyText")
                : t("auth.footer")}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
