// Invariants of the Workflow root (docs/data-model.md, "Workflow", "Node", "Link").
// Run with: pnpm --filter server test
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { Workflow } from "./workflow.ts";
import type { Node, NodeTypes } from "./types.ts";

function node(name: string): Node {
  return { name, type: "test.noop", params: {} };
}

describe("Workflow.validate", () => {
  test("a valid workflow has no errors", () => {
    const workflow = new Workflow({
      name: "PR opened to Discord and Gmail",
      nodes: [node("trigger"), node("notify_discord"), node("mail_reviewer")],
      links: [
        { from: "trigger", to: "notify_discord" },
        { from: "notify_discord", to: "mail_reviewer" },
      ],
    });

    assert.deepEqual(workflow.validate(), []);
  });

  test("two nodes never share a name", () => {
    const workflow = new Workflow({
      name: "duplicate name",
      nodes: [node("trigger"), node("notify"), node("notify")],
      links: [{ from: "trigger", to: "notify" }],
    });

    assert.deepEqual(workflow.validate(), [
      { code: "DUPLICATE_NODE_NAME", node: "notify" },
    ]);
  });

  test("a link never starts from a node that does not exist", () => {
    const workflow = new Workflow({
      name: "unknown source",
      nodes: [node("trigger"), node("notify")],
      links: [
        { from: "trigger", to: "notify" },
        { from: "ghost", to: "notify" },
      ],
    });

    assert.deepEqual(workflow.validate(), [
      { code: "LINK_TO_UNKNOWN_NODE", node: "ghost" },
    ]);
  });

  test("a link never points to a node that does not exist", () => {
    const workflow = new Workflow({
      name: "unknown target",
      nodes: [node("trigger"), node("notify")],
      links: [
        { from: "trigger", to: "notify" },
        { from: "notify", to: "ghost" },
      ],
    });

    assert.deepEqual(workflow.validate(), [
      { code: "LINK_TO_UNKNOWN_NODE", node: "ghost" },
    ]);
  });

  test("at most one link between two given nodes", () => {
    const workflow = new Workflow({
      name: "duplicate link",
      nodes: [node("trigger"), node("notify")],
      links: [
        { from: "trigger", to: "notify" },
        { from: "trigger", to: "notify" },
      ],
    });

    assert.deepEqual(workflow.validate(), [
      { code: "DUPLICATE_LINK", node: "trigger" },
    ]);
  });
});

describe("Workflow.checkReferences", () => {
  const types: NodeTypes = new Map([
    ["github.pr_opened", { kind: "trigger", params: ["repository"], publishes: ["title", "url"] }],
    ["discord.send_message", { kind: "action", params: ["content"], publishes: ["message_url"] }],
  ]);

  function trigger(): Node {
    return { name: "trigger", type: "github.pr_opened", params: { repository: "area" } };
  }

  function discord(content: string): Node {
    return { name: "notify_discord", type: "discord.send_message", params: { content } };
  }

  function workflowOf(...nodes: Node[]): Workflow {
    return new Workflow({ name: "references", nodes, links: [] });
  }

  test("references to declared keys of existing nodes are valid", () => {
    const workflow = workflowOf(trigger(), discord("PR {{ trigger.title }}: {{trigger.url}}"));

    assert.deepEqual(workflow.checkReferences(types), []);
  });

  test("a reference to a node that does not exist is rejected", () => {
    const workflow = workflowOf(trigger(), discord("{{ deleted_node.url }}"));

    assert.deepEqual(workflow.checkReferences(types), [
      { code: "UNDECLARED_REFERENCE", node: "notify_discord" },
    ]);
  });

  test("a reference to a key the node type does not publish is rejected", () => {
    const workflow = workflowOf(trigger(), discord("{{ trigger.author }}"));

    assert.deepEqual(workflow.checkReferences(types), [
      { code: "UNDECLARED_KEY", node: "notify_discord" },
    ]);
  });

  test("a malformed reference is rejected", () => {
    const workflow = workflowOf(trigger(), discord("{{ trigger.author.login }}"));

    assert.deepEqual(workflow.checkReferences(types), [
      { code: "INVALID_REFERENCE", node: "notify_discord" },
    ]);
  });

  test("a node whose type is not in the catalog is rejected", () => {
    const unknown: Node = { name: "notify_slack", type: "slack.send_message", params: {} };
    const workflow = workflowOf(trigger(), unknown);

    assert.deepEqual(workflow.checkReferences(types), [
      { code: "UNKNOWN_NODE_TYPE", node: "notify_slack" },
    ]);
  });
});

describe("Workflow.enabledAt", () => {
  const createdAt = new Date("2026-12-01T10:00:00.000Z");
  const later = new Date("2026-12-02T10:00:00.000Z");

  test("a disabled workflow has none; one created enabled was turned on when created", () => {
    assert.equal(new Workflow({ name: "off", nodes: [], links: [], createdAt }).enabledAt, undefined);
    assert.deepEqual(new Workflow({ name: "on", enabled: true, nodes: [], links: [], createdAt }).enabledAt, createdAt);
  });

  test("turning on sets it once; turning off clears it", () => {
    const off = new Workflow({ name: "w", nodes: [], links: [], createdAt });
    const on = off.withEnabled(true, later);
    assert.deepEqual(on.enabledAt, later);
    assert.deepEqual(on.withEnabled(true, new Date("2026-12-03T10:00:00.000Z")).enabledAt, later);
    assert.equal(on.withEnabled(false, later).enabledAt, undefined);
  });
});
