import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { CircleHelpIcon } from "lucide-react";
import { useTranslations } from "use-intl";

import { cn } from "@/lib/utils";

import type { NodeKind } from "../lib/catalog";
import { KIND_BORDER, KIND_DOT, ServiceIcon } from "../lib/service-icons";

export type StepNodeData = {
  name: string;
  label: string;
  kind: string;
  kindId?: NodeKind;
  service: string;
  serviceId?: string;
  issueCount: number;
  selected: boolean;
  onSelect: (name: string) => void;
};

export type StepNodeType = Node<StepNodeData, "step">;

const HANDLE = "!size-2 !border-2 !border-background !bg-muted-foreground";

/**
 * A workflow node on the canvas: a button that opens its settings. Its accessible name is its visible
 * text (kind, service, label, name), plus the number of problems for screen readers.
 */
export function StepNode({ data }: NodeProps<StepNodeType>) {
  const t = useTranslations("builder.list");

  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} className={HANDLE} />
      <button
        type="button"
        onClick={() => data.onSelect(data.name)}
        aria-pressed={data.selected}
        data-testid={`step-${data.name}`}
        className={cn(
          "flex w-60 items-start gap-3 rounded-lg border border-l-4 bg-card p-3 text-left text-card-foreground shadow-sm transition-[border-color,box-shadow,opacity,scale] duration-200 ease-out hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none starting:scale-95 starting:opacity-0 motion-reduce:starting:scale-100",
          data.kindId && KIND_BORDER[data.kindId],
          data.selected && "ring-2 ring-ring",
          data.issueCount > 0 && "border-y-destructive border-r-destructive",
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          {data.serviceId ? (
            <ServiceIcon service={data.serviceId} className="size-4" />
          ) : (
            <CircleHelpIcon aria-hidden="true" className="size-4" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {data.kindId && (
              <span
                aria-hidden="true"
                className={cn("size-1.5 rounded-full", KIND_DOT[data.kindId])}
              />
            )}
            {data.kind} · {data.service}
          </span>
          <span className="truncate font-medium">{data.label}</span>
          <span className="truncate font-mono text-xs text-muted-foreground">{data.name}</span>
        </span>
        {data.issueCount > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-xs font-medium text-white">
            <span aria-hidden="true">{data.issueCount}</span>
            <span className="sr-only">{t("issues", { count: data.issueCount })}</span>
          </span>
        )}
      </button>
      <Handle type="source" position={Position.Right} isConnectable={false} className={HANDLE} />
    </>
  );
}
