// Data of the Workflow aggregate (docs/data-model.md, "Entities").
// Node and Link carry no behaviour: the Workflow root (its own class)
// checks their invariants before saving.

// One step of a workflow: names its NodeType and carries its parameters.
export type Node = {
  readonly name: string;
  readonly type: string;
  readonly params: Readonly<Record<string, string>>;
};

// Connects two nodes of the same workflow, by their names.
export type Link = {
  readonly from: string;
  readonly to: string;
};


// Keys published by each NodeType, by NodeType key,
// e.g. "github.pr_opened" -> ["title", "url", "author", "base", "number"].
export type PublishedKeys = ReadonlyMap<string, readonly string[]>;
