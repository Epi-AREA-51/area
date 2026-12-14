import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { PlusIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type AddNodeData = {
  /** Accessible name, e.g. "Add a step after trigger". */
  label: string;
  /** Visible text next to the "+", e.g. the branch name or "Choose a trigger". */
  text?: string;
  onAdd: () => void;
};

export type AddNodeType = Node<AddNodeData, "add">;

/** The "+" at the end of a branch: opens the node picker. */
export function AddNode({ data }: NodeProps<AddNodeType>) {
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} className="opacity-0" />
      <button
        type="button"
        onClick={data.onAdd}
        aria-label={data.label}
        className={cn(
          "flex h-9 items-center gap-1.5 rounded-full border border-dashed border-muted-foreground/50 bg-background text-sm font-medium text-muted-foreground transition-colors hover:border-solid hover:border-primary hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          data.text ? "px-3.5" : "w-9 justify-center",
        )}
      >
        <PlusIcon aria-hidden="true" className="size-4" />
        {data.text && <span aria-hidden="true">{data.text}</span>}
      </button>
    </>
  );
}
