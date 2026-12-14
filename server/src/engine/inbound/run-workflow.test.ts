// RunWorkflow: runs a workflow for one trigger occurrence (docs/data-model.md, "Running a workflow").
// The node types are test plugins and the real logic.condition, behind the real NodeTypeRegistry;
// the event and credential stores are the in-memory adapters. Nothing reaches a third-party service.
import assert from "node:assert/strict";
import { definePlugin, type ExecutionContext, type Params } from "@area/plugin-sdk";
import { logicPlugin } from "@area/plugin-logic";
import { describe, test } from "vitest";
import { InMemoryCredentialStore } from "../adapters/in-memory/in-memory-credential-store.ts";
import { InMemoryEventStore } from "../adapters/in-memory/in-memory-event-store.ts";
import { NodeTypeRegistry } from "../adapters/registry/node-type-registry.ts";
import type { Link, Node } from "../domain/types.ts";
import type { CredentialStore } from "../outbound/credential-store.ts";
import { Workflow } from "../domain/workflow.ts";
import { RunWorkflow } from "./run-workflow.ts";

const OWNER = "user-ada";
const WEBHOOK = "https://discord.com/api/webhooks/1/secret";

type Call = { readonly type: string; readonly params: Params; readonly credential: string | undefined };

function setUp(
  credentials: Record<string, string> = { [`${OWNER}:discord`]: WEBHOOK },
  credentialStore: CredentialStore = new InMemoryCredentialStore(credentials),
) {
  const calls: Call[] = [];
  const record = (type: string) => async (ctx: ExecutionContext, params: Params) => {
    calls.push({ type, params, credential: ctx.credential });
    return { outputs: { sent: params["content"] ?? "" } };
  };
  const testPlugin = definePlugin({
    service: "test",
    nodeTypes: [
      {
        key: "test.pr_opened",
        kind: "trigger",
        params: [],
        publishes: ["title", "base"],
        description: { fr: "PR ouverte", en: "PR opened" },
        poll: async () => [],
        execute: async (ctx) => {
          const { title, base } = ctx.event;
          return { outputs: { ...(title === undefined ? {} : { title }), ...(base === undefined ? {} : { base }) } };
        },
      },
      {
        key: "test.log",
        kind: "action",
        params: ["content"],
        publishes: ["sent"],
        description: { fr: "Journalise", en: "Logs" },
        execute: record("test.log"),
      },
      {
        key: "test.broken",
        kind: "action",
        params: [],
        publishes: [],
        description: { fr: "Échoue", en: "Fails" },
        execute: async () => {
          throw new Error("test.broken: the service answered 500");
        },
      },
    ],
  });
  const discordPlugin = definePlugin({
    service: "discord",
    nodeTypes: [
      {
        key: "discord.notify",
        kind: "action",
        params: ["content"],
        credential: true,
        publishes: ["sent"],
        description: { fr: "Notifie", en: "Notifies" },
        execute: record("discord.notify"),
      },
    ],
  });
  const registry = new NodeTypeRegistry([testPlugin, discordPlugin, logicPlugin], () => ({
    http: () => Promise.reject(new Error("no network in tests")),
    logger: { info() {}, warn() {}, error() {} },
  }));
  const events = new InMemoryEventStore();
  let tick = 0;
  const runWorkflow = new RunWorkflow(
    events,
    registry,
    registry,
    credentialStore,
    () => new Date(Date.UTC(2026, 11, 14, 12, 0, tick++)),
  );
  return { runWorkflow, calls };
}

function workflow(nodes: Node[], links: Link[], enabled = true): Workflow {
  return new Workflow({ ownerId: OWNER, name: "PR to Discord", enabled, nodes, links });
}

const trigger: Node = { name: "trigger", type: "test.pr_opened", params: {} };
const onMain: Node = {
  name: "on_main",
  type: "logic.condition",
  params: { value: "{{ trigger.base }}", operator: "equals", compare: "main" },
};
const notify: Node = { name: "notify", type: "discord.notify", params: { content: "New PR: {{ trigger.title }}" } };
const log: Node = { name: "log", type: "test.log", params: { content: "Then: {{ notify.sent }}" } };

