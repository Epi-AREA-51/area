// Outbound port: defined by the core, implemented by adapters
// One repository per aggregate root.
import type { Workflow } from "../domain/workflow.ts";

export interface WorkflowRepository {
  save(workflow: Workflow): Promise<void>;
}
