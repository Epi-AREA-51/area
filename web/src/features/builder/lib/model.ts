/**
 * The workflow edited by the builder, in the shape the server saves (server/src/engine/domain):
 * nodes identified by a unique name, and links between them. Every function here is pure and
 * returns a new workflow, so the editor state stays immutable.
 *
 * The structure rules (docs/data-model.md, #20) are enforced by what the editor offers: a linear
 * chain, at most one condition, two branches that never merge. The server stays the judge: it
 * validates the workflow again on save (#21) and its issues are shown on the nodes.
 */
import type { components } from "@/lib/api/schema";

import { getNodeType, type NodeKind, type NodeTypeDef } from "./catalog";

// Types of the API contract (server/openapi.json). The builder edits exactly what POST /workflows
// receives, minus `enabled`.
export type WorkflowNode = components["schemas"]["WorkflowNode"];
export type WorkflowLink = components["schemas"]["WorkflowLink"];
/** Which branch of a condition a link starts: only on the two links leaving a condition. */
export type Branch = NonNullable<WorkflowLink["branch"]>;
export type Workflow = Pick<components["schemas"]["NewWorkflow"], "name" | "nodes" | "links">;

/** Where a new node goes: after `after`, in `branch` when `after` is a condition. */
export type Slot = {
  readonly after: string;
  readonly branch?: Branch;
};

export const BRANCHES: readonly Branch[] = ["true", "false"];

/** Names are used in references ({{name.key}}): letters, digits, "_" and "-" only. */
export const NODE_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

export function emptyWorkflow(name: string): Workflow {
  return { name, nodes: [], links: [] };
}

export function findNode(workflow: Workflow, name: string): WorkflowNode | undefined {
  return workflow.nodes.find((node) => node.name === name);
}

export function kindOf(node: WorkflowNode): NodeKind | undefined {
  return getNodeType(node.type)?.kind;
}

export function outgoing(workflow: Workflow, name: string): WorkflowLink[] {
  return workflow.links.filter((link) => link.from === name);
}

export function incoming(workflow: Workflow, name: string): WorkflowLink | undefined {
  return workflow.links.find((link) => link.to === name);
}

/** The first node: the one no link points to. */
export function rootNode(workflow: Workflow): WorkflowNode | undefined {
  return workflow.nodes.find((node) => !incoming(workflow, node.name));
}

export function hasCondition(workflow: Workflow): boolean {
  return workflow.nodes.some((node) => kindOf(node) === "condition");
}

/** Nodes that run before `name`, nearest first. */
export function ancestors(workflow: Workflow, name: string): WorkflowNode[] {
  const result: WorkflowNode[] = [];
  const seen = new Set([name]);
  let link = incoming(workflow, name);
  while (link && !seen.has(link.from)) {
    seen.add(link.from);
    const parent = findNode(workflow, link.from);
    if (!parent) break;
    result.push(parent);
    link = incoming(workflow, link.from);
  }
  return result;
}

/** Nodes that run after `name`, in every branch. */
export function descendants(workflow: Workflow, name: string): WorkflowNode[] {
  const result: WorkflowNode[] = [];
  const seen = new Set([name]);
  const queue = [name];
  while (queue.length > 0) {
    const current = queue.shift() ?? "";
    for (const link of outgoing(workflow, current)) {
      if (seen.has(link.to)) continue;
      seen.add(link.to);
      const child = findNode(workflow, link.to);
      if (child) {
        result.push(child);
        queue.push(child.name);
      }
    }
  }
  return result;
}

/** The free places at the end of each branch, where the canvas shows a "+" button. */
export function openSlots(workflow: Workflow): Slot[] {
  const slots: Slot[] = [];
  for (const node of workflow.nodes) {
    const links = outgoing(workflow, node.name);
    if (kindOf(node) === "condition") {
      for (const branch of BRANCHES) {
        if (!links.some((link) => link.branch === branch)) slots.push({ after: node.name, branch });
      }
    } else if (links.length === 0) {
      slots.push({ after: node.name });
    }
  }
  return slots;
}

/** Kinds of node that can be added at a slot (or as the first node when there is none). */
export function allowedKinds(workflow: Workflow, slot?: Slot): NodeKind[] {
  if (!slot) return workflow.nodes.length === 0 ? ["trigger"] : [];
  return hasCondition(workflow) ? ["reaction"] : ["reaction", "condition"];
}

