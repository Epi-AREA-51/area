// In-memory adapter of the WorkflowRepository port, for tests.
// A plain list, not a Map: what identifies a workflow is still an open decision.
import type { Workflow } from "../../domain/workflow.ts";
import type { WorkflowRepository } from "../../outbound/workflow-repository.ts";

export class InMemoryWorkflowRepository implements WorkflowRepository {
  private readonly workflows: Workflow[] = [];

  async save(workflow: Workflow): Promise<void> {
    this.workflows.push(workflow);
  }

  all(): readonly Workflow[] {
    return [...this.workflows];
  }
}
