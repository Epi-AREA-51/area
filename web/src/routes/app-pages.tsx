import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/layout/page-header";
import { PageTitle } from "@/components/layout/page-title";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export function DashboardPage() {
  const t = useTranslations("dashboard");
  return (
    <>
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} description={t("description")} />
    </>
  );
}

export function ServicesPage() {
  const t = useTranslations("services");
  return (
    <>
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} description={t("description")} />
    </>
  );
}

export function WorkflowsPage() {
  const t = useTranslations("workflows");
  return (
    <>
      <PageTitle title={t("title")} />
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/workflows/example/builder">{t("openExample")}</Link>
            </Button>
            <Button asChild>
              <Link href="/workflows/new/builder">{t("new")}</Link>
            </Button>
          </div>
        }
      />
    </>
  );
}
