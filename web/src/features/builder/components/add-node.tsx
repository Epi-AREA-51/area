import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export type AddNodeData = {
  /** Accessible name, e.g. "Add a step after trigger". */
  label: string;
  /** Visible text next to the "+", e.g. the branch name. */
  text?: string;
  onAdd: () => void;
};

export type AddNodeType = Node<AddNodeData, "add">;

/** The "+" at the end of a branch: opens the node picker. */
export function AddNode({ data }: NodeProps<AddNodeType>) {
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} className="opacity-0" />
      <Button
        type="button"
        variant="outline"
        size={data.text ? "sm" : "icon"}
        onClick={data.onAdd}
        aria-label={data.label}
        className="border-dashed bg-background"
      >
        <PlusIcon aria-hidden="true" />
        {data.text && <span aria-hidden="true">{data.text}</span>}
      </Button>
    </>
  );
}
