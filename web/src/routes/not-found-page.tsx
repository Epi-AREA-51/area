import { useTranslations } from "use-intl";

import { PageShell } from "@/components/layout/page-shell";
import { PageTitle } from "@/components/layout/page-title";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export function NotFoundPage() {
  const t = useTranslations("notFound");

  return (
    <PageShell>
      <PageTitle title={t("title")} />
      <section className="mx-auto flex max-w-2xl flex-col items-center gap-6 px-4 py-24 text-center">
        <span className="font-mono text-sm text-muted-foreground">404</span>
        <h1 className="text-3xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("description")}</p>
        <Button asChild>
          <Link href="/">{t("home")}</Link>
        </Button>
      </section>
    </PageShell>
  );
}
