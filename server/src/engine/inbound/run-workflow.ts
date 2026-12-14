// Inbound port RunWorkflow (docs/data-model.md, "Running a workflow"): called by the hook when it
// detects an occurrence of a workflow's trigger. No client needs to be open.
//
// 1. A disabled workflow, or one whose trigger the server no longer knows, does not run.
// 2. EventStore records the occurrence for this workflow and says whether it is new, in one
//    operation: an occurrence already seen never runs twice.
// 3. Each node runs in the order of the links, from the trigger, which turns the occurrence's data
//    into what it publishes. A node's parameters are substituted with what the nodes before it
//    published, it gets the owner's credential when its type sets `credential`, and a condition
//    picks the branch to follow.
// 4. The first node that fails stops the run.
import type { Run, NodeRun, TriggerOccurrence } from "../domain/run.ts";
import { substitute } from "../domain/substitute.ts";
import type { Branch, Link, Node, NodeKinds, NodeOutput, NodeParams, PublishedValues } from "../domain/types.ts";
import type { Workflow } from "../domain/workflow.ts";
import type { CredentialStore } from "../outbound/credential-store.ts";
import type { EventStore } from "../outbound/event-store.ts";
import type { NodeExecutor, NodeOutcome } from "../outbound/node-executor.ts";
import type { NodeTypeCatalog } from "../outbound/node-type-catalog.ts";

export type RunWorkflowResult =
  | { readonly ran: true; readonly run: Run }
  | { readonly ran: false; readonly reason: "DISABLED" | "UNKNOWN_TRIGGER" | "ALREADY_SEEN" };

type Step =
  | { readonly ok: true; readonly outcome: NodeOutcome }
  | { readonly ok: false; readonly error: string };

export class RunWorkflow {
  private readonly events: EventStore;
  private readonly catalog: NodeTypeCatalog;
  private readonly executor: NodeExecutor;
  private readonly credentials: CredentialStore;
  private readonly now: () => Date;

  constructor(
    events: EventStore,
    catalog: NodeTypeCatalog,
    executor: NodeExecutor,
    credentials: CredentialStore,
    now: () => Date = () => new Date(),
  ) {
    this.events = events;
    this.catalog = catalog;
    this.executor = executor;
    this.credentials = credentials;
    this.now = now;
  }

  async execute(workflow: Workflow, occurrence: TriggerOccurrence): Promise<RunWorkflowResult> {
    if (!workflow.enabled) {
      return { ran: false, reason: "DISABLED" };
    }
    const ownerId = workflow.ownerId;
    if (ownerId === undefined) {
      throw new Error(`Workflow ${workflow.id} has no owner`);
    }
    const kinds = await this.catalog.kindsOf([...new Set(workflow.nodes.map((node) => node.type))]);
    const trigger = workflow.nodes.find((node) => kinds.get(node.type) === "trigger");
    if (trigger === undefined) {
      return { ran: false, reason: "UNKNOWN_TRIGGER" };
    }
    if (!(await this.events.recordIfNew({ eventId: occurrence.eventId, workflowId: workflow.id }))) {
      return { ran: false, reason: "ALREADY_SEEN" };
    }

    const startedAt = this.now();
    const published = new Map<string, NodeOutput>();
    const nodeRuns: NodeRun[] = [];
    const byName = new Map(workflow.nodes.map((node) => [node.name, node]));
    const visited = new Set<string>();
    let current: Node | undefined = trigger;

    while (current !== undefined && !visited.has(current.name)) {
      visited.add(current.name);
      const nodeStartedAt = this.now();
      const step = await this.runNode(ownerId, current, published, occurrence);
      const finishedAt = this.now();
      if (!step.ok) {
        nodeRuns.push({ node: current.name, type: current.type, status: "failed", error: step.error, startedAt: nodeStartedAt, finishedAt });
        return { ran: true, run: this.finish(workflow.id, ownerId, occurrence, "failed", nodeRuns, startedAt) };
      }
      const { output, branch } = step.outcome;
      published.set(current.name, output);
      nodeRuns.push({
        node: current.name,
        type: current.type,
        status: "success",
        output,
        ...(branch === undefined ? {} : { branch }),
        startedAt: nodeStartedAt,
        finishedAt,
      });
      current = next(workflow.links, byName, current, kinds, branch);
    }
    return { ran: true, run: this.finish(workflow.id, ownerId, occurrence, "success", nodeRuns, startedAt) };
  }

  private async runNode(
    ownerId: string,
    node: Node,
    published: PublishedValues,
    occurrence: TriggerOccurrence,
  ): Promise<Step> {
    const params: Record<string, string> = {};
    for (const [name, text] of Object.entries(node.params)) {
      const substituted = substitute(text, published);
      if (!substituted.ok) {
        const missing = substituted.missing.map((reference) => `{{ ${reference.node}.${reference.key} }}`);
        return { ok: false, error: `No value for ${missing.join(", ")} in the parameter ${name}` };
      }
      params[name] = substituted.text;
    }

    const service = this.executor.credentialOf(node.type);
    let credential: string | undefined;
    if (service !== undefined) {
      // The occurrence is already recorded: a credential that cannot be read (a token that no
      // longer decrypts, a refresh that fails) must fail this node, not throw out of the run.
      try {
        credential = await this.credentials.credentialFor(ownerId, service);
      } catch {
        return { ok: false, error: `The ${service} connection could not be read: connect ${service} again on the Services page` };
      }
      if (credential === undefined) {
        return { ok: false, error: `Connect ${service} on the Services page first` };
      }
    }

    try {
      const outcome = await this.executor.execute(node.type, request(params, occurrence, credential));
      return { ok: true, outcome };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : `${node.type} failed` };
    }
  }

  private finish(
    workflowId: string,
    ownerId: string,
    occurrence: TriggerOccurrence,
    status: Run["status"],
    nodes: readonly NodeRun[],
    startedAt: Date,
  ): Run {
    return {
      workflowId,
      ownerId,
      eventId: occurrence.eventId,
      status,
      nodes,
      startedAt,
      finishedAt: this.now(),
    };
  }
}

function request(params: NodeParams, occurrence: TriggerOccurrence, credential: string | undefined) {
  return credential === undefined
    ? { params, event: occurrence.data }
    : { params, event: occurrence.data, credential };
}

/** The node after `from`: its only successor, or for a condition the one on the chosen branch. */
function next(
  links: readonly Link[],
  byName: ReadonlyMap<string, Node>,
  from: Node,
  kinds: NodeKinds,
  branch: Branch | undefined,
): Node | undefined {
  const leaving = links.filter((link) => link.from === from.name);
  const link =
    kinds.get(from.type) === "condition"
      ? leaving.find((candidate) => candidate.branch === branch)
      : leaving[0];
  return link === undefined ? undefined : byName.get(link.to);
}
