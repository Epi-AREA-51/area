import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type AriaLabelConfig,
  type Edge,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo } from "react";
import { useTranslations } from "use-intl";

import { getNodeType } from "../lib/catalog";
import { branchOffset, COLUMN_WIDTH, layoutWorkflow } from "../lib/layout";
import { openSlots } from "../lib/model";
import { useBuilderText } from "../lib/use-builder-text";
import type { WorkflowEditor } from "../lib/use-workflow-editor";
import { AddNode, type AddNodeType } from "./add-node";
import { StepNode, type StepNodeType } from "./step-node";

const NODE_TYPES: NodeTypes = { step: StepNode, add: AddNode };

/** Right-angled links with an arrow, and branch names as small labels. */
const EDGE_STYLE = {
  type: "smoothstep",
  markerEnd: {
    type: MarkerType.ArrowClosed,
    width: 16,
    height: 16,
    color: "var(--muted-foreground)",
  },
  style: { stroke: "var(--muted-foreground)", strokeWidth: 1.5 },
  labelStyle: { fill: "var(--foreground)", fontSize: 12, fontWeight: 500 },
  labelBgStyle: { fill: "var(--background)" },
  labelBgPadding: [6, 3] as [number, number],
  labelBgBorderRadius: 4,
} satisfies Partial<Edge>;
/** Vertical shift that centres the "+" button on a step card. */
const ADD_NODE_SHIFT = 18;

function useAriaLabelConfig(): Partial<AriaLabelConfig> {
  const t = useTranslations("builder");
  return useMemo(
    () => ({
      "node.a11yDescription.default": t("flow.nodeDescription"),
      "node.a11yDescription.keyboardDisabled": t("flow.nodeDescriptionKeyboardDisabled"),
      "node.a11yDescription.ariaLiveMessage": ({ direction, x, y }) =>
        t("flow.nodeMoved", { direction, x, y }),
      "edge.a11yDescription.default": t("flow.edgeDescription"),
      "controls.ariaLabel": t("flow.controls"),
      "controls.zoomIn.ariaLabel": t("flow.zoomIn"),
      "controls.zoomOut.ariaLabel": t("flow.zoomOut"),
      "controls.fitView.ariaLabel": t("flow.fitView"),
      "controls.interactive.ariaLabel": t("flow.interactive"),
      "minimap.ariaLabel": t("flow.minimap"),
      "handle.ariaLabel": t("flow.handle"),
    }),
    [t],
  );
}

function useFlowElements(editor: WorkflowEditor) {
  const t = useTranslations("builder");
  const text = useBuilderText();
  const { workflow, selected, select, openPicker } = editor;

  return useMemo(() => {
    const positions = layoutWorkflow(workflow);
    const nodes: (StepNodeType | AddNodeType)[] = [];
    const edges: Edge[] = [];

    if (workflow.nodes.length === 0) {
      nodes.push({
        id: "add:first",
        type: "add",
        position: { x: 0, y: 0 },
        data: {
          label: t("canvas.addTrigger"),
          text: t("canvas.addTrigger"),
          onAdd: () => openPicker(),
        },
      });
      return { nodes, edges };
    }

    for (const node of workflow.nodes) {
      const def = getNodeType(node.type);
      nodes.push({
        id: node.name,
        type: "step",
        position: positions.get(node.name) ?? { x: 0, y: 0 },
        data: {
          name: node.name,
          label: text.nodeLabel(node),
          kind: def ? text.kindLabel(def) : "",
          kindId: def?.kind,
          service: def ? text.serviceLabel(def) : "",
          serviceId: def?.service,
          issueCount: editor.issueCount(node.name),
          selected: selected === node.name,
          onSelect: select,
        },
      });
    }

    for (const link of workflow.links) {
      edges.push({
        id: `${link.from}->${link.to}`,
        source: link.from,
        target: link.to,
        label: link.branch ? t(`branches.${link.branch}`) : undefined,
        ariaLabel: t("canvas.link", { from: link.from, to: link.to }),
        ...EDGE_STYLE,
      });
    }

    for (const slot of openSlots(workflow)) {
      const parent = positions.get(slot.after) ?? { x: 0, y: 0 };
      const id = `add:${slot.after}:${slot.branch ?? ""}`;
      const branch = slot.branch ? t(`branches.${slot.branch}`) : undefined;
      nodes.push({
        id,
        type: "add",
        position: {
          x: parent.x + COLUMN_WIDTH,
          y: parent.y + branchOffset(slot.branch) + ADD_NODE_SHIFT,
        },
        data: {
          label: branch
            ? t("canvas.addInBranch", { branch, name: slot.after })
            : t("canvas.addStep", { name: slot.after }),
          text: branch,
          onAdd: () => openPicker(slot),
        },
      });
      edges.push({
        id: `${slot.after}->${id}`,
        source: slot.after,
        target: id,
        label: branch,
        ariaLabel: t("canvas.openLink", { from: slot.after }),
        ...EDGE_STYLE,
        markerEnd: undefined,
        style: { ...EDGE_STYLE.style, strokeDasharray: "4 4" },
      });
    }
    return { nodes, edges };
  }, [workflow, editor, selected, select, openPicker, t, text]);
}

/** Fits the view again when a node is added or removed, so new nodes are never off-screen. */
function FitOnChange({ count }: { count: number }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (count === 0) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void fitView({ padding: 0.2, maxZoom: 1, duration: reduceMotion ? 0 : 200 });
  }, [count, fitView]);
  return null;
}

/**
 * The workflow drawn left to right. Positions are computed from the structure, so nothing is
 * dragged: every node is a button reachable with Tab, and the list view shows the same workflow.
 */
export function WorkflowCanvas({ editor }: { editor: WorkflowEditor }) {
  const t = useTranslations("builder");
  const ariaLabelConfig = useAriaLabelConfig();
  const { nodes, edges } = useFlowElements(editor);

  return (
    <section
      aria-label={t("canvasLabel")}
      className="h-[65vh] min-h-96 overflow-hidden rounded-lg border bg-muted/40"
      data-testid="workflow-canvas"
    >
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          ariaLabelConfig={ariaLabelConfig}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          // Must stay true: React Flow turns off pointer events on nodes that are not selectable.
          elementsSelectable
          deleteKeyCode={null}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          minZoom={0.3}
        >
          <Background gap={20} size={1.5} color="var(--border)" />
          <Controls showInteractive={false} />
          <FitOnChange count={nodes.length} />
        </ReactFlow>
      </ReactFlowProvider>
    </section>
  );
}
