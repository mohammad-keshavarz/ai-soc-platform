import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Misc";
import { LogoMark } from "@/components/layout/Logo";

export default function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <LogoMark size={44} />
      <EmptyState
        icon={<Compass className="h-5 w-5" />}
        title={t("errors.notFound")}
        hint={t("common.noDataHint")}
        action={<Link to="/"><Button variant="primary" size="sm">{t("common.back")}</Button></Link>}
      />
    </div>
  );
}
