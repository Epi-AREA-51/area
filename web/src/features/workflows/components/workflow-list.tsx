import {
  ExternalLinkIcon,
  MoreHorizontalIcon,
  PlusIcon,
  RefreshCwIcon,
  ServerCrashIcon,
  Trash2Icon,
  WorkflowIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useFormatter, useTranslations } from "use-intl";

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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { getNodeType, type ServiceId } from "@/features/builder/lib/catalog";
import { SERVICE_ICONS } from "@/features/builder/lib/service-icons";
import { useBuilderText } from "@/features/builder/lib/use-builder-text";
import { Link } from "@/i18n/navigation";
import type { components } from "@/lib/api/schema";

import { useDeleteWorkflow, useSetWorkflowEnabled, useWorkflowList } from "../lib/api";

type Workflow = components["schemas"]["Workflow"];

/** The user's saved workflows: turn them on or off, open them in the builder, delete them. */
export function WorkflowList() {
  const t = useTranslations("workflows");
  const list = useWorkflowList();
  const [toDelete, setToDelete] = useState<Workflow | null>(null);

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

  const enabledCount = workflows.filter((workflow) => workflow.enabled).length;

  return (
    <section aria-labelledby="workflow-list-title" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="workflow-list-title" className="text-lg font-semibold">
          {t("list.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("list.count", { total: workflows.length, enabled: enabledCount })}
        </p>
      </div>

      <ul className="divide-y rounded-lg border bg-card">
        {workflows.map((workflow) => (
          <WorkflowRow key={workflow.id} workflow={workflow} onDelete={setToDelete} />
        ))}
      </ul>

      {list.hasNextPage && (
        <div className="flex justify-center">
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

function WorkflowRow({
  workflow,
  onDelete,
}: {
  workflow: Workflow;
  onDelete: (workflow: Workflow) => void;
}) {
  const t = useTranslations("workflows");
  const format = useFormatter();
  const text = useBuilderText();
  const setEnabled = useSetWorkflowEnabled();

  const href = `/workflows/${workflow.id}/builder`;
  const trigger = workflow.nodes.find((node) => getNodeType(node.type)?.kind === "trigger");
  const services = [
    ...new Set(
      workflow.nodes.flatMap((node) => {
        const service = getNodeType(node.type)?.service;
        return service ? [service] : [];
      }),
    ),
  ];

  const toggle = (enabled: boolean) => {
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
    <li className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-6">
      <ServiceIcons services={services} />

      <div className="min-w-0 flex-1 space-y-1">
        <Link
          href={href}
          className="block truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
        >
          {workflow.name}
        </Link>
        <p className="text-sm text-muted-foreground sm:truncate">
          {trigger ? text.nodeLabel(trigger) : t("list.noTrigger")}
          {" · "}
          {t("list.steps", { count: workflow.nodes.length })}
          {" · "}
          {t("list.updated", {
            date: format.dateTime(new Date(workflow.updatedAt), { dateStyle: "medium" }),
          })}
        </p>
      </div>

      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="flex items-center gap-2">
          <Switch
            checked={workflow.enabled}
            onCheckedChange={toggle}
            disabled={setEnabled.isPending}
            aria-label={t("list.toggle", { name: workflow.name })}
          />
          <span
            className={
              workflow.enabled ? "w-16 text-sm font-medium" : "w-16 text-sm text-muted-foreground"
            }
          >
            {workflow.enabled ? t("list.enabled") : t("list.disabled")}
          </span>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("list.actions", { name: workflow.name })}
            >
              <MoreHorizontalIcon aria-hidden="true" />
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
    </li>
  );
}

/** The services a workflow uses, in the order of its steps. */
function ServiceIcons({ services }: { services: ServiceId[] }) {
  const text = useTranslations("builder.services");
  if (services.length === 0)
    return <span aria-hidden="true" className="hidden shrink-0 sm:block sm:w-28" />;
  return (
    <ul
      className="flex shrink-0 -space-x-1.5 sm:w-28"
      aria-label={services.map((s) => text(s)).join(", ")}
    >
      {services.map((service) => {
        const Icon = SERVICE_ICONS[service];
        return (
          <li
            key={service}
            className="flex size-8 items-center justify-center rounded-md border-2 border-card bg-accent text-accent-foreground"
          >
            <Icon aria-hidden="true" className="size-4" />
          </li>
        );
      })}
    </ul>
  );
}

function DeleteDialog({ workflow, onClose }: { workflow: Workflow | null; onClose: () => void }) {
  const t = useTranslations("workflows.delete");
  const remove = useDeleteWorkflow();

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
          <DialogTitle>{t("title", { name: workflow?.name ?? "" })}</DialogTitle>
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
    <div aria-busy="true" className="divide-y rounded-lg border bg-card">
      <output className="sr-only">{label}</output>
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-6 p-4">
          <Skeleton className="size-8" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-72 max-w-full" />
          </div>
          <Skeleton className="h-5 w-24" />
        </div>
      ))}
    </div>
  );
}
