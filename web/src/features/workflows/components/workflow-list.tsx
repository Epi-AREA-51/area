import {
  ExternalLinkIcon,
  MoreHorizontalIcon,
  PlusIcon,
  RefreshCwIcon,
  ServerCrashIcon,
  Trash2Icon,
  WorkflowIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { useFormatter, useTranslations } from "use-intl";

import { ActivePill } from "@/components/active-pill";
import { chainOf, ChainView } from "@/components/chain";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useBuilderText } from "@/features/builder/lib/use-builder-text";
import { Link } from "@/i18n/navigation";
import type { components } from "@/lib/api/schema";
import { useGlide, useLastValue } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { useDeleteWorkflow, useSetWorkflowEnabled, useWorkflowList } from "../lib/api";

const FILTERS = ["all", "on", "off"] as const;

type Workflow = components["schemas"]["Workflow"];

/** The user's saved workflows: turn them on or off, open them in the builder, delete them. */
export function WorkflowList() {
  const t = useTranslations("workflows");
  const list = useWorkflowList();
  const [toDelete, setToDelete] = useState<Workflow | null>(null);
  // In the address, so that a filtered list can be shared and survives a reload.
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const show = params.get("show");
  const filter = show === "on" || show === "off" ? show : "all";

  const cards = useRef<HTMLUListElement>(null);
  useGlide(cards, `${filter} ${query}`);

  function update(key: "q" | "show", value: string) {
    setParams(
      (current) => {
        if (value) current.set(key, value);
        else current.delete(key);
        return current;
      },
      { replace: true },
    );
  }

  if (list.isPending) return <ListSkeleton label={t("list.loading")} />;

  if (list.isError) {
    return (
      <EmptyState
        icon={ServerCrashIcon}
        title={t("error.title")}
        description={t("error.text")}
        actions={
          <Button variant="outline" onClick={() => void list.refetch()}>
            <RefreshCwIcon aria-hidden="true" />
            {t("error.retry")}
          </Button>
        }
      />
    );
  }

  const workflows = list.data.pages.flatMap((page) => page.items);

  if (workflows.length === 0) {
    return (
      <EmptyState
        icon={WorkflowIcon}
        title={t("empty.title")}
        description={t("empty.text")}
        actions={
          <>
            <Button asChild>
              <Link href="/workflows/new/builder">
                <PlusIcon aria-hidden="true" />
                {t("new")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/workflows/example/builder">{t("openExample")}</Link>
            </Button>
          </>
        }
      />
    );
  }

  const needle = query.trim().toLocaleLowerCase();
  const shown = workflows.filter(
    (workflow) =>
      (filter === "all" || workflow.enabled === (filter === "on")) &&
      workflow.name.toLocaleLowerCase().includes(needle),
  );
  const counts = {
    all: workflows.length,
    on: workflows.filter((workflow) => workflow.enabled).length,
    off: workflows.filter((workflow) => !workflow.enabled).length,
  };

  const pill = "h-11 rounded-full px-4 font-medium sm:px-5";
  const filterText = (item: (typeof FILTERS)[number]) => (
    <>
      {t(`filter.${item}`)} {/* The totals are only known once every page is loaded. */}
      {!list.hasNextPage && <span className="tabular-nums">{counts[item]}</span>}
    </>
  );

  return (
    <section aria-label={t("list.title")}>
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <fieldset className="relative flex w-fit gap-1">
          <legend className="sr-only">{t("filter.label")}</legend>
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={filter === item}
              onClick={() => update("show", item === "all" ? "" : item)}
              className={cn(
                pill,
                "text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
              )}
            >
              {filterText(item)}
            </button>
          ))}
          <ActivePill active={filter} className="flex gap-1 bg-foreground text-background">
            {FILTERS.map((item) => (
              <span
                key={item}
                data-active={filter === item ? "" : undefined}
                className={cn(pill, "flex items-center gap-[0.25em]")}
              >
                {filterText(item)}
              </span>
            ))}
          </ActivePill>
        </fieldset>
        <Input
          type="search"
          name="q"
          autoComplete="off"
          aria-label={t("search")}
          placeholder={`${t("search")}…`}
          value={query}
          onChange={(event) => update("q", event.target.value)}
          className="md:max-w-sm"
        />
      </div>

      {shown.length === 0 && (
        <div className="flex flex-col items-start gap-4 rounded-xl bg-card p-8">
          <p className="text-lg">{t("noMatch")}</p>
          <Button variant="outline" onClick={() => setParams({}, { replace: true })}>
            {t("clear")}
          </Button>
        </div>
      )}

      <ul ref={cards} className="relative grid gap-4 md:grid-cols-2">
        {shown.map((workflow) => (
          <WorkflowCard key={workflow.id} workflow={workflow} onDelete={setToDelete} />
        ))}
        {filter === "all" && !needle && <BlankCard wide={shown.length % 2 === 0} />}
      </ul>

      {list.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            {list.isFetchingNextPage ? t("list.loadingMore") : t("list.more")}
          </Button>
        </div>
      )}

      <DeleteDialog workflow={toDelete} onClose={() => setToDelete(null)} />
    </section>
  );
}

