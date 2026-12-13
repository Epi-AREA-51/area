import {
  ArrowRightIcon,
  HistoryIcon,
  PlugIcon,
  PlusIcon,
  WorkflowIcon,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "use-intl";

import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageTitle } from "@/components/layout/page-title";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

const START = [
  { key: "services", href: "/services", icon: PlugIcon },
  { key: "create", href: "/workflows/new/builder", icon: PlusIcon },
  { key: "example", href: "/workflows/example/builder", icon: WorkflowIcon },
] as const satisfies readonly { key: string; href: string; icon: LucideIcon }[];

export function DashboardPage() {
  const t = useTranslations("dashboard");
  return (
    <>
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} description={t("description")} />

      <section aria-labelledby="start" className="mb-10">
        <h2 id="start" className="mb-4 text-lg font-semibold">
          {t("start.title")}
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {START.map(({ key, href, icon: Icon }, index) => (
            <li key={key}>
              <Link
                href={href}
                className="group flex h-full flex-col gap-3 rounded-lg border bg-card p-5 transition-colors hover:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="flex items-center justify-between">
                  <span className="flex size-9 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">0{index + 1}</span>
                </span>
                <span className="font-semibold">{t(`start.${key}.title`)}</span>
                <span className="text-sm text-muted-foreground">{t(`start.${key}.text`)}</span>
                <span className="mt-auto flex items-center gap-1 text-sm font-medium text-primary">
                  {t(`start.${key}.action`)}
                  <ArrowRightIcon
                    aria-hidden="true"
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <EmptyState
        icon={HistoryIcon}
        title={t("activity.title")}
        description={t("activity.empty")}
      />
    </>
  );
}

export function ServicesPage() {
  const t = useTranslations("services");
  return (
    <>
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} description={t("description")} />
      <EmptyState icon={PlugIcon} title={t("empty.title")} description={t("empty.text")} />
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
          <Button asChild size="lg">
            <Link href="/workflows/new/builder">
              <PlusIcon aria-hidden="true" />
              {t("new")}
            </Link>
          </Button>
        }
      />
      <EmptyState
        icon={WorkflowIcon}
        title={t("empty.title")}
        description={t("empty.text")}
        actions={
          <>
            <Button asChild>
              <Link href="/workflows/new/builder">{t("new")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/workflows/example/builder">{t("openExample")}</Link>
            </Button>
          </>
        }
      />
    </>
  );
}
