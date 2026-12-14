import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { useTranslations } from "use-intl";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type StepNodeData = {
  name: string;
  label: string;
  kind: string;
  service: string;
  issueCount: number;
  selected: boolean;
  onSelect: (name: string) => void;
};

export type StepNodeType = Node<StepNodeData, "step">;

/**
 * A workflow node on the canvas: a button that opens its settings. Its accessible name is its visible
 * text (kind, service, label, name), plus the number of problems for screen readers.
 */
export function StepNode({ data }: NodeProps<StepNodeType>) {
  const t = useTranslations("builder.list");

  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} className="opacity-0" />
      <button
        type="button"
        onClick={() => data.onSelect(data.name)}
        aria-pressed={data.selected}
        data-testid={`step-${data.name}`}
        className={cn(
          "flex w-56 flex-col gap-1 rounded-lg border bg-card p-3 text-left text-card-foreground shadow-sm transition-colors hover:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          data.selected && "border-primary ring-2 ring-primary",
          data.issueCount > 0 && !data.selected && "border-destructive",
        )}
      >
        <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {data.kind} · {data.service}
          </span>
          {data.issueCount > 0 && (
            <Badge variant="destructive">
              <span aria-hidden="true">{data.issueCount}</span>
              <span className="sr-only">{t("issues", { count: data.issueCount })}</span>
            </Badge>
          )}
        </span>
        <span className="font-medium">{data.label}</span>
        <span className="font-mono text-xs text-muted-foreground">{data.name}</span>
      </button>
      <Handle type="source" position={Position.Right} isConnectable={false} className="opacity-0" />
    </>
  );
}
