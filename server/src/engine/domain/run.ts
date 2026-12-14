// Run and NodeRun (docs/data-model.md, "Run and NodeRun"): the log of one execution of a workflow,
// caused by one trigger event. The Run executes nothing: RunWorkflow fills it, node by node.
import type { Branch, EventData, NodeOutput } from "./types.ts";

export type RunStatus = "success" | "failed";

export type NodeRun = {
  readonly node: string;
  readonly type: string;
  readonly status: RunStatus;
  /** What the node published: the event's data for the trigger. */
  readonly output?: NodeOutput;
  /** The branch a condition chose. */
  readonly branch?: Branch;
  /** Why the node failed, in words the user can read: never a secret. */
  readonly error?: string;
  readonly startedAt: Date;
  readonly finishedAt: Date;
};

export type Run = {
  readonly workflowId: string;
  readonly ownerId: string;
  readonly eventId: string;
  readonly status: RunStatus;
  readonly nodes: readonly NodeRun[];
  readonly startedAt: Date;
  readonly finishedAt: Date;
};

/** One occurrence of a trigger, as the hook detected it: its id at the service, and its data. */
export type TriggerOccurrence = {
  readonly eventId: string;
  readonly data: EventData;
};
