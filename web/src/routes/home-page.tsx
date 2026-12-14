import { useTranslations } from "use-intl";

import { PageShell } from "@/components/layout/page-shell";
import { PageTitle } from "@/components/layout/page-title";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export function HomePage() {
  const t = useTranslations("home");

  return (
    <PageShell>
      <PageTitle />
      <section className="mx-auto flex max-w-2xl flex-col items-center gap-6 py-16 text-center">
        <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-lg text-muted-foreground">{t("description")}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link href="/login">{t("login")}</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/register">{t("register")}</Link>
          </Button>
        </div>
      </section>
    </PageShell>
  );
}
