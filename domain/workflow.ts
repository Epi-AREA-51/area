// Workflow: aggregate root holding its Nodes and Links (docs/data-model.md).
// Nodes and Links cannot see each other, so the root checks their invariants.
import type { Link, Node, PublishedKeys } from "./types.ts";
import type { ValidationError } from "./errors.ts";
import { findReferences } from "./references.ts";

export type WorkflowProps = {
  readonly name: string;
  readonly nodes: readonly Node[];
  readonly links: readonly Link[];
};

// The root holds the same data as its props, plus the behaviour that guards them.
export class Workflow implements WorkflowProps {
  readonly name: string;
  readonly nodes: readonly Node[];
  readonly links: readonly Link[];

  constructor(props: WorkflowProps) {
    this.name = props.name;
    this.nodes = [...props.nodes];
    this.links = [...props.links];
  }

  // Returns every broken rule; an empty list means the workflow is valid.
  validate(): ValidationError[] {
    return [
      ...this.duplicateNodeNames(),
      ...this.linksToUnknownNodes(),
      ...this.duplicateLinks(),
    ];
  }

  //  every {{ node.key }} in the parameters must name
  // an existing node whose type publishes that key. The keys come in as data
  // (SaveWorkflow reads them from the NodeTypeCatalog port), so the root stays pure.
  checkReferences(publishedKeys: PublishedKeys): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const node of this.nodes) {
      if (!publishedKeys.has(node.type)) {
        errors.push({ code: "UNKNOWN_NODE_TYPE", node: node.name });
      }
      for (const value of Object.values(node.params)) {
        const { references, invalid } = findReferences(value);
        for (const _raw of invalid) {
          errors.push({ code: "INVALID_REFERENCE", node: node.name });
        }
        for (const reference of references) {
          const target = this.nodes.find((other) => other.name === reference.node);
          if (target === undefined) {
            errors.push({ code: "UNDECLARED_REFERENCE", node: node.name });
            continue;
          }
          const keys = publishedKeys.get(target.type);
          // Unknown type: already reported on the target node itself.
          if (keys !== undefined && !keys.includes(reference.key)) {
            errors.push({ code: "UNDECLARED_KEY", node: node.name });
          }
        }
      }
    }
    return errors;
  }

  // Two nodes of the same workflow never share a name. One error per name.
  private duplicateNodeNames(): ValidationError[] {
    const seen = new Set<string>();
    const reported = new Set<string>();
    const errors: ValidationError[] = [];
    for (const { name } of this.nodes) {
      if (seen.has(name) && !reported.has(name)) {
        errors.push({ code: "DUPLICATE_NODE_NAME", node: name });
        reported.add(name);
      }
      seen.add(name);
    }
    return errors;
  }

  // A link never points to a node that does not exist (checked on both ends).
  private linksToUnknownNodes(): ValidationError[] {
    const names = new Set(this.nodes.map((node) => node.name));
    const errors: ValidationError[] = [];
    for (const { from, to } of this.links) {
      for (const end of [from, to]) {
        if (!names.has(end)) {
          errors.push({ code: "LINK_TO_UNKNOWN_NODE", node: end });
        }
      }
    }
    return errors;
  }

  // At most one link between two given nodes. One error per pair, on its source.
  private duplicateLinks(): ValidationError[] {
    const seen = new Set<string>();
    const reported = new Set<string>();
    const errors: ValidationError[] = [];
    for (const { from, to } of this.links) {
      const key = JSON.stringify([from, to]);
      if (seen.has(key) && !reported.has(key)) {
        errors.push({ code: "DUPLICATE_LINK", node: from });
        reported.add(key);
      }
      seen.add(key);
    }
    return errors;
  }
}
