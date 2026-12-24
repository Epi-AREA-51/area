import type { Issue } from "../../../shared/contract/index.ts";
import type { ValidationError, ValidationErrorCode } from "../../domain/errors.ts";
import type { Link, Node } from "../../domain/types.ts";

type Definition = {
  readonly nodes: readonly Node[];
  readonly links: readonly Link[];
};

const MESSAGES: Record<ValidationErrorCode, (node: string, param: string, service: string) => string> = {
  DUPLICATE_NODE_NAME: (node) => `Another node is already named "${node}"`,
  LINK_TO_UNKNOWN_NODE: (node) => `A link refers to "${node}", which is not a node of this workflow`,
  DUPLICATE_LINK: (node) => `"${node}" is linked twice to the same node`,
  INVALID_REFERENCE: (node) => `"${node}" contains a reference that is not written {{ node.key }}`,
  UNDECLARED_REFERENCE: (node) => `"${node}" refers to a node that does not exist`,
  UNDECLARED_KEY: (node) => `"${node}" refers to a key its node does not publish`,
  UNKNOWN_NODE_TYPE: (node) => `"${node}" has a type that is not in the catalog`,
  MISSING_PARAM: (node, param) => `"${node}" needs a value for the parameter "${param}", which its type declares`,
  UNKNOWN_PARAM: (node, param) => `"${node}" has the parameter "${param}", which its type does not declare`,
  INVALID_PARAM: (node, param) => `"${node}" has a value its type does not accept in the parameter "${param}"`,
  MISSING_TRIGGER: () => "The workflow has no trigger: exactly one node must be of a trigger type",
  MULTIPLE_TRIGGERS: (node) => `"${node}" is a second trigger: a workflow has exactly one`,
  NOT_LINEAR: (node) => `"${node}" breaks the chain: each node has one predecessor and one successor`,
  MULTIPLE_CONDITIONS: (node) => `"${node}" is a second condition: a workflow has at most one`,
  INVALID_CONDITION_BRANCHES: (node) =>
    `The condition "${node}" needs one or two links, each with a different branch, "true" or "false"`,
  BRANCH_OUTSIDE_CONDITION: (node) => `"${node}" is not a condition, so its links cannot carry a branch`,
  BRANCHES_MERGE: (node) => `The two branches of the condition meet again at "${node}"`,
  FORWARD_REFERENCE: (node) => `"${node}" refers to a node that does not run before it`,
  SELF_REFERENCE: (node) => `"${node}" refers to itself`,
  SERVICE_NOT_CONNECTED: (node, _param, service) =>
    `Connect ${service} on the Services page before turning the workflow on: "${node}" uses it`,
};

export function toIssues(errors: readonly ValidationError[], definition: Definition): Issue[] {
  return errors.map((error) => ({
    path: pathOf(error, definition),
    code: error.code,
    message: MESSAGES[error.code](error.node, error.param ?? "", error.service ?? ""),
  }));
}

function pathOf(error: ValidationError, { nodes, links }: Definition): string {
  if (error.code === "LINK_TO_UNKNOWN_NODE") {
    const index = links.findIndex((link) => link.from === error.node || link.to === error.node);
    const end = links[index]?.from === error.node ? "from" : "to";
    return index === -1 ? "links" : `links[${index}].${end}`;
  }
  if (error.code === "DUPLICATE_LINK") {
    const index = links.findIndex(
      (link, i) =>
        link.from === error.node &&
        links.slice(0, i).some((earlier) => earlier.from === link.from && earlier.to === link.to),
    );
    return index === -1 ? "links" : `links[${index}]`;
  }
  if (error.code === "DUPLICATE_NODE_NAME") {
    const index = nodes.findIndex((node, i) => node.name === error.node && i > nodes.findIndex((first) => first.name === error.node));
    return index === -1 ? "nodes" : `nodes[${index}].name`;
  }
  const index = nodes.findIndex((node) => node.name === error.node);
  if (index === -1) {
    return "nodes";
  }
  return error.param === undefined ? `nodes[${index}]` : `nodes[${index}].params.${error.param}`;
}
