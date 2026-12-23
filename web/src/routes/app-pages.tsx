import { ArrowRightIcon, HistoryIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslations } from "use-intl";

import { chainOf, ChainView, EXAMPLE_CHAIN } from "@/components/chain";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageTitle } from "@/components/layout/page-title";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/features/auth/lib/session";
import { CatalogGate } from "@/features/builder/components/catalog-gate";
import { Plug } from "@/features/services/components/plug";
import { ServiceList } from "@/features/services/components/service-list";
import { useConnections } from "@/features/services/lib/api";
import { WorkflowList } from "@/features/workflows/components/workflow-list";
import { useWorkflowList } from "@/features/workflows/lib/api";
import { Link } from "@/i18n/navigation";
import { runSignal } from "@/lib/motion";

function NewWorkflowButton() {
  const t = useTranslations("workflows");
  return (
    <Button asChild size="lg">
      <Link href="/workflows/new/builder">
        <PlusIcon aria-hidden="true" className="size-5" />
        {t("new")}
      </Link>
    </Button>
  );
}

export function DashboardPage() {
  const t = useTranslations("dashboard");
  const { data: user } = useSession();
  const list = useWorkflowList();
  // Only the first page is loaded here: with more of them, the totals would be wrong.
  const workflows = list.data?.pages.flatMap((page) => page.items);
  const enabled = workflows?.filter((workflow) => workflow.enabled).length ?? 0;

  return (
    <>
      <PageTitle title={t("title")} />
      <PageHeader
        title={t("hello", { name: user?.name.split(" ")[0] ?? "" })}
        description={
          workflows && !list.hasNextPage
            ? t("summary", { total: workflows.length, enabled, paused: workflows.length - enabled })
            : list.isPending
              ? null
              : undefined
        }
        actions={<NewWorkflowButton />}
      />

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <CatalogGate placeholder={<LiveSkeleton />}>
          <LivePanel />
        </CatalogGate>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <NextService />
          <section className="flex flex-col items-start gap-5 rounded-xl bg-card p-6 md:p-8">
            <ChainView chain={EXAMPLE_CHAIN} size={56} />
            <div className="mt-auto space-y-1.5">
              <h2 className="type-h3">{t("example.title")}</h2>
              <p className="text-muted-foreground">{t("example.text")}</p>
            </div>
            <Button asChild variant="outline">
              <Link href="/workflows/example/builder">{t("example.action")}</Link>
            </Button>
          </section>
        </div>
      </div>

      <div className="mt-4">
        <EmptyState
          icon={HistoryIcon}
          title={t("activity.title")}
          description={t("activity.empty")}
        />
      </div>
    </>
  );
}

function LiveSkeleton() {
  return <Skeleton className="min-h-96 rounded-xl" />;
}

/** The signal goes through the running workflows on the first visit only, then on hover. */
let signalShown = false;

/** What runs right now, drawn on ink: the centre of the page. */
function LivePanel() {
  const t = useTranslations("dashboard.live");
  const list = useWorkflowList();
  const rows = useRef<HTMLUListElement>(null);
  const ready = list.isSuccess;

  useEffect(() => {
    if (!ready || signalShown || !rows.current) return;
    signalShown = true;
    [...rows.current.children].forEach((row, index) => {
      if (row instanceof HTMLElement) runSignal(row, 500 + index * 160);
    });
  }, [ready]);

  if (list.isPending) return <LiveSkeleton />;

  const running = (list.data?.pages.flatMap((page) => page.items) ?? [])
    .filter((workflow) => workflow.enabled)
    .slice(0, 3);

  return (
    <section
      aria-labelledby="live"
      className="flex flex-col rounded-xl bg-panel p-6 text-panel-foreground md:p-10"
    >
      <h2 id="live" className="type-h2">
        {t("title")}
      </h2>
      {running.length === 0 && (
        <p className="mt-4 text-lg">{list.isError ? t("failed") : t("none")}</p>
      )}
      <ul ref={rows} className="my-8 flex flex-1 flex-col justify-around gap-9">
        {running.map((workflow) => (
          <li
            key={workflow.id}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") runSignal(event.currentTarget);
            }}
          >
            <Link
              href={`/workflows/${workflow.id}/builder`}
              className="group grid items-center gap-x-8 gap-y-4 rounded-lg outline-offset-8 outline-ring focus-visible:outline-3 xl:grid-cols-[19rem_1fr]"
            >
              <ChainView chain={chainOf(workflow)} size={72} />
              <span className="line-clamp-2 text-xl font-medium text-pretty underline-offset-4 group-hover:underline">
                {workflow.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href="/workflows"
        className="group flex w-fit items-center gap-2 rounded-full font-semibold underline-offset-4 outline-offset-4 outline-ring hover:underline focus-visible:outline-3"
      >
        {t("all")}
        <ArrowRightIcon
          aria-hidden="true"
          className="size-5 transition-[translate] duration-200 ease-out motion-safe:group-hover:translate-x-1"
        />
      </Link>
    </section>
  );
}

/** The first service the user can still connect. Nothing once all are. */
function NextService() {
  const t = useTranslations("dashboard.next");
  const name = useTranslations("builder.services");
  const connections = useConnections();
  const next = connections.data?.find((item) => item.available && !item.connected);
  if (connections.isPending) return <Skeleton className="min-h-64 rounded-xl" />;
  if (!next) return null;
  const service = name(next.service);

  return (
    <section className="flex flex-col items-start gap-5 rounded-xl bg-fun-orange p-6 text-on-fun [--puck-off:var(--on-fun)] md:p-8">
      <Plug service={next.service} state="off" size={64} className="w-full max-w-72" />
      <div className="mt-auto space-y-1.5">
        <h2 className="type-h3">{t("title", { service })}</h2>
        <p>{t("text")}</p>
      </div>
      <Button asChild className="bg-on-fun text-panel-foreground hover:bg-on-fun/80">
        <Link href="/services">{t("action", { service })}</Link>
      </Button>
    </section>
  );
}

export function ServicesPage() {
  const t = useTranslations("services");
  return (
    <>
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} description={t("description")} />
      <ServiceList />
    </>
  );
}

export function WorkflowsPage() {
  const t = useTranslations("workflows");
  return (
    <>
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} actions={<NewWorkflowButton />} />
      <CatalogGate>
        <WorkflowList />
      </CatalogGate>
    </>
  );
}
