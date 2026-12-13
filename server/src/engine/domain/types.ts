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

export type PublishedKeys = ReadonlyMap<string, readonly string[]>;

export type PublishedValue = string | number | boolean;
export type PublishedValues = ReadonlyMap<string, Readonly<Record<string, PublishedValue>>>;
