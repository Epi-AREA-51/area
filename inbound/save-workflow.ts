// Inbound port SaveWorkflow: called by the api when the user clicks "Save".
// An invalid workflow is never saved; its errors go back to the builder.
import type { ValidationError } from "../domain/errors.ts";
import { Workflow, type WorkflowProps } from "../domain/workflow.ts";
import type { WorkflowRepository } from "../outbound/workflow-repository.ts";

export type SaveWorkflowResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly errors: ValidationError[] };

export class SaveWorkflow {
  private readonly repository: WorkflowRepository;

  constructor(repository: WorkflowRepository) {
    this.repository = repository;
  }

  async execute(props: WorkflowProps): Promise<SaveWorkflowResult> {
    const workflow = new Workflow(props);
    const errors = workflow.validate();
    if (errors.length > 0) {
      return { ok: false, errors };
    }
    await this.repository.save(workflow);
    return { ok: true };
  }
}
