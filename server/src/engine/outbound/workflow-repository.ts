// Outbound port: defined by the core, implemented by adapters
// One repository per aggregate root.
import type { Workflow } from "../domain/workflow.ts";

export type WorkflowListQuery = {
  readonly cursor?: string;
  readonly limit: number;
};

export type WorkflowPage = {
  readonly items: readonly Workflow[];
  readonly nextCursor: string | null;
};

export class InvalidCursorError extends Error {
  constructor(cursor: string) {
    super(`Unknown cursor: ${cursor}`);
    this.name = "InvalidCursorError";
  }
}

export interface WorkflowRepository {
  save(workflow: Workflow): Promise<void>;
  get(id: string): Promise<Workflow | undefined>;
  list(query: WorkflowListQuery): Promise<WorkflowPage>;
  setEnabled(id: string, enabled: boolean): Promise<Workflow | undefined>;
  delete(id: string): Promise<boolean>;
}