const PR = { eventId: "github-pr-1", data: { title: "Fix login", base: "main" } };

describe("RunWorkflow", () => {
  test("runs the nodes in order, with substituted parameters and the owner's credential", async () => {
    const { runWorkflow, calls } = setUp();
    const saved = workflow(
      [trigger, onMain, notify, log],
      [
        { from: "trigger", to: "on_main" },
        { from: "on_main", to: "notify", branch: "true" },
        { from: "notify", to: "log" },
      ],
    );

    const result = await runWorkflow.execute(saved, PR);

    assert.deepEqual(calls, [
      { type: "discord.notify", params: { content: "New PR: Fix login" }, credential: WEBHOOK },
      { type: "test.log", params: { content: "Then: New PR: Fix login" }, credential: undefined },
    ]);
    assert.ok(result.ran);
    assert.equal(result.run.status, "success");
    assert.equal(result.run.workflowId, saved.id);
    assert.equal(result.run.ownerId, OWNER);
    assert.equal(result.run.eventId, "github-pr-1");
    assert.deepEqual(
      result.run.nodes.map(({ node, status, branch, output }) => ({ node, status, branch, output })),
      [
        { node: "trigger", status: "success", branch: undefined, output: { title: "Fix login", base: "main" } },
        { node: "on_main", status: "success", branch: "true", output: { result: true } },
        { node: "notify", status: "success", branch: undefined, output: { sent: "New PR: Fix login" } },
        { node: "log", status: "success", branch: undefined, output: { sent: "Then: New PR: Fix login" } },
      ],
    );
  });

  test("follows the false branch, and stops when the chosen branch has no node", async () => {
    const { runWorkflow, calls } = setUp();
    const branches = workflow(
      [trigger, onMain, notify, { ...log, params: { content: "Not main" } }],
      [
        { from: "trigger", to: "on_main" },
        { from: "on_main", to: "notify", branch: "true" },
        { from: "on_main", to: "log", branch: "false" },
      ],
    );
    const onlyTrue = workflow(
      [trigger, onMain, notify],
      [
        { from: "trigger", to: "on_main" },
        { from: "on_main", to: "notify", branch: "true" },
      ],
    );
    const toDev = { eventId: "github-pr-2", data: { title: "WIP", base: "dev" } };

    const falseBranch = await runWorkflow.execute(branches, toDev);
    const stopped = await runWorkflow.execute(onlyTrue, toDev);

    assert.deepEqual(calls, [{ type: "test.log", params: { content: "Not main" }, credential: undefined }]);
    assert.ok(falseBranch.ran && stopped.ran);
    assert.deepEqual(falseBranch.run.nodes.map((node) => node.node), ["trigger", "on_main", "log"]);
    assert.equal(stopped.run.status, "success");
    assert.deepEqual(stopped.run.nodes.map((node) => [node.node, node.branch]), [
      ["trigger", undefined],
      ["on_main", "false"],
    ]);
  });

  test("never runs the same occurrence twice for a workflow", async () => {
    const { runWorkflow, calls } = setUp();
    const saved = workflow([trigger, notify], [{ from: "trigger", to: "notify" }]);
    const other = workflow([trigger, notify], [{ from: "trigger", to: "notify" }]);

    const first = await runWorkflow.execute(saved, PR);
    const again = await runWorkflow.execute(saved, PR);
    const forOther = await runWorkflow.execute(other, PR);

    assert.equal(first.ran, true);
    assert.deepEqual(again, { ran: false, reason: "ALREADY_SEEN" });
    assert.equal(forOther.ran, true);
    assert.equal(calls.length, 2);
  });

  test("does not run a disabled workflow, nor record its occurrence", async () => {
    const { runWorkflow, calls } = setUp();
    const disabled = workflow([trigger, notify], [{ from: "trigger", to: "notify" }], false);

    assert.deepEqual(await runWorkflow.execute(disabled, PR), { ran: false, reason: "DISABLED" });
    assert.equal((await runWorkflow.execute(disabled.withEnabled(true), PR)).ran, true);
    assert.equal(calls.length, 1);
  });

  test("does not run a workflow whose trigger the server no longer knows", async () => {
    const { runWorkflow } = setUp();
    const gone = workflow(
      [{ name: "trigger", type: "removed.trigger", params: {} }, notify],
      [{ from: "trigger", to: "notify" }],
    );

    assert.deepEqual(await runWorkflow.execute(gone, PR), { ran: false, reason: "UNKNOWN_TRIGGER" });
  });

  test("fails before the node when the owner has not connected its service", async () => {
    const { runWorkflow, calls } = setUp({});
    const saved = workflow([trigger, notify, log], [
      { from: "trigger", to: "notify" },
      { from: "notify", to: "log" },
    ]);

    const result = await runWorkflow.execute(saved, PR);

    assert.deepEqual(calls, []);
    assert.ok(result.ran);
    assert.equal(result.run.status, "failed");
    assert.deepEqual(result.run.nodes.at(-1), {
      node: "notify",
      type: "discord.notify",
      status: "failed",
      error: "Connect discord on the Services page first",
      startedAt: result.run.nodes.at(-1)?.startedAt,
      finishedAt: result.run.nodes.at(-1)?.finishedAt,
    });
  });

  test("fails the node, without throwing, when the owner's credential cannot be read", async () => {
    const unreadable: CredentialStore = {
      credentialFor: () => Promise.reject(new Error("the token does not decrypt with this secret")),
    };
    const { runWorkflow, calls } = setUp({}, unreadable);
    const saved = workflow([trigger, notify], [{ from: "trigger", to: "notify" }]);

    const result = await runWorkflow.execute(saved, PR);

    assert.deepEqual(calls, []);
    assert.ok(result.ran);
    assert.equal(result.run.status, "failed");
    assert.deepEqual(result.run.nodes.map((node) => [node.node, node.status, node.error]), [
      ["trigger", "success", undefined],
      ["notify", "failed", "The discord connection could not be read: connect discord again on the Services page"],
    ]);
  });

  test("stops at the first node that fails, with its message", async () => {
    const { runWorkflow, calls } = setUp();
    const saved = workflow(
      [trigger, { name: "broken", type: "test.broken", params: {} }, log],
      [
        { from: "trigger", to: "broken" },
        { from: "broken", to: "log" },
      ],
    );

    const result = await runWorkflow.execute(saved, PR);

    assert.deepEqual(calls, []);
    assert.ok(result.ran);
    assert.equal(result.run.status, "failed");
    assert.deepEqual(result.run.nodes.map((node) => [node.node, node.status, node.error]), [
      ["trigger", "success", undefined],
      ["broken", "failed", "test.broken: the service answered 500"],
    ]);
  });

  test("fails a node when the occurrence lacks a value its parameters refer to", async () => {
    const { runWorkflow, calls } = setUp();
    const saved = workflow([trigger, notify], [{ from: "trigger", to: "notify" }]);

    const result = await runWorkflow.execute(saved, { eventId: "github-pr-3", data: { base: "main" } });

    assert.deepEqual(calls, []);
    assert.ok(result.ran);
    assert.equal(result.run.nodes.at(-1)?.error, "No value for {{ trigger.title }} in the parameter content");
  });

  test("records when the run and each node started and finished", async () => {
    const { runWorkflow } = setUp();
    const saved = workflow([trigger, notify], [{ from: "trigger", to: "notify" }]);

    const result = await runWorkflow.execute(saved, PR);

    assert.ok(result.ran);
    const [first, second] = result.run.nodes;
    assert.ok(first && second);
    assert.ok(result.run.startedAt <= first.startedAt);
    assert.ok(second.startedAt < second.finishedAt);
    assert.ok(second.finishedAt <= result.run.finishedAt);
  });
});
