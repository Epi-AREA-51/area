// Invariants of the Workflow root (docs/data-model.md, "Workflow", "Node", "Link").
// Run with: node --test "server/src/engine/**/*.test.ts"
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Workflow } from "./workflow.ts";
import type { Node, PublishedKeys } from "./types.ts";

// Builds a node with only what these tests look at: its name.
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

// Published-key references (#24). The catalog is passed in as plain data:
// the domain never asks a port itself.
describe("Workflow.checkReferences", () => {
  const publishedKeys: PublishedKeys = new Map([
    ["github.pr_opened", ["title", "url"]],
    ["discord.send_message", ["message_url"]],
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

    assert.deepEqual(workflow.checkReferences(publishedKeys), []);
  });

  test("a reference to a node that does not exist is rejected", () => {
    const workflow = workflowOf(trigger(), discord("{{ deleted_node.url }}"));

    assert.deepEqual(workflow.checkReferences(publishedKeys), [
      { code: "UNDECLARED_REFERENCE", node: "notify_discord" },
    ]);
  });

  test("a reference to a key the node type does not publish is rejected", () => {
    const workflow = workflowOf(trigger(), discord("{{ trigger.author }}"));

    assert.deepEqual(workflow.checkReferences(publishedKeys), [
      { code: "UNDECLARED_KEY", node: "notify_discord" },
    ]);
  });

  test("a malformed reference is rejected", () => {
    const workflow = workflowOf(trigger(), discord("{{ trigger.author.login }}"));

    assert.deepEqual(workflow.checkReferences(publishedKeys), [
      { code: "INVALID_REFERENCE", node: "notify_discord" },
    ]);
  });

  test("a node whose type is not in the catalog is rejected", () => {
    const unknown: Node = { name: "notify_slack", type: "slack.send_message", params: {} };
    const workflow = workflowOf(trigger(), unknown);

    assert.deepEqual(workflow.checkReferences(publishedKeys), [
      { code: "UNKNOWN_NODE_TYPE", node: "notify_slack" },
    ]);
  });
});
