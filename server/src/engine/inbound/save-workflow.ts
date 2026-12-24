// Inbound port SaveWorkflow: called by the api when the user clicks "Save".
// An invalid workflow is never saved; its errors go back to the builder.
import type { ValidationError } from "../domain/errors.ts";
import { knownValues } from "../domain/references.ts";
import type { Link, Node, NodeTypes } from "../domain/types.ts";
import { Workflow, type WorkflowProps } from "../domain/workflow.ts";
import type { WorkflowRepository } from "../outbound/workflow-repository.ts";
import type { NodeTypeCatalog } from "../outbound/node-type-catalog.ts";
import type { CredentialStore } from "../outbound/credential-store.ts";
import type { NodeExecutor } from "../outbound/node-executor.ts";
import { servicesToConnect } from "./services-to-connect.ts";

export type SaveWorkflowResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly errors: ValidationError[] };

export type WorkflowDefinition = {
  readonly name: string;
  readonly nodes: readonly Node[];
  readonly links: readonly Link[];
};

export type ReplaceWorkflowResult =
  | { readonly ok: true; readonly workflow: Workflow }
  | { readonly ok: false; readonly reason: "NOT_FOUND" }
  | { readonly ok: false; readonly reason: "INVALID"; readonly errors: ValidationError[] };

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
    const errors = await this.errorsOf(workflow, await this.catalog.nodeTypesOf(workflow.typeKeys()));
    if (errors.length > 0) {
      return { ok: false, errors };
    }
    await this.repository.save(workflow);
    return { ok: true };
  }

  async replace(ownerId: string, id: string, definition: WorkflowDefinition): Promise<ReplaceWorkflowResult> {
    const current = await this.repository.get(ownerId, id);
    if (!current) {
      return { ok: false, reason: "NOT_FOUND" };
    }
    const now = new Date();
    const draft = new Workflow({ ...definition, id, ownerId, createdAt: current.createdAt, updatedAt: now });
    const types = await this.catalog.nodeTypesOf([...new Set([...current.typeKeys(), ...draft.typeKeys()])]);
    const workflow = new Workflow({
      ...definition,
      id,
      ownerId,
      enabled: current.enabled,
      ...(current.enabled ? { enabledAt: sameTrigger(current, draft, types) ? current.enabledAt : now } : {}),
      createdAt: current.createdAt,
      updatedAt: now,
    });
    const errors = await this.errorsOf(workflow, types);
    if (errors.length > 0) {
      return { ok: false, reason: "INVALID", errors };
    }
    await this.repository.save(workflow);
    return { ok: true, workflow };
  }

  private async errorsOf(workflow: Workflow, types: NodeTypes): Promise<ValidationError[]> {
    return [
      ...workflow.validate(types),
      ...workflow.checkReferences(types),
      ...workflow.checkParams(types),
      ...(await this.invalidParams(workflow)),
      ...(await this.servicesToConnect(workflow)),
    ];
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

function sameTrigger(before: Workflow, after: Workflow, types: NodeTypes): boolean {
  const previous = before.triggerIn(types);
  const next = after.triggerIn(types);
  return previous !== undefined && next !== undefined && previous.type === next.type && sameParams(previous.params, next.params);
}

function sameParams(a: Node["params"], b: Node["params"]): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && a[key] === b[key]);
}
