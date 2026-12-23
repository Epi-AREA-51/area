// Data of the Workflow aggregate (docs/data-model.md, "Entities").
// Node and Link carry no behaviour: the Workflow root (its own class)
// checks their invariants before saving.

export type Node = {
  readonly name: string;
  readonly type: string;
  readonly params: Readonly<Record<string, string>>;
};

export type Branch = "true" | "false";

export type Link = {
  readonly from: string;
  readonly to: string;
  readonly branch?: Branch;
};

export type NodeKind = "trigger" | "condition" | "action";

/** What the rules need to know about a node type. */
export type NodeType = {
  readonly kind: NodeKind;
  readonly params: readonly string[];
  readonly publishes: readonly string[];
};
/** By key, such as "github.pr_opened". A type the server does not know is missing. */
export type NodeTypes = ReadonlyMap<string, NodeType>;

export type PublishedValue = string | number | boolean;
export type PublishedValues = ReadonlyMap<string, Readonly<Record<string, PublishedValue>>>;

export type NodeParams = Readonly<Record<string, string>>;
export type NodeOutput = Readonly<Record<string, PublishedValue>>;
export type EventData = Readonly<Record<string, PublishedValue>>;