/** A unique node name based on the type: "send_message", then "send_message_2"… */
export function uniqueName(workflow: Workflow, def: NodeTypeDef): string {
  const base = def.kind === "trigger" ? "trigger" : (def.type.split(".").at(-1) ?? "step");
  const taken = new Set(workflow.nodes.map((node) => node.name));
  if (!taken.has(base)) return base;
  let index = 2;
  while (taken.has(`${base}_${index}`)) index += 1;
  return `${base}_${index}`;
}

function emptyParams(def: NodeTypeDef): Record<string, string> {
  return Object.fromEntries(def.params.map((param) => [param.name, ""]));
}

/** Sets the first node of an empty workflow. */
export function addTrigger(workflow: Workflow, def: NodeTypeDef): Workflow {
  if (workflow.nodes.length > 0 || def.kind !== "trigger") return workflow;
  return {
    ...workflow,
    nodes: [{ name: uniqueName(workflow, def), type: def.type, params: emptyParams(def) }],
  };
}

/**
 * Adds a node at a slot. If the slot already leads somewhere, the new node is inserted in between:
 * A -> B becomes A -> new -> B (B goes to the "true" branch when the new node is a condition).
 */
export function addNode(
  workflow: Workflow,
  slot: Slot,
  def: NodeTypeDef,
): { workflow: Workflow; name: string } {
  const parent = findNode(workflow, slot.after);
  const allowed = allowedKinds(workflow, slot);
  if (!parent || !allowed.includes(def.kind)) return { workflow, name: "" };

  const name = uniqueName(workflow, def);
  const node: WorkflowNode = { name, type: def.type, params: emptyParams(def) };
  const parentIsCondition = kindOf(parent) === "condition";
  const existing = outgoing(workflow, parent.name).find((link) =>
    parentIsCondition ? link.branch === slot.branch : true,
  );

  const toNew: WorkflowLink = parentIsCondition
    ? { from: parent.name, to: name, branch: slot.branch ?? "true" }
    : { from: parent.name, to: name };

  let links: WorkflowLink[];
  if (existing) {
    const fromNew: WorkflowLink =
      def.kind === "condition"
        ? { from: name, to: existing.to, branch: "true" }
        : { from: name, to: existing.to };
    links = workflow.links.flatMap((link) => (link === existing ? [toNew, fromNew] : [link]));
  } else {
    links = [...workflow.links, toNew];
  }

  return { workflow: { ...workflow, nodes: [...workflow.nodes, node], links }, name };
}

export type RemoveResult =
  | { ok: true; workflow: Workflow }
  | { ok: false; reason: "isTrigger" | "conditionHasTwoBranches" | "unknown" };

/**
 * Removes a node and joins its parent to its child. A condition can only be removed once one of its
 * branches is empty: the remaining branch takes its place. Its references are left as they are, so
 * the validation points to the parameters that used them.
 */
export function removeNode(workflow: Workflow, name: string): RemoveResult {
  const node = findNode(workflow, name);
  if (!node) return { ok: false, reason: "unknown" };
  const parentLink = incoming(workflow, name);
  if (!parentLink) {
    if (workflow.nodes.length > 1) return { ok: false, reason: "isTrigger" };
    return { ok: true, workflow: { ...workflow, nodes: [], links: [] } };
  }

  const children = outgoing(workflow, name);
  if (children.length > 1) return { ok: false, reason: "conditionHasTwoBranches" };

  const child = children[0];
  const links = workflow.links.flatMap((link) => {
    if (link === child) return [];
    if (link !== parentLink) return [link];
    return child ? [{ ...parentLink, to: child.to }] : [];
  });
  return {
    ok: true,
    workflow: { ...workflow, nodes: workflow.nodes.filter((other) => other.name !== name), links },
  };
}

export function updateParam(
  workflow: Workflow,
  name: string,
  param: string,
  value: string,
): Workflow {
  return {
    ...workflow,
    nodes: workflow.nodes.map((node) =>
      node.name === name ? { ...node, params: { ...node.params, [param]: value } } : node,
    ),
  };
}

export type RenameError = "invalid" | "taken";

export function checkNodeName(
  workflow: Workflow,
  current: string,
  next: string,
): RenameError | null {
  if (!NODE_NAME_PATTERN.test(next)) return "invalid";
  if (next !== current && findNode(workflow, next)) return "taken";
  return null;
}