/** One workflow: its wiring first, lit when it runs and grey when it is paused. */
function WorkflowCard({
  workflow,
  onDelete,
}: {
  workflow: Workflow;
  onDelete: (workflow: Workflow) => void;
}) {
  const t = useTranslations("workflows");
  const text = useBuilderText();
  const format = useFormatter();
  const setEnabled = useSetWorkflowEnabled();
  const href = `/workflows/${workflow.id}/builder`;

  const toggle = (enabled: boolean) => {
    // Not `disabled`: the switch would go dim for an instant at every click, and lose the focus.
    if (setEnabled.isPending) return;
    setEnabled.mutate(
      { id: workflow.id, enabled },
      {
        onSuccess: () =>
          toast.success(t(enabled ? "toggle.enabled" : "toggle.disabled", { name: workflow.name })),
        onError: () => toast.error(t("toggle.failed", { name: workflow.name })),
      },
    );
  };

  return (
    <li className="flex min-w-0 flex-col gap-6 rounded-xl bg-card p-6 md:p-8">
      <div className="flex items-start justify-between gap-2">
        <div className="flex h-32 items-center">
          <ChainView chain={chainOf(workflow)} size={72} lit={workflow.enabled} />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={t("list.actions", { name: workflow.name })}
              className="-mt-2 -mr-2"
            >
              <MoreHorizontalIcon aria-hidden="true" className="size-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <Link href={href}>
                <ExternalLinkIcon aria-hidden="true" />
                {t("list.open")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onDelete(workflow)}>
              <Trash2Icon aria-hidden="true" />
              {t("list.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <h2 className="line-clamp-3 type-h2 break-words">
        <Link
          href={href}
          className="rounded-md decoration-3 underline-offset-4 outline-offset-4 outline-ring hover:underline focus-visible:outline-3"
        >
          {workflow.name}
        </Link>
      </h2>
      {/* The drawing, in words. */}
      <p className="sr-only">{workflow.nodes.map((node) => text.nodeLabel(node)).join(", ")}</p>

      <div className="mt-auto flex items-center justify-between gap-4">
        <p className="text-muted-foreground">
          <span className="hidden sm:inline">
            {t("list.steps", { count: workflow.nodes.length })}
            {" · "}
          </span>
          {t("list.updated", {
            date: format.dateTime(new Date(workflow.updatedAt), { day: "numeric", month: "short" }),
          })}
        </p>
        <div className="flex shrink-0 items-center gap-3">
          <span aria-hidden="true" className="font-medium">
            {workflow.enabled ? t("list.enabled") : t("list.disabled")}
          </span>
          <Switch
            checked={workflow.enabled}
            onCheckedChange={toggle}
            aria-label={t("list.toggle", { name: workflow.name })}
          />
        </div>
      </div>
    </li>
  );
}

/** The last cell: three empty places, waiting for a workflow. */
function BlankCard({ wide }: { wide: boolean }) {
  const t = useTranslations("workflows");
  const outline = "size-[72px] shrink-0 border-4 border-dashed transition-colors duration-200";
  return (
    <li className={cn("flex", wide && "md:col-span-2")}>
      <Link
        href="/workflows/new/builder"
        className={cn(
          "group flex flex-1 flex-col gap-6 rounded-xl border-4 border-dashed p-6 transition-colors duration-150 outline-none hover:border-input focus-visible:ring-3 focus-visible:ring-ring md:p-7",
          wide && "md:flex-row md:items-center md:gap-10",
        )}
      >
        <span aria-hidden="true" className="flex h-32 items-center">
          <span
            className={cn(outline, "rounded-full border-kind-trigger group-hover:bg-kind-trigger")}
          />
          <span className="h-1 w-7 bg-border" />
          <span
            className={cn(
              outline,
              "scale-[0.74] rotate-45 rounded-[20%] border-[5px] border-kind-condition group-hover:bg-kind-condition group-hover:delay-60",
            )}
          />
          <span className="h-1 w-7 bg-border" />
          <span
            className={cn(
              outline,
              "rounded-[28%] border-kind-reaction group-hover:bg-kind-reaction group-hover:delay-120",
            )}
          />
        </span>
        <span className="flex flex-1 flex-col gap-2">
          <span className="type-h2">{t("blank.title")}</span>
          <span className="text-muted-foreground">{t("blank.text")}</span>
        </span>
      </Link>
    </li>
  );
}

function DeleteDialog({ workflow, onClose }: { workflow: Workflow | null; onClose: () => void }) {
  const t = useTranslations("workflows.delete");
  const remove = useDeleteWorkflow();
  const shown = useLastValue(workflow);

  const confirm = () => {
    if (!workflow) return;
    remove.mutate(workflow.id, {
      onSuccess: () => {
        toast.success(t("done", { name: workflow.name }));
        onClose();
      },
      onError: () => toast.error(t("failed", { name: workflow.name })),
    });
  };

  return (
    <Dialog open={workflow !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("title", { name: shown?.name ?? "" })}</DialogTitle>
          <DialogDescription>{t("text")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={confirm}>
            <Trash2Icon aria-hidden="true" />
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ListSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="grid gap-4 md:grid-cols-2">
      <output className="sr-only">{label}</output>
      {[0, 1, 2, 3].map((card) => (
        <Skeleton key={card} className="h-80 rounded-xl" />
      ))}
    </div>
  );
}
