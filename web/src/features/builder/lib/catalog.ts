/**
 * Catalogue of node types, kept here until the server publishes its own (#18, #41).
 *
 * Replace this file with the API call: the builder only needs, for each node type, its service, its
 * kind, its parameters and the keys it publishes. The labels come from the `builder.nodeTypes`
 * translations, keyed by type, so a type missing from fr.json or en.json fails the type check.
 */

export type NodeKind = "trigger" | "reaction" | "condition";

export type ParamDef = {
  readonly name: ParamName;
  readonly required: boolean;
  /** A fixed list of values, shown as a select instead of a text field. */
  readonly options?: readonly ConditionOperator[];
};

export type NodeTypeDef = {
  readonly type: NodeTypeId;
  readonly service: ServiceId;
  readonly kind: NodeKind;
  readonly params: readonly ParamDef[];
  /** Keys this node publishes, usable by the next nodes as {{name.key}}. */
  readonly publishes: readonly string[];
};

export const CONDITION_OPERATORS = ["equals", "not_equals", "contains"] as const;
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export const SERVICES = ["github", "gmail", "discord", "logic"] as const;
export type ServiceId = (typeof SERVICES)[number];

export const PARAM_NAMES = [
  "repository",
  "value",
  "operator",
  "compare",
  "channel",
  "content",
  "to",
  "subject",
  "body",
] as const;
export type ParamName = (typeof PARAM_NAMES)[number];

// Steps of the server's former demo catalogue. The server now loads its types from plugins/
// (only logic.condition so far) and does not publish them: this list follows them by hand until it
// does (#41). The server requires every parameter a type declares.
export const NODE_TYPES = [
  {
    type: "github.pr_opened",
    service: "github",
    kind: "trigger",
    params: [{ name: "repository", required: true }],
    publishes: ["title", "url", "author", "base", "number"],
  },
  {
    type: "logic.condition",
    service: "logic",
    kind: "condition",
    params: [
      { name: "value", required: true },
      { name: "operator", required: true, options: CONDITION_OPERATORS },
      { name: "compare", required: true },
    ],
    publishes: [],
  },
  {
    type: "discord.send_message",
    service: "discord",
    kind: "reaction",
    params: [
      { name: "channel", required: true },
      { name: "content", required: true },
    ],
    publishes: ["message_url"],
  },
  {
    type: "gmail.send_mail",
    service: "gmail",
    kind: "reaction",
    params: [
      { name: "to", required: true },
      { name: "subject", required: true },
      { name: "body", required: true },
    ],
    publishes: ["message_id"],
  },
] as const satisfies readonly {
  type: string;
  service: ServiceId;
  kind: NodeKind;
  params: readonly ParamDef[];
  publishes: readonly string[];
}[];

export type NodeTypeId = (typeof NODE_TYPES)[number]["type"];

const BY_TYPE = new Map<string, NodeTypeDef>(NODE_TYPES.map((def) => [def.type, def]));

export function getNodeType(type: string): NodeTypeDef | undefined {
  return BY_TYPE.get(type);
}

export function nodeTypesOfKinds(kinds: readonly NodeKind[]): NodeTypeDef[] {
  return NODE_TYPES.filter((def) => kinds.includes(def.kind));
}
