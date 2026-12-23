import type { ValidationError } from "./errors.ts";
import { findReferences } from "./references.ts";
import type { Link, Node, NodeTypes } from "./types.ts";

type Graph = {
  readonly incoming: ReadonlyMap<string, readonly Link[]>;
  readonly outgoing: ReadonlyMap<string, readonly Link[]>;
};

export function checkStructure(
  nodes: readonly Node[],
  links: readonly Link[],
  types: NodeTypes,
): ValidationError[] {
  const graph = graphOf(nodes, links);
  const triggers = nodes.filter((node) => types.get(node.type)?.kind === "trigger");
  if (triggers.length === 0) {
    return [{ code: "MISSING_TRIGGER", node: nodes[0]?.name ?? "" }];
  }
  const conditions = nodes.filter((node) => types.get(node.type)?.kind === "condition");
  const errors: ValidationError[] = [
    ...triggers.slice(1).map((node) => error("MULTIPLE_TRIGGERS", node)),
    ...conditions.slice(1).map((node) => error("MULTIPLE_CONDITIONS", node)),
    ...conditions.filter((node) => !hasValidBranches(graph, node)).map((node) =>
      error("INVALID_CONDITION_BRANCHES", node),
    ),
    ...nodes
      .filter((node) => !conditions.includes(node) && hasBranchLink(graph, node))
      .map((node) => error("BRANCH_OUTSIDE_CONDITION", node)),
    ...notLinear(nodes, graph, triggers, conditions),
  ];
  if (errors.length > 0) {
    return errors;
  }
  return checkReferenceOrder(nodes, graph);
}

function notLinear(
  nodes: readonly Node[],
  graph: Graph,
  triggers: readonly Node[],
  conditions: readonly Node[],
): ValidationError[] {
  const merged = conditions[0] === undefined ? new Set<string>() : mergedByBranches(graph, conditions[0]);
  const reachable = reachableFrom(graph, triggers.map((node) => node.name));
  const errors: ValidationError[] = [];
  for (const node of nodes) {
    if (!conditions.includes(node) && outgoingOf(graph, node.name).length > 1) {
      errors.push(error("NOT_LINEAR", node));
    }
    if (triggers.includes(node)) {
      if (incomingOf(graph, node.name).length > 0) {
        errors.push(error("NOT_LINEAR", node));
      }
    } else if (incomingOf(graph, node.name).length > 1) {
      errors.push(error(merged.has(node.name) ? "BRANCHES_MERGE" : "NOT_LINEAR", node));
    } else if (!reachable.has(node.name)) {
      errors.push(error("NOT_LINEAR", node));
    }
  }
  return errors;
}

function hasBranchLink(graph: Graph, node: Node): boolean {
  return outgoingOf(graph, node.name).some((link) => link.branch !== undefined);
}

function hasValidBranches(graph: Graph, condition: Node): boolean {
  const branches = outgoingOf(graph, condition.name).map((link) => link.branch);
  return (
    branches.length >= 1 &&
    branches.length <= 2 &&
    branches.every((branch) => branch !== undefined) &&
    new Set(branches).size === branches.length
  );
}

function mergedByBranches(graph: Graph, condition: Node): Set<string> {
  const links = outgoingOf(graph, condition.name);
  const start = (branch: string): string[] =>
    links.filter((link) => link.branch === branch).map((link) => link.to);
  const whenTrue = reachableFrom(graph, start("true"));
  const whenFalse = reachableFrom(graph, start("false"));
  return new Set([...whenTrue].filter((name) => whenFalse.has(name)));
}

function checkReferenceOrder(nodes: readonly Node[], graph: Graph): ValidationError[] {
  const names = new Set(nodes.map((node) => node.name));
  const errors: ValidationError[] = [];
  for (const node of nodes) {
    const before = ancestorsOf(graph, node.name);
    for (const value of Object.values(node.params)) {
      for (const reference of findReferences(value).references) {
        if (reference.node === node.name) {
          errors.push(error("SELF_REFERENCE", node));
        } else if (names.has(reference.node) && !before.has(reference.node)) {
          errors.push(error("FORWARD_REFERENCE", node));
        }
      }
    }
  }
  return errors;
}

function ancestorsOf(graph: Graph, name: string): Set<string> {
  const ancestors = new Set<string>();
  let parent = incomingOf(graph, name)[0]?.from;
  while (parent !== undefined && !ancestors.has(parent)) {
    ancestors.add(parent);
    parent = incomingOf(graph, parent)[0]?.from;
  }
  return ancestors;
}

function reachableFrom(graph: Graph, starts: readonly string[]): Set<string> {
  const seen = new Set<string>();
  const pending = [...starts];
  for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
    if (!seen.has(name)) {
      seen.add(name);
      pending.push(...outgoingOf(graph, name).map((link) => link.to));
    }
  }
  return seen;
}

function graphOf(nodes: readonly Node[], links: readonly Link[]): Graph {
  const incoming = new Map<string, Link[]>(nodes.map((node) => [node.name, []]));
  const outgoing = new Map<string, Link[]>(nodes.map((node) => [node.name, []]));
  for (const link of links) {
    incoming.get(link.to)?.push(link);
    outgoing.get(link.from)?.push(link);
  }
  return { incoming, outgoing };
}

function incomingOf(graph: Graph, name: string): readonly Link[] {
  return graph.incoming.get(name) ?? [];
}

function outgoingOf(graph: Graph, name: string): readonly Link[] {
  return graph.outgoing.get(name) ?? [];
}

function error(code: ValidationError["code"], node: Node): ValidationError {
  return { code, node: node.name };
}
