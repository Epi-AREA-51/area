// Inbound port SaveWorkflow: called by the api when the user clicks "Save".
// An invalid workflow is never saved; its errors go back to the builder.
import type { ValidationError } from "../domain/errors.ts";
import { knownValues } from "../domain/references.ts";
import { Workflow, type WorkflowProps } from "../domain/workflow.ts";
import type { WorkflowRepository } from "../outbound/workflow-repository.ts";
import type { NodeTypeCatalog } from "../outbound/node-type-catalog.ts";
import type { CredentialStore } from "../outbound/credential-store.ts";
import type { NodeExecutor } from "../outbound/node-executor.ts";
import { servicesToConnect } from "./services-to-connect.ts";

export type SaveWorkflowResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly errors: ValidationError[] };

export class SaveWorkflow {
  private readonly repository: WorkflowRepository;
  private readonly catalog: NodeTypeCatalog;
  private readonly executor: NodeExecutor;
  private readonly credentials: CredentialStore;

  constructor(repository: WorkflowRepository, catalog: NodeTypeCatalog, executor: NodeExecutor, credentials: CredentialStore) {
    this.repository = repository;
    this.catalog = catalog;
    this.executor = executor;
    this.credentials = credentials;
  }

  async execute(props: WorkflowProps): Promise<SaveWorkflowResult> {
    const workflow = new Workflow(props);
    const types = await this.catalog.nodeTypesOf(workflow.typeKeys());
    const errors = [
      ...workflow.validate(types),
      ...workflow.checkReferences(types),
      ...workflow.checkParams(types),
      ...(await this.invalidParams(workflow)),
      ...(await this.servicesToConnect(workflow)),
    ];
    if (errors.length > 0) {
      return { ok: false, errors };
    }
    await this.repository.save(workflow);
    return { ok: true };
  }

  private async servicesToConnect(workflow: Workflow): Promise<ValidationError[]> {
    if (!workflow.enabled || workflow.ownerId === undefined) {
      return [];
    }
    return servicesToConnect(workflow.nodes, workflow.ownerId, this.executor, this.credentials);
  }

  private async invalidParams(workflow: Workflow): Promise<ValidationError[]> {
    const errors = await Promise.all(
      workflow.nodes.map(async (node) => {
        const invalid = await this.catalog.invalidParamsOf(node.type, knownValues(node.params));
        return invalid.map((param): ValidationError => ({ code: "INVALID_PARAM", node: node.name, param }));
      }),
    );
    return errors.flat();
  }
}
