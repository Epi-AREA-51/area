import { z } from "zod";
import { Page } from "../../../shared/contract/index.ts";
import type { NodeParams } from "../../domain/types.ts";
import type { Workflow } from "../../domain/workflow.ts";

export const WorkflowNode = z
  .strictObject({
    name: z.string().min(1).max(100).meta({ example: "notify_discord" }),
    type: z.string().min(1).max(100).meta({ example: "discord.send_message" }),
    params: z.record(z.string(), z.string()).meta({ example: { content: "New PR: {{ trigger.url }}" } }),
  })
  .meta({ id: "WorkflowNode" });

export const WorkflowLink = z
  .strictObject({
    from: z.string().min(1).max(100),
    to: z.string().min(1).max(100),
    branch: z.enum(["true", "false"]).optional().meta({
      description: "Only on the links leaving a condition: one or two links, each with a different branch",
    }),
  })
  .meta({ id: "WorkflowLink" });

export const NewWorkflow = z
  .strictObject({
    name: z.string().min(1).max(200).meta({ example: "PR opened to Discord" }),
    enabled: z.boolean().default(false),
    nodes: z.array(WorkflowNode).max(100),
    links: z.array(WorkflowLink).max(200),
  })
  .meta({ id: "NewWorkflow" });
export type NewWorkflow = z.output<typeof NewWorkflow>;

export const WorkflowDefinition = NewWorkflow.omit({ enabled: true }).meta({ id: "WorkflowDefinition" });
export type WorkflowDefinition = z.output<typeof WorkflowDefinition>;

export const WorkflowEnabled = z
  .strictObject({ enabled: z.boolean() })
  .meta({ id: "WorkflowEnabled" });
export type WorkflowEnabled = z.output<typeof WorkflowEnabled>;

export const WorkflowView = z
  .object({
    id: z.uuid(),
    name: z.string(),
    enabled: z.boolean(),
    nodes: z.array(WorkflowNode),
    links: z.array(WorkflowLink),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "Workflow" });
export type WorkflowView = z.output<typeof WorkflowView>;

export const WorkflowPage = Page(WorkflowView, "WorkflowPage");
export type WorkflowPage = z.output<typeof WorkflowPage>;

export function toView(
  workflow: Workflow,
  maskSecrets: (type: string, params: NodeParams) => NodeParams,
): WorkflowView {
  return {
    id: workflow.id,
    name: workflow.name,
    enabled: workflow.enabled,
    nodes: workflow.nodes.map((node) => ({ ...node, params: { ...maskSecrets(node.type, node.params) } })),
    links: workflow.links.map((link) => ({ ...link })),
    createdAt: workflow.createdAt.toISOString(),
    updatedAt: workflow.updatedAt.toISOString(),
  };
}
