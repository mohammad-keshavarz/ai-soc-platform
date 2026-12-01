import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

/**
 * Official mark, used unmodified. The "dark" variants are derived only by
 * recolouring the navy line work so it stays legible on dark surfaces.
 */
export function LogoMark({
  size = 32,
  onDark = false,
  className,
}: {
  size?: number;
  onDark?: boolean;
  className?: string;
}) {
  return (
    <img
      src={onDark ? "/branding/logo-mark-dark.png" : "/branding/logo-mark.png"}
      alt="AI SOC Platform"
      width={size}
      height={size}
      className={cn("shrink-0 object-contain", className)}
      draggable={false}
    />
  );
}

export function LogoLockup({
  onDark = false,
  compact = false,
  className,
}: {
  onDark?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark size={compact ? 26 : 34} onDark={onDark} />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              "truncate text-[13px] font-semibold tracking-wide",
              onDark ? "text-white" : "text-text",
            )}
          >
            AI SOC PLATFORM
          </div>
          <div
            className={cn(
              "truncate text-[10px] tracking-[0.18em] uppercase",
              onDark ? "text-brand-gold-400/90" : "text-text-subtle",
            )}
          >
            Security Operations
          </div>
          <div
            className={cn(
              "truncate text-[11px] font-medium",
              onDark ? "text-white/80" : "text-text-subtle",
            )}
          >
            {t("app.subtitle")}
          </div>
        </div>
      )}
    </div>
  );
}
