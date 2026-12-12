// Errors returned when a workflow breaks a rule. Each one points to a node
// by its name, so the builder can show it on the right node (#21).

export type ValidationErrorCode =
  | "DUPLICATE_NODE_NAME"
  | "LINK_TO_UNKNOWN_NODE"
  | "DUPLICATE_LINK";

export type ValidationError = {
  readonly code: ValidationErrorCode;
  readonly node: string;
};
