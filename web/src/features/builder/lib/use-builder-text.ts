import { useTranslations } from "use-intl";

import { getNodeType, PARAM_NAMES, type NodeTypeDef, type ParamName } from "./catalog";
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
  "INVALID_CONDITION_BRANCHES",
  "BRANCH_OUTSIDE_CONDITION",
  "BRANCHES_MERGE",
  "FORWARD_REFERENCE",
  "SELF_REFERENCE",
] as const;

function isServerCode(code: string): code is (typeof SERVER_CODES)[number] {
  return (SERVER_CODES as readonly string[]).includes(code);
}

function isParamName(value: string | undefined): value is ParamName {
  return (PARAM_NAMES as readonly (string | undefined)[]).includes(value);
}

/** Translated labels of the catalogue and of the validation issues. */
export function useBuilderText() {
  const t = useTranslations("builder");

  const typeLabel = (def: NodeTypeDef) => t(`nodeTypes.${def.type}.label`);
  const paramLabel = (param: string | undefined) =>
    isParamName(param) ? t(`params.${param}`) : (param ?? "");

  return {
    typeLabel,
    typeDescription: (def: NodeTypeDef) => t(`nodeTypes.${def.type}.description`),
    serviceLabel: (def: NodeTypeDef) => t(`services.${def.service}`),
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
