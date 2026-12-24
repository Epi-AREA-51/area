// In-memory adapter of the WorkflowRepository port: for the tests, and when DATABASE_URL is not set.
import type { Workflow } from "../../domain/workflow.ts";
import type { Page, PageRequest } from "../../outbound/page.ts";
import type { WorkflowRepository } from "../../outbound/workflow-repository.ts";
import { pageOf, startOf } from "../position-cursor.ts";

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

  async list(ownerId: string, request: PageRequest): Promise<Page<Workflow>> {
    const after = startOf(request);
    const rows = [...this.entries.values()].filter(
      (entry) => entry.workflow.ownerId === ownerId && entry.position > after,
    );
    return pageOf(rows, request, (entry) => entry.workflow);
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
