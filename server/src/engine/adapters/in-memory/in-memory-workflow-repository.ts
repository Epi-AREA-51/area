// In-memory adapter of the WorkflowRepository port: for the tests, and when DATABASE_URL is not set.
import type { Workflow } from "../../domain/workflow.ts";
import type {
  WorkflowListQuery,
  WorkflowPage,
  WorkflowRepository,
} from "../../outbound/workflow-repository.ts";
import { decodeCursor, encodeCursor } from "../position-cursor.ts";

type Entry = {
  readonly position: number;
  workflow: Workflow;
};

export class InMemoryWorkflowRepository implements WorkflowRepository {
  private readonly entries = new Map<string, Entry>();
  private nextPosition = 1;

  async save(workflow: Workflow): Promise<void> {
    const entry = this.entries.get(workflow.id);
    if (entry) {
      if (entry.workflow.ownerId === workflow.ownerId) {
        entry.workflow = workflow;
      }
      return;
    }
    this.entries.set(workflow.id, { position: this.nextPosition, workflow });
    this.nextPosition += 1;
  }

  async get(ownerId: string, id: string): Promise<Workflow | undefined> {
    return this.owned(ownerId, id)?.workflow;
  }

  async list(ownerId: string, query: WorkflowListQuery): Promise<WorkflowPage> {
    const after = query.cursor === undefined ? 0 : decodeCursor(query.cursor);
    const following = [...this.entries.values()].filter(
      (entry) => entry.workflow.ownerId === ownerId && entry.position > after,
    );
    const page = following.slice(0, query.limit);
    const last = page.at(-1);
    return {
      items: page.map((entry) => entry.workflow),
      nextCursor: following.length > page.length && last ? encodeCursor(last.position) : null,
    };
  }

  async setEnabled(ownerId: string, id: string, enabled: boolean): Promise<Workflow | undefined> {
    const entry = this.owned(ownerId, id);
    if (!entry) {
      return undefined;
    }
    entry.workflow = entry.workflow.withEnabled(enabled);
    return entry.workflow;
  }

  async delete(ownerId: string, id: string): Promise<boolean> {
    return this.owned(ownerId, id) !== undefined && this.entries.delete(id);
  }

  async listEnabled(): Promise<readonly Workflow[]> {
    return this.all().filter((workflow) => workflow.enabled);
  }

  all(): readonly Workflow[] {
    return [...this.entries.values()].map((entry) => entry.workflow);
  }

  private owned(ownerId: string, id: string): Entry | undefined {
    const entry = this.entries.get(id);
    return entry?.workflow.ownerId === ownerId ? entry : undefined;
  }
}
