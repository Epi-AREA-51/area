// Invariants of the Workflow root (docs/data-model.md, "Workflow", "Node", "Link").
// Run with: node --test "domain/**/*.test.ts"
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Workflow } from "./workflow.ts";
import type { Node } from "./types.ts";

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
