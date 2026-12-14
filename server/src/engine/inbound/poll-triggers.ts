// Inbound port PollTriggers (#27): one round of the hooks, with no client open. The worker calls it
// at a regular interval (adapters/scheduler).
//
// For each enabled workflow, whatever its owner, it asks the trigger's plugin for the occurrences
// since the workflow was turned on, with the owner's credential when the trigger needs one, then
// gives each occurrence to RunWorkflow. A poll may return occurrences already seen: RunWorkflow
// records each one once per workflow (ADR-0005), so they never run twice.
// Workflows are independent: one that fails to poll or to run does not stop the others.
import type { Run, TriggerOccurrence } from "../domain/run.ts";
import type { CredentialStore } from "../outbound/credential-store.ts";
import type { NodeExecutor } from "../outbound/node-executor.ts";
import type { NodeTypeCatalog } from "../outbound/node-type-catalog.ts";
import type { WorkflowRepository } from "../outbound/workflow-repository.ts";
import type { Workflow } from "../domain/workflow.ts";
import type { RunWorkflow } from "./run-workflow.ts";

export type PollProblem = {
  readonly workflowId: string;
  /** "poll": the trigger was not asked for occurrences. "run": an occurrence could not run. */
  readonly stage: "poll" | "run";
  readonly error: string;
};

export type PollRound = {
  /** The enabled workflows whose trigger was asked for occurrences. */
  readonly polled: number;
  /** The runs that started: one per new occurrence. */
  readonly runs: readonly Run[];
  /** The workflows that could not be polled, or whose run could not start. */
  readonly problems: readonly PollProblem[];
};

export class PollTriggers {
  private readonly repository: WorkflowRepository;
  private readonly catalog: NodeTypeCatalog;
  private readonly executor: NodeExecutor;
  private readonly credentials: CredentialStore;
  private readonly runWorkflow: RunWorkflow;

  constructor(
    repository: WorkflowRepository,
    catalog: NodeTypeCatalog,
    executor: NodeExecutor,
    credentials: CredentialStore,
    runWorkflow: RunWorkflow,
  ) {
    this.repository = repository;
    this.catalog = catalog;
    this.executor = executor;
    this.credentials = credentials;
    this.runWorkflow = runWorkflow;
  }

  async execute(): Promise<PollRound> {
    const workflows = await this.repository.listEnabled();
    const kinds = await this.catalog.kindsOf([...new Set(workflows.flatMap((workflow) => workflow.nodes.map((node) => node.type)))]);
    let polled = 0;
    const runs: Run[] = [];
    const problems: PollProblem[] = [];

    for (const workflow of workflows) {
      const trigger = workflow.nodes.find((node) => kinds.get(node.type) === "trigger");
      if (trigger === undefined || workflow.ownerId === undefined) {
        problems.push({ workflowId: workflow.id, stage: "poll", error: "The server does not know the trigger of this workflow" });
        continue;
      }
      let occurrences: readonly TriggerOccurrence[];
      try {
        const service = this.executor.credentialOf(trigger.type);
        const credential = service === undefined ? undefined : await this.credentials.credentialFor(workflow.ownerId, service);
        if (service !== undefined && credential === undefined) {
          problems.push({ workflowId: workflow.id, stage: "poll", error: `Connect ${service} on the Services page first` });
          continue;
        }
        occurrences = await this.executor.poll(trigger.type, {
          params: trigger.params,
          since: sinceOf(workflow),
          ...(credential === undefined ? {} : { credential }),
        });
      } catch (error) {
        problems.push({ workflowId: workflow.id, stage: "poll", error: messageOf(error, `${trigger.type} could not be polled`) });
        continue;
      }
      polled += 1;
      // Occurrences are independent too: one that cannot run does not stop the next ones.
      for (const occurrence of occurrences) {
        try {
          const result = await this.runWorkflow.execute(workflow, occurrence);
          if (result.ran) {
            runs.push(result.run);
          }
        } catch (error) {
          problems.push({
            workflowId: workflow.id,
            stage: "run",
            error: `Occurrence ${occurrence.eventId}: ${messageOf(error, "the run could not start")}`,
          });
        }
      }
    }
    return { polled, runs, problems };
  }
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function sinceOf(workflow: Workflow): Date {
  return workflow.enabledAt ?? workflow.updatedAt;
}
