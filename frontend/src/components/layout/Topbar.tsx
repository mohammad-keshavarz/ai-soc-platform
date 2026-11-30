import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Bell,
  ChevronDown,
  Languages,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  UserRound,
  Wifi,
  WifiOff,
} from "lucide-react";
import { api } from "@/services/api";
import type { Approval, HealthStatus, Page } from "@/services/types";
import { useAuth, usePreferences } from "@/contexts/AppContext";
import { cn, initials } from "@/lib/utils";

export function Topbar({
  onMenu,
  onSearch,
  realtime,
}: {
  onMenu: () => void;
  onSearch: () => void;
  realtime: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, toggleTheme, locale, setLocale } = usePreferences();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const { data: pending } = useQuery({
    queryKey: ["approvals", "pending-count"],
    queryFn: () => api.get<Page<Approval>>("/approvals", { status: "pending", size: 1 }),
    refetchInterval: 60_000,
  });

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: () => api.get<HealthStatus>("/health"),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-border bg-bg-elevated/85 px-4 backdrop-blur-md sm:px-6">
      <button
        onClick={onMenu}
        className="rounded-lg p-2 text-text-muted hover:bg-surface-hover hover:text-text lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="h-5 w-5" />
      </button>

      <button
        onClick={onSearch}
        className="group flex h-9 flex-1 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-start text-xs text-text-subtle transition-colors hover:border-border-strong sm:max-w-md"
      >
        <Search className="h-4 w-4" />
        <span className="flex-1 truncate">{t("common.searchPlaceholder")}</span>
        <kbd className="hidden rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-text-subtle sm:inline">
          ⌘K
        </kbd>
      </button>

      <div className="ms-auto flex items-center gap-1">
        <div
          className="me-1 hidden items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] sm:flex"
          title={health ? `${health.database} · ${health.ai_provider}` : undefined}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              realtime ? "bg-success" : "bg-critical",
            )}
          />
          <span className="text-text-muted">
            {realtime ? t("dashboard.live") : t("dashboard.disconnected")}
          </span>
        </div>

        <Link
          to="/approvals"
          className="relative rounded-lg p-2 text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
          aria-label={t("nav.approvals")}
        >
          <Bell className="h-[18px] w-[18px]" />
          {(pending?.total ?? 0) > 0 && (
            <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-gold px-1 text-[9px] font-bold text-[#17110a] tabular">
              {pending?.total}
            </span>
          )}
        </Link>

        <button
          onClick={() => setLocale(locale === "en" ? "fa" : "en")}
          className="rounded-lg p-2 text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
          aria-label={t("settings.language")}
          title={locale === "en" ? "فارسی" : "English"}
        >
          <Languages className="h-[18px] w-[18px]" />
        </button>

        <button
          onClick={toggleTheme}
          className="rounded-lg p-2 text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
          aria-label={t("settings.theme")}
        >
          {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </button>

        <div className="relative ms-1" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((open) => !open)}
            className="flex items-center gap-2 rounded-xl border border-border bg-surface py-1 pe-2 ps-1 transition-colors hover:border-border-strong"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-navy text-[11px] font-semibold text-brand-gold-200">
              {user ? initials(user.full_name) : <UserRound className="h-3.5 w-3.5" />}
            </span>
            <span className="hidden max-w-[120px] truncate text-xs font-medium text-text sm:block">
              {user?.full_name}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-text-subtle" />
          </button>

          {menuOpen && (
            <div className="absolute end-0 top-full z-30 mt-2 w-64 animate-fade-in overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-lg)]">
              <div className="border-b border-border px-4 py-3">
                <p className="truncate text-sm font-medium text-text">{user?.full_name}</p>
                <p className="truncate text-xs text-text-muted">{user?.email}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {user?.roles.map((role) => (
                    <span
                      key={role}
                      className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] text-text-muted"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              </div>
              <div className="p-1.5">
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    navigate("/settings");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-text-muted hover:bg-surface-hover hover:text-text"
                >
                  <UserRound className="h-3.5 w-3.5" />
                  {t("settings.preferences")}
                </button>
                <button
                  onClick={async () => {
                    setMenuOpen(false);
                    await logout();
                    navigate("/login");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-critical hover:bg-critical/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {t("auth.signOut")}
                </button>
              </div>
              <div className="flex items-center gap-1.5 border-t border-border px-3 py-2 text-[10px] text-text-subtle">
                {realtime ? <Wifi className="h-3 w-3 text-success" /> : <WifiOff className="h-3 w-3 text-critical" />}
                {health ? `v${health.version} · ${health.database}` : t("common.loading")}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
