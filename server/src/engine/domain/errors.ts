// Errors returned when a workflow breaks a rule. Each one points to a node
// by its name, so the builder can show it on the right node.

export type ValidationErrorCode =
  | "DUPLICATE_NODE_NAME"
  | "LINK_TO_UNKNOWN_NODE"
  | "DUPLICATE_LINK"
  | "INVALID_REFERENCE"
  | "UNDECLARED_REFERENCE"
  | "UNDECLARED_KEY"
  | "UNKNOWN_NODE_TYPE"
  | "MISSING_PARAM"
  | "UNKNOWN_PARAM"
  | "INVALID_PARAM"
  | "MISSING_TRIGGER"
  | "MULTIPLE_TRIGGERS"
  | "NOT_LINEAR"
  | "MULTIPLE_CONDITIONS"
  | "INVALID_CONDITION_BRANCHES"
  | "BRANCH_OUTSIDE_CONDITION"
  | "BRANCHES_MERGE"
  | "FORWARD_REFERENCE"
  | "SELF_REFERENCE"
  | "SERVICE_NOT_CONNECTED";

export type ValidationError = {
  readonly code: ValidationErrorCode;
  readonly node: string;
  readonly param?: string;
  readonly service?: string;
};
