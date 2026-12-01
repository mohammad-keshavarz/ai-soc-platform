import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Globe2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  Activity,
  Bot,
  GitBranch,
} from "lucide-react";
import { useAuth, usePreferences } from "@/contexts/AppContext";
import { errorMessage } from "@/services/api";
import { LogoLockup, LogoMark } from "@/components/layout/Logo";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login } = useAuth();
  const { theme, toggleTheme, locale, setLocale } = usePreferences();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from ?? "/";

  if (user) return <Navigate to={from} replace />;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-brand-navy-700 lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, #c9962b 0, transparent 42%), radial-gradient(circle at 80% 70%, #1d3d6b 0, transparent 45%)",
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.6) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />

        <div className="relative p-10 xl:p-14">
          <LogoLockup onDark />
        </div>

        <div className="relative px-10 xl:px-14">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/5 backdrop-blur">
            <LogoMark size={46} onDark />
          </div>
          <h1 className="max-w-lg text-3xl font-semibold leading-tight text-white xl:text-[2.6rem]">
            {t("app.tagline")}
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-sidebar-text/80">
            {t("app.name")}
            {t("about.aiPolicyText") ? ` — ${t("about.aiPolicyText")}` : ""}
          </p>

          <ul className="mt-8 space-y-3.5">
            {[
              { icon: Activity, key: "dashboard.title", text: t("dashboard.subtitle") },
              { icon: Bot, key: "agents.title", text: t("agents.subtitle") },
              { icon: GitBranch, key: "playbooks.title", text: t("playbooks.subtitle") },
            ].map(({ icon: Icon, key, text }) => (
              <li key={key} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand-gold/25 bg-brand-gold/10 text-brand-gold-400">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-medium text-white">{t(key)}</p>
                  <p className="text-[11px] leading-relaxed text-sidebar-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-2 px-10 py-8 text-[11px] text-sidebar-muted xl:px-14">
          <ShieldCheck className="h-3.5 w-3.5 text-brand-gold/80" />
          {t("auth.footer")}
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-col bg-bg">
        <div className="flex items-center justify-between px-6 py-5">
          <div className="lg:hidden">
            <LogoLockup compact={false} />
          </div>
          <div className="ms-auto flex items-center gap-1">
            <button
              onClick={() => setLocale(locale === "en" ? "fa" : "en")}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs text-text-muted hover:bg-surface-hover hover:text-text"
            >
              <Globe2 className="h-4 w-4" />
              {locale === "en" ? "فارسی" : "English"}
            </button>
            <button
              onClick={toggleTheme}
              className="rounded-lg p-2 text-text-muted hover:bg-surface-hover hover:text-text"
              aria-label={t("settings.theme")}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 pb-12">
          <div className="w-full max-w-sm">
            <div className="mb-8">
              <h2 className="text-2xl font-semibold tracking-tight text-text">{t("auth.welcome")}</h2>
              <p className="mt-1.5 text-sm text-text-muted">{t("auth.subtitle")}</p>
            </div>

            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="email" className="text-xs font-medium text-text-muted">
                  {t("auth.email")}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="h-11 ps-9"
                    placeholder="analyst@organization.example"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="password" className="text-xs font-medium text-text-muted">
                  {t("auth.password")}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="h-11 px-9"
                    placeholder="••••••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-text-subtle hover:text-text"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-critical/30 bg-critical/8 px-3 py-2.5 text-xs text-critical">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting}>
                {submitting ? t("auth.signingIn") : t("auth.signIn")}
              </Button>
            </form>

            <p className="mt-5 rounded-xl border border-border bg-surface px-3 py-2.5 text-[11px] leading-relaxed text-text-subtle">
              {t("auth.demoHint")}
            </p>

            <p className="mt-8 text-center text-[11px] text-text-subtle">
              {t("app.organization")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
