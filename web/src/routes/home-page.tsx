import { ArrowRightIcon } from "lucide-react";
import { useTranslations } from "use-intl";

import { PageShell } from "@/components/layout/page-shell";
import { PageTitle } from "@/components/layout/page-title";
import { Button } from "@/components/ui/button";
import { WorkflowPreview } from "@/components/workflow-preview";
import { Link } from "@/i18n/navigation";

const STEPS = ["trigger", "condition", "reactions"] as const;

export function HomePage() {
  const t = useTranslations("home");

  return (
    <PageShell>
      <PageTitle />
      <section className="border-b">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-24">
          <div className="flex flex-col items-start gap-6">
            <h1 className="text-4xl font-semibold sm:text-5xl">{t("title")}</h1>
            <p className="max-w-xl text-lg text-muted-foreground">{t("description")}</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-10 px-4">
                <Link href="/register">
                  {t("register")}
                  <ArrowRightIcon aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-10 px-4">
                <Link href="/workflows/example/builder">{t("example")}</Link>
              </Button>
            </div>
          </div>
          <div className="flex justify-center lg:justify-end">
            <div className="w-full max-w-md rounded-lg border bg-muted/50 p-5">
              <WorkflowPreview />
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="how" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <h2 id="how" className="mb-8 text-2xl font-semibold">
          {t("steps.title")}
        </h2>
        <ol className="grid gap-8 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step} className="flex flex-col gap-2 border-t-2 border-primary pt-4">
              <span className="font-mono text-sm text-muted-foreground">0{index + 1}</span>
              <h3 className="text-lg font-semibold">{t(`steps.${step}.title`)}</h3>
              <p className="text-muted-foreground">{t(`steps.${step}.text`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="mt-auto border-t">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
          {t("footer")}
        </div>
      </footer>
    </PageShell>
  );
}
