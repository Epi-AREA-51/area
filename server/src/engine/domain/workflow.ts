// Workflow: aggregate root holding its Nodes and Links (docs/data-model.md).
// Nodes and Links cannot see each other, so the root checks their invariants.
import { randomUUID } from "node:crypto";
import type { DeclaredParams, Link, Node, NodeKinds, PublishedKeys } from "./types.ts";
import type { ValidationError } from "./errors.ts";
import { findReferences } from "./references.ts";
import { checkStructure } from "./structure.ts";

export type WorkflowProps = {
  readonly id?: string;
  readonly ownerId?: string;
  readonly name: string;
  readonly enabled?: boolean;
  /** When the workflow was last turned on: its trigger looks for events from then on. */
  readonly enabledAt?: Date;
  readonly nodes: readonly Node[];
  readonly links: readonly Link[];
  readonly createdAt?: Date;
  readonly updatedAt?: Date;
};

export class Workflow implements WorkflowProps {
  readonly id: string;
  readonly ownerId: string | undefined;
  readonly name: string;
  readonly enabled: boolean;
  readonly enabledAt: Date | undefined;
  readonly nodes: readonly Node[];
  readonly links: readonly Link[];
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: WorkflowProps) {
    const now = new Date();
    this.id = props.id ?? randomUUID();
    this.ownerId = props.ownerId;
    this.name = props.name;
    this.enabled = props.enabled ?? false;
    this.nodes = [...props.nodes];
    this.links = [...props.links];
    this.createdAt = props.createdAt ?? now;
    this.updatedAt = props.updatedAt ?? this.createdAt;
    this.enabledAt = this.enabled ? (props.enabledAt ?? this.createdAt) : undefined;
  }

  withEnabled(enabled: boolean, at: Date = new Date()): Workflow {
    return new Workflow({
      id: this.id,
      ownerId: this.ownerId,
      name: this.name,
      enabled,
      ...(enabled ? { enabledAt: this.enabledAt ?? at } : {}),
      nodes: this.nodes,
      links: this.links,
      createdAt: this.createdAt,
      updatedAt: at,
    });
  }

  validate(kinds?: NodeKinds): ValidationError[] {
    const errors = [
      ...this.duplicateNodeNames(),
      ...this.linksToUnknownNodes(),
      ...this.duplicateLinks(),
    ];
    if (errors.length > 0 || kinds === undefined || this.nodes.some((node) => !kinds.has(node.type))) {
      return errors;
    }
    return checkStructure(this.nodes, this.links, kinds);
  }

  checkParams(declared: DeclaredParams): ValidationError[] {
    const errors: ValidationError[] = [];
    for (const node of this.nodes) {
      const params = declared.get(node.type);
      if (params === undefined) {
        continue;
      }
      for (const param of params.filter((name) => (node.params[name] ?? "").trim() === "")) {
        errors.push({ code: "MISSING_PARAM", node: node.name, param });
      }
      for (const param of Object.keys(node.params).filter((name) => !params.includes(name))) {
        errors.push({ code: "UNKNOWN_PARAM", node: node.name, param });
      }
    }
    return errors;
  }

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
          if (keys !== undefined && !keys.includes(reference.key)) {
            errors.push({ code: "UNDECLARED_KEY", node: node.name });
          }
        }
      }
    }
    return errors;
  }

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