/** Renames a node, its links, and every {{old.key}} reference to it. */
export function renameNode(workflow: Workflow, current: string, next: string): Workflow {
  if (current === next || checkNodeName(workflow, current, next)) return workflow;
  const reference = new RegExp(`\\{\\{(\\s*)${escapeRegExp(current)}\\.`, "g");
  const rename = (value: string) => (value === current ? next : value);
  return {
    ...workflow,
    nodes: workflow.nodes.map((node) => ({
      ...node,
      name: rename(node.name),
      params: Object.fromEntries(
        Object.entries(node.params).map(([key, value]) => [
          key,
          value.replace(reference, `{{$1${next}.`),
        ]),
      ),
    })),
    links: workflow.links.map((link) => ({
      ...link,
      from: rename(link.from),
      to: rename(link.to),
    })),
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type AvailableValue = { readonly node: string; readonly key: string };

/** Values a node can use: the keys published by the nodes before it. */
export function availableValues(workflow: Workflow, name: string): AvailableValue[] {
  return ancestors(workflow, name)
    .toReversed()
    .flatMap((node) =>
      (getNodeType(node.type)?.publishes ?? []).map((key) => ({ node: node.name, key })),
    );
}

export function referenceText({ node, key }: AvailableValue): string {
  return `{{${node}.${key}}}`;
}

// Same syntax as server/src/engine/domain/references.ts: flat keys, spaces allowed in the braces.
const BRACES = /\{\{(.*?)\}\}/g;
const NODE_DOT_KEY = /^([^.\s{}]+)\.([^.\s{}]+)$/;

export type IssueCode =
  | "noName"
  | "noTrigger"
  | "noReaction"
  | "unknownType"
  | "requiredParam"
  | "invalidReference"
  | "unknownReference"
  | "emptyBranch";

export type Issue = {
  readonly code: IssueCode;
  readonly node?: string;
  readonly param?: string;
  /** The reference concerned, e.g. {{trigger.url}}. */
  readonly detail?: string;
};

/**
 * Checks what the user can fix before saving. It helps the user while editing; the server checks
 * the workflow again and its answer wins.
 */
export function validate(workflow: Workflow): Issue[] {
  const issues: Issue[] = [];
  if (workflow.name.trim() === "") issues.push({ code: "noName" });
  const root = rootNode(workflow);
  if (!root) return [...issues, { code: "noTrigger" }];

  if (!workflow.nodes.some((node) => kindOf(node) === "reaction"))
    issues.push({ code: "noReaction" });

  for (const node of workflow.nodes) {
    const def = getNodeType(node.type);
    if (!def) {
      issues.push({ code: "unknownType", node: node.name });
      continue;
    }
    if (def.kind === "condition") {
      // The server accepts a condition with one or two branches, not with none.
      if (outgoing(workflow, node.name).length === 0)
        issues.push({ code: "emptyBranch", node: node.name });
    }

    const visible = new Set(availableValues(workflow, node.name).map(referenceText));
    for (const param of def.params) {
      const value = node.params[param.name] ?? "";
      if (param.required && value.trim() === "") {
        issues.push({ code: "requiredParam", node: node.name, param: param.name });
      }
      for (const [raw, inside = ""] of value.matchAll(BRACES)) {
        const parts = NODE_DOT_KEY.exec(inside.trim());
        if (!parts) {
          issues.push({
            code: "invalidReference",
            node: node.name,
            param: param.name,
            detail: raw,
          });
        } else if (!visible.has(`{{${parts[1]}.${parts[2]}}}`)) {
          issues.push({
            code: "unknownReference",
            node: node.name,
            param: param.name,
            detail: raw,
          });
        }
      }
    }
  }
  return issues;
}

/** Example shown by /workflows/example/builder. */
export const EXAMPLE_WORKFLOW: Workflow = {
  name: "Pull requests",
  nodes: [
    {
      name: "trigger",
      type: "github.pr_opened",
      params: { repository: "EpitechPGE3-2026/area" },
    },
    {
      name: "is_bot",
      type: "logic.condition",
      params: { value: "{{trigger.author}}", operator: "equals", compare: "dependabot" },
    },
    {
      name: "send_mail",
      type: "gmail.send_mail",
      params: {
        to: "team@example.com",
        subject: "Bot PR: {{trigger.title}}",
        body: "{{trigger.url}}",
      },
    },
    {
      name: "send_message",
      type: "discord.send_message",
      params: {
        channel: "pull-requests",
        content: "New PR by {{trigger.author}}: {{trigger.url}}",
      },
    },
  ],
  links: [
    { from: "trigger", to: "is_bot" },
    { from: "is_bot", to: "send_mail", branch: "true" },
    { from: "is_bot", to: "send_message", branch: "false" },
  ],
};
