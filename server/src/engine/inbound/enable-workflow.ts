import type { ValidationError } from "../domain/errors.ts";
import type { Workflow } from "../domain/workflow.ts";
import type { CredentialStore } from "../outbound/credential-store.ts";
import type { NodeExecutor } from "../outbound/node-executor.ts";
import type { WorkflowRepository } from "../outbound/workflow-repository.ts";
import { servicesToConnect } from "./services-to-connect.ts";

export type EnableWorkflowResult =
    | { readonly ok: true; readonly workflow: Workflow }
    | { readonly ok: false; readonly reason: "NOT_FOUND" }
    | { readonly ok: false; readonly reason: "SERVICES_NOT_CONNECTED"; readonly workflow: Workflow; readonly errors: ValidationError[] };

export class EnableWorkflow {
    private readonly repository: WorkflowRepository;
    private readonly executor: NodeExecutor;
    private readonly credentials: CredentialStore;

    constructor(repository: WorkflowRepository, executor: NodeExecutor, credentials: CredentialStore) {
        this.repository = repository;
        this.executor = executor;
        this.credentials = credentials;
    }

    async execute(ownerId: string, id: string, enabled: boolean): Promise<EnableWorkflowResult> {
        if (enabled) {
            const workflow = await this.repository.get(ownerId, id);
            if (!workflow) {
                return { ok: false, reason: "NOT_FOUND" };
            }
            const errors = await servicesToConnect(workflow.nodes, ownerId, this.executor, this.credentials);
            if (errors.length > 0) {
                return { ok: false, reason: "SERVICES_NOT_CONNECTED", workflow, errors };
            }
        }
        const updated = await this.repository.setEnabled(ownerId, id, enabled);
        return updated ? { ok: true, workflow: updated } : { ok: false, reason: "NOT_FOUND" };
    }
}
