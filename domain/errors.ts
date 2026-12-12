// Errors returned when a workflow breaks a rule. Each one points to a node
// by its name, so the builder can show it on the right node (#21).

export type ValidationErrorCode =
  | "DUPLICATE_NODE_NAME"
  | "LINK_TO_UNKNOWN_NODE"
  | "DUPLICATE_LINK"
  | "INVALID_REFERENCE"     // not "{{ node.key }}", e.g. "{{ trigger.author.login }}"
  | "UNDECLARED_REFERENCE"
  | "UNDECLARED_KEY"
  | "UNKNOWN_NODE_TYPE";

export type ValidationError = {
  readonly code: ValidationErrorCode;
  readonly node: string;
};
