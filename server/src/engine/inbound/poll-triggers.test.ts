// PollTriggers (#27): one round of the hooks over every enabled workflow. Test plugins stand for
// GitHub and Discord behind the real NodeTypeRegistry; storage and credentials are in memory.
import assert from "node:assert/strict";
import { definePlugin, type ExecutionContext, type Params, type PolledEvent } from "@area/plugin-sdk";
import { describe, test } from "vitest";
import { InMemoryCredentialStore } from "../adapters/in-memory/in-memory-credential-store.ts";
import { InMemoryEventStore } from "../adapters/in-memory/in-memory-event-store.ts";
import { InMemoryWorkflowRepository } from "../adapters/in-memory/in-memory-workflow-repository.ts";
import { NodeTypeRegistry } from "../adapters/registry/node-type-registry.ts";
import { Workflow } from "../domain/workflow.ts";
import type { CredentialStore } from "../outbound/credential-store.ts";
import type { EventStore } from "../outbound/event-store.ts";
import { PollTriggers } from "./poll-triggers.ts";
import { RunWorkflow } from "./run-workflow.ts";

const ADA = "user-ada";
const GRACE = "user-grace";
const ENABLED_AT = new Date("2026-12-10T09:00:00.000Z");

type Poll = { readonly params: Params; readonly since: Date; readonly credential: string | undefined };
type Sent = { readonly content: string | undefined; readonly credential: string | undefined };

function setUp(
  options: { credentials?: Record<string, string>; unreadable?: string; failingRepository?: string; failingEvent?: string } = {},
) {
  const polls: Poll[] = [];
  const sent: Sent[] = [];
  let occurrences: Record<string, PolledEvent[]> = {};
  const github = definePlugin({
    service: "github",
    nodeTypes: [
      {
        key: "github.pr_opened",
        kind: "trigger",
        params: ["repository"],
        publishes: ["title"],
        credential: true,
        description: { fr: "PR ouverte", en: "PR opened" },
        poll: async (ctx, params, since) => {
          polls.push({ params, since, credential: ctx.credential });
          const repository = params["repository"] ?? "";
          if (repository === options.failingRepository) {
            throw new Error("github.pr_opened: GitHub answered 502");
          }
          return occurrences[repository] ?? [];
        },
        execute: async (ctx: ExecutionContext) => ({ outputs: { title: ctx.event["title"] ?? "" } }),
      },
    ],
  });
  const discord = definePlugin({
    service: "discord",
    nodeTypes: [
      {
        key: "discord.send_message",
        kind: "action",
        params: ["content"],
        publishes: [],
        credential: true,
        description: { fr: "Envoie", en: "Sends" },
        execute: async (ctx, params) => {
          sent.push({ content: params["content"], credential: ctx.credential });
          return { outputs: {} };
        },
      },
    ],
  });
  const registry = new NodeTypeRegistry([github, discord], () => ({
    http: () => Promise.reject(new Error("no network in tests")),
    logger: { info() {}, warn() {}, error() {} },
  }));
  const stored = new InMemoryCredentialStore(
    options.credentials ?? {
      [`${ADA}:github`]: "gho_ada",
      [`${ADA}:discord`]: "https://discord.com/api/webhooks/1/ada",
      [`${GRACE}:github`]: "gho_grace",
      [`${GRACE}:discord`]: "https://discord.com/api/webhooks/2/grace",
    },
  );
  const credentials: CredentialStore = {
    credentialFor: (userId, service) =>
      userId === options.unreadable ? Promise.reject(new Error("does not decrypt")) : stored.credentialFor(userId, service),
  };
  const repository = new InMemoryWorkflowRepository();
  const memory = new InMemoryEventStore();
  const events: EventStore = {
    recordIfNew: (event) =>
      event.eventId === options.failingEvent ? Promise.reject(new Error("the database is unreachable")) : memory.recordIfNew(event),
  };
  const runWorkflow = new RunWorkflow(events, registry, registry, credentials);
  const pollTriggers = new PollTriggers(repository, registry, registry, credentials, runWorkflow);
  const occur = (byRepository: Record<string, PolledEvent[]>) => {
    occurrences = byRepository;
  };
  return { pollTriggers, repository, polls, sent, occur };
}

function workflow(ownerId: string, repository: string, enabled = true): Workflow {
  return new Workflow({
    ownerId,
    name: `${repository} to Discord`,
    enabled,
    enabledAt: ENABLED_AT,
    nodes: [
      { name: "trigger", type: "github.pr_opened", params: { repository } },
      { name: "notify", type: "discord.send_message", params: { content: "New PR: {{ trigger.title }}" } },
    ],
    links: [{ from: "trigger", to: "notify" }],
  });
}

const pr = (id: string, title: string): PolledEvent => ({ eventId: id, data: { title } });

