// Outbound port: defined by the core, implemented by adapters
// One repository per aggregate root. Every read and change is scoped to the workflow's owner:
// another user's workflow is reported as missing, so its id reveals nothing.
import type { Workflow } from "../domain/workflow.ts";
import type { Page, PageRequest } from "./page.ts";

export interface WorkflowRepository {
  save(workflow: Workflow): Promise<void>;
  get(ownerId: string, id: string): Promise<Workflow | undefined>;
  list(ownerId: string, request: PageRequest): Promise<Page<Workflow>>;
  setEnabled(ownerId: string, id: string, enabled: boolean): Promise<Workflow | undefined>;
  delete(ownerId: string, id: string): Promise<boolean>;
  /** Every enabled workflow, whatever its owner: only for the worker, which polls their triggers. */
  listEnabled(): Promise<readonly Workflow[]>;
}
