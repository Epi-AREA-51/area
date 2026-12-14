import { Background, Controls, ReactFlow, type AriaLabelConfig } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useTranslations } from "use-intl";
import { useMemo } from "react";

/**
 * Empty React Flow canvas: the workflow builder will be built on top of it.
 * The dark theme follows the `.dark` class that next-themes sets on <html>.
 */
export function WorkflowCanvas() {
  const t = useTranslations("builder");

  const ariaLabelConfig = useMemo<Partial<AriaLabelConfig>>(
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

  return (
    <section
      aria-label={t("canvasLabel")}
      className="h-[60vh] min-h-80 overflow-hidden rounded-lg border"
      data-testid="workflow-canvas"
    >
      <ReactFlow nodes={[]} edges={[]} fitView ariaLabelConfig={ariaLabelConfig}>
        <Background />
        <Controls />
      </ReactFlow>
    </section>
  );
}
