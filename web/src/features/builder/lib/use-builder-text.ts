import { useLocale, useMessages, useTranslations } from "use-intl";

import { getNodeType, type NodeTypeDef } from "./catalog";
import type { Issue, WorkflowNode } from "./model";
import type { ServerIssueView } from "./use-workflow-editor";

const SERVER_CODES = [
  "DUPLICATE_NODE_NAME",
  "LINK_TO_UNKNOWN_NODE",
  "DUPLICATE_LINK",
  "INVALID_REFERENCE",
  "UNDECLARED_REFERENCE",
  "UNDECLARED_KEY",
  "UNKNOWN_NODE_TYPE",
  "MISSING_TRIGGER",
  "MULTIPLE_TRIGGERS",
  "NOT_LINEAR",
  "MULTIPLE_CONDITIONS",
  "MISSING_PARAM",
  "UNKNOWN_PARAM",
  "INVALID_PARAM",
  "INVALID_CONDITION_BRANCHES",
  "BRANCH_OUTSIDE_CONDITION",
  "BRANCHES_MERGE",
  "FORWARD_REFERENCE",
  "SELF_REFERENCE",
] as const;

function isServerCode(code: string): code is (typeof SERVER_CODES)[number] {
  return (SERVER_CODES as readonly string[]).includes(code);
}

/** "send_message" → "Send message": the label of a step no translation names yet. */
function humanize(name: string): string {
  const words = name.replaceAll("_", " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The string at path in a messages table, if there is one. */
function lookup(table: unknown, ...path: string[]): string | undefined {
  let value = table;
  for (const key of path) {
    if (typeof value !== "object" || value === null) return undefined;
    value = new Map<string, unknown>(Object.entries(value)).get(key);
  }
  return typeof value === "string" ? value : undefined;
}

/**
 * Translated labels of the catalogue and of the validation issues. The steps come from the server
 * (about.json): a translation gives a known step, service or parameter a nicer label, and anything
 * the server adds later still shows, with a label made from its name and the server's description.
 */
export function useBuilderText() {
  const t = useTranslations("builder");
  const builder = useMessages().builder;
  const locale = useLocale();

  const typeLabel = (def: NodeTypeDef) => {
    const [service = def.service, name = def.type] = def.type.split(".");
    return lookup(builder.nodeTypes, service, name, "label") ?? humanize(name);
  };
  const paramLabel = (param: string | undefined) =>
    param === undefined ? "" : (lookup(builder.params, param) ?? humanize(param));
  const serviceName = (service: string) => lookup(builder.services, service) ?? humanize(service);

  return {
    typeLabel,
    typeDescription: (def: NodeTypeDef) =>
      locale === "fr" ? def.descriptions.fr : def.descriptions.en,
    serviceLabel: (def: NodeTypeDef) => serviceName(def.service),
    serviceName,
    optionLabel: (option: string) => lookup(builder.operators, option) ?? lookup(builder.days, option) ?? humanize(option),
    kindLabel: (def: NodeTypeDef) => t(`kinds.${def.kind}`),
    paramLabel,
    /** Label of a node of the workflow, or its raw type when the catalogue does not know it. */
    nodeLabel: (node: WorkflowNode) => {
      const def = getNodeType(node.type);
      return def ? typeLabel(def) : node.type;
    },
    issueText: (issue: Issue) => {
      const values = {
        node: issue.node ?? "",
        param: paramLabel(issue.param),
        detail: issue.detail ?? "",
      };
      return t(`issues.${issue.code}`, values);
    },
    /** Translated when the code is known, else the server's own message (in English). */
    serverIssueText: (issue: ServerIssueView) =>
      isServerCode(issue.code)
        ? t(`serverIssues.${issue.code}`, {
            node: issue.node ?? "",
            param: paramLabel(issue.param),
          })
        : issue.message,
  };
}
