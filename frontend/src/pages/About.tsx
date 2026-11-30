import { useTranslation } from "react-i18next";
import { Cpu, Fingerprint, Info, ShieldCheck, Sparkles } from "lucide-react";
import { PageHeader, InfoNote } from "@/components/ui/Misc";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { LogoLockup, LogoMark } from "@/components/layout/Logo";
import { Tag } from "@/components/ui/Badge";

const CAPABILITIES = [
  "nav.assets", "nav.vulnerabilities", "nav.siem", "nav.alerts", "nav.incidents",
  "nav.intel", "nav.hunting", "nav.network", "nav.playbooks", "nav.approvals",
  "nav.agents", "nav.dfir", "nav.reports", "nav.integrations", "nav.audit",
];

export default function AboutPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <PageHeader title={t("about.title")} subtitle={t("about.subtitle")} />

      <Card>
        <CardBody className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <LogoMark size={72} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-text">{t("app.name")}</h2>
            <p className="mt-1 text-sm text-text-muted">{t("app.tagline")}</p>
            <p className="mt-1 text-xs text-text-subtle">{t("app.organization")}</p>
          </div>
          <div className="text-end">
            <p className="text-[11px] uppercase tracking-wide text-text-subtle">{t("about.version")}</p>
            <p className="text-sm font-medium tabular">0.1.0</p>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("about.product")} action={<Info className="h-4 w-4 text-text-muted" />} />
          <CardBody className="space-y-2 text-sm text-text-muted">
            <p>{t("agents.subtitle")}</p>
            <dl className="mt-2 space-y-1.5 text-xs">
              <div className="flex justify-between gap-3"><dt className="text-text-subtle">{t("about.version")}</dt><dd className="text-text">0.1.0</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-text-subtle">{t("common.type")}</dt><dd className="text-text">Modular Monolith</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-text-subtle">{t("integrations.aiProvider")}</dt><dd className="text-text">{t("agents.providerNote")}</dd></div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t("about.branding")} action={<Fingerprint className="h-4 w-4 text-brand-gold" />} />
          <CardBody className="space-y-3">
            <InfoNote tone="neutral">{t("about.brandingNote")}</InfoNote>
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted p-4">
              <LogoLockup />
              <a href="/branding/logo-original.jpg" target="_blank" rel="noreferrer" className="text-xs text-brand-gold hover:underline">{t("common.details")}</a>
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("about.capabilities")} action={<Cpu className="h-4 w-4 text-text-muted" />} />
        <CardBody className="flex flex-wrap gap-1.5">
          {CAPABILITIES.map((key) => <Tag key={key}>{t(key)}</Tag>)}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("about.aiPolicy")} action={<ShieldCheck className="h-4 w-4 text-low" />} />
        <CardBody className="space-y-2 text-sm text-text-muted">
          <p>{t("about.aiPolicyText")}</p>
          <p className="flex items-center gap-1.5 text-xs text-text-subtle"><Sparkles className="h-3.5 w-3.5" />{t("agents.providerNote")}</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("about.license")} />
        <CardBody className="text-sm text-text-muted">{t("about.licenseText")}</CardBody>
      </Card>
    </div>
  );
}