describe("PollTriggers", () => {
  test("polls each enabled workflow with its parameters, its date and its owner's credential", async () => {
    const { pollTriggers, repository, polls, sent, occur } = setUp();
    await repository.save(workflow(ADA, "ada/app"));
    await repository.save(workflow(GRACE, "grace/lib"));
    await repository.save(workflow(ADA, "ada/old", false));
    occur({ "ada/app": [pr("1", "Fix login")], "grace/lib": [pr("2", "Add docs"), pr("3", "Bump deps")] });

    const round = await pollTriggers.execute();

    assert.deepEqual(polls, [
      { params: { repository: "ada/app" }, since: ENABLED_AT, credential: "gho_ada" },
      { params: { repository: "grace/lib" }, since: ENABLED_AT, credential: "gho_grace" },
    ]);
    assert.deepEqual(sent, [
      { content: "New PR: Fix login", credential: "https://discord.com/api/webhooks/1/ada" },
      { content: "New PR: Add docs", credential: "https://discord.com/api/webhooks/2/grace" },
      { content: "New PR: Bump deps", credential: "https://discord.com/api/webhooks/2/grace" },
    ]);
    assert.equal(round.polled, 2);
    assert.deepEqual(round.runs.map((run) => [run.ownerId, run.eventId, run.status]), [
      [ADA, "1", "success"],
      [GRACE, "2", "success"],
      [GRACE, "3", "success"],
    ]);
    assert.deepEqual(round.problems, []);
  });

  test("runs an occurrence once, even when the next polls return it again", async () => {
    const { pollTriggers, repository, sent, occur } = setUp();
    await repository.save(workflow(ADA, "ada/app"));
    occur({ "ada/app": [pr("1", "Fix login")] });
    await pollTriggers.execute();

    occur({ "ada/app": [pr("1", "Fix login"), pr("4", "Second PR")] });
    const round = await pollTriggers.execute();

    assert.deepEqual(round.runs.map((run) => run.eventId), ["4"]);
    assert.deepEqual(sent.map((message) => message.content), ["New PR: Fix login", "New PR: Second PR"]);
  });

  test("skips a workflow whose owner has not connected the trigger's service, and polls the others", async () => {
    const { pollTriggers, repository, polls } = setUp({ credentials: { [`${GRACE}:github`]: "gho_grace" } });
    const ada = workflow(ADA, "ada/app");
    await repository.save(ada);
    await repository.save(workflow(GRACE, "grace/lib"));

    const round = await pollTriggers.execute();

    assert.deepEqual(polls.map((poll) => poll.params["repository"]), ["grace/lib"]);
    assert.deepEqual(round.problems, [{ workflowId: ada.id, stage: "poll", error: "Connect github on the Services page first" }]);
  });

  test("says to connect the service again when the credential cannot be read, and polls the others", async () => {
    const { pollTriggers, repository, polls } = setUp({ unreadable: ADA });
    const ada = workflow(ADA, "ada/app");
    await repository.save(ada);
    await repository.save(workflow(GRACE, "grace/lib"));

    const round = await pollTriggers.execute();

    assert.deepEqual(polls.map((poll) => poll.params["repository"]), ["grace/lib"]);
    assert.deepEqual(round.problems, [
      { workflowId: ada.id, stage: "poll", error: "The github connection could not be read: connect github again on the Services page" },
    ]);
  });

  test("goes on with the other workflows when a poll fails", async () => {
    const { pollTriggers, repository, sent, occur } = setUp({ failingRepository: "ada/app" });
    const ada = workflow(ADA, "ada/app");
    await repository.save(ada);
    await repository.save(workflow(GRACE, "grace/lib"));
    occur({ "grace/lib": [pr("2", "Add docs")] });

    const round = await pollTriggers.execute();

    assert.deepEqual(round.problems, [{ workflowId: ada.id, stage: "poll", error: "github.pr_opened: GitHub answered 502" }]);
    assert.equal(round.polled, 1);
    assert.deepEqual(sent.map((message) => message.content), ["New PR: Add docs"]);
  });

  test("goes on with the next occurrences when one cannot run, and says it was polled", async () => {
    const { pollTriggers, repository, sent, occur } = setUp({ failingEvent: "1" });
    const ada = workflow(ADA, "ada/app");
    await repository.save(ada);
    occur({ "ada/app": [pr("1", "Fix login"), pr("4", "Second PR")] });

    const round = await pollTriggers.execute();

    assert.equal(round.polled, 1);
    assert.deepEqual(round.problems, [{ workflowId: ada.id, stage: "run", error: "Occurrence 1: the database is unreachable" }]);
    assert.deepEqual(round.runs.map((run) => run.eventId), ["4"]);
    assert.deepEqual(sent.map((message) => message.content), ["New PR: Second PR"]);
  });

  test("polls nothing when no workflow is enabled", async () => {
    const { pollTriggers, repository, polls } = setUp();
    await repository.save(workflow(ADA, "ada/app", false));

    assert.deepEqual(await pollTriggers.execute(), { polled: 0, runs: [], problems: [] });
    assert.deepEqual(polls, []);
  });
});
