/**
 * Places the nodes from left to right. The structure is a chain with at most one condition, so the
 * layout is computed rather than dragged: it always stays readable and needs no mouse.
 */
import { outgoing, rootNode, type Branch, type Workflow } from "./model";

export const COLUMN_WIDTH = 310;
export const BRANCH_OFFSET = 110;

export type Position = { readonly x: number; readonly y: number };

export function layoutWorkflow(workflow: Workflow): Map<string, Position> {
  const positions = new Map<string, Position>();
  const root = rootNode(workflow);
  if (!root) return positions;

  const visit = (name: string, depth: number, y: number) => {
    if (positions.has(name)) return;
    positions.set(name, { x: depth * COLUMN_WIDTH, y });
    for (const link of outgoing(workflow, name)) {
      visit(link.to, depth + 1, y + branchOffset(link.branch));
    }
  };
  visit(root.name, 0, 0);
  return positions;
}

export function branchOffset(branch: Branch | undefined): number {
  if (branch === "true") return -BRANCH_OFFSET;
  if (branch === "false") return BRANCH_OFFSET;
  return 0;
}
