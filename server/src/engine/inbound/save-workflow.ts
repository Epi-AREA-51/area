// Inbound port SaveWorkflow: called by the api when the user clicks "Save".
// An invalid workflow is never saved; its errors go back to the builder.
import type { ValidationError } from "../domain/errors.ts";
import { Workflow, type WorkflowProps } from "../domain/workflow.ts";
import type { WorkflowRepository } from "../outbound/workflow-repository.ts";
import type { NodeTypeCatalog } from "../outbound/node-type-catalog.ts";

export type SaveWorkflowResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly errors: ValidationError[] };

export class SaveWorkflow {
  private readonly repository: WorkflowRepository;
  private readonly catalog: NodeTypeCatalog;

  constructor(repository: WorkflowRepository, catalog: NodeTypeCatalog) {
    this.repository = repository;
    this.catalog = catalog;
  }

  async execute(props: WorkflowProps): Promise<SaveWorkflowResult> {
    const workflow = new Workflow(props);
    const types = [...new Set(workflow.nodes.map((node) => node.type))];
    const [publishedKeys, kinds, params] = await Promise.all([
      this.catalog.publishedKeysOf(types),
      this.catalog.kindsOf(types),
      this.catalog.paramsOf(types),
    ]);
    const errors = [
      ...workflow.validate(kinds),
      ...workflow.checkReferences(publishedKeys),
      ...workflow.checkParams(params),
    ];
    if (errors.length > 0) {
      return { ok: false, errors };
    }
    await this.repository.save(workflow);
    return { ok: true };
  }
}
