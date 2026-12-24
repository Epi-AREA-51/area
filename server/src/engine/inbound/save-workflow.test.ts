// never saved and its errors are returned (docs/data-model.md, "Saving a workflow").
// The test wires the in-memory adapter itself; production code in inbound/ never imports adapters/.
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { SaveWorkflow } from "./save-workflow.ts";
import { InMemoryWorkflowRepository } from "../adapters/in-memory/in-memory-workflow-repository.ts";
import { InMemoryNodeTypeCatalog } from "../adapters/in-memory/in-memory-node-type-catalog.ts";
import { NodeTypeRegistry } from "../adapters/registry/node-type-registry.ts";
import type { Node } from "../domain/types.ts";
import { plugins } from "../../plugins.ts";

function node(name: string): Node {
  return { name, type: "test.noop", params: {} };
}

function catalog(): InMemoryNodeTypeCatalog {
  return new InMemoryNodeTypeCatalog({
    "test.noop": [],
    "github.pr_opened": ["title", "url"],
    "discord.send_message": ["message_url"],
  });
}

describe("SaveWorkflow", () => {
  test("saves a valid workflow", async () => {
    const repository = new InMemoryWorkflowRepository();
    const saveWorkflow = new SaveWorkflow(repository, catalog());

    const result = await saveWorkflow.execute({
      name: "PR opened to Discord",
      nodes: [node("trigger"), node("notify_discord")],
      links: [{ from: "trigger", to: "notify_discord" }],
    });

    assert.deepEqual(result, { ok: true });
    assert.equal(repository.all().length, 1);
    assert.equal(repository.all()[0]?.name, "PR opened to Discord");
  });

  test("never saves an invalid workflow and returns its errors", async () => {
    const repository = new InMemoryWorkflowRepository();
    const saveWorkflow = new SaveWorkflow(repository, catalog());

    const result = await saveWorkflow.execute({
      name: "duplicate name",
      nodes: [node("trigger"), node("notify"), node("notify")],
      links: [{ from: "trigger", to: "notify" }],
    });

    assert.deepEqual(result, {
      ok: false,
      errors: [{ code: "DUPLICATE_NODE_NAME", node: "notify" }],
    });
    assert.deepEqual(repository.all(), []);
  });

  test("never saves a workflow referring to an undeclared key", async () => {
    const repository = new InMemoryWorkflowRepository();
    const saveWorkflow = new SaveWorkflow(repository, catalog());

    const result = await saveWorkflow.execute({
      name: "undeclared key",
      nodes: [
        { name: "trigger", type: "github.pr_opened", params: { repository: "area" } },
        { name: "notify_discord", type: "discord.send_message", params: { content: "{{ trigger.author }}" } },
      ],
      links: [{ from: "trigger", to: "notify_discord" }],
    });

    assert.deepEqual(result, {
      ok: false,
      errors: [{ code: "UNDECLARED_KEY", node: "notify_discord" }],
    });
    assert.deepEqual(repository.all(), []);
  });

  test("never saves a workflow using a node type missing from the catalog", async () => {
    const repository = new InMemoryWorkflowRepository();
    const saveWorkflow = new SaveWorkflow(repository, catalog());

    const result = await saveWorkflow.execute({
      name: "unknown type",
      nodes: [{ name: "trigger", type: "slack.message_posted", params: {} }],
      links: [],
    });

    assert.deepEqual(result, {
      ok: false,
      errors: [{ code: "UNKNOWN_NODE_TYPE", node: "trigger" }],
    });
    assert.deepEqual(repository.all(), []);
  });
});

describe("SaveWorkflow: parameter values", () => {
  async function errorsOf(params: { repository?: string; operator?: string; subject?: string }) {
    const repository = new InMemoryWorkflowRepository();
    const registry = new NodeTypeRegistry(plugins(), () => ({
      http: () => Promise.reject(new Error("saving never calls a service")),
      logger: { info() {}, warn() {}, error() {} },
    }));
    const result = await new SaveWorkflow(repository, registry).execute({
      ownerId: "ada",
      name: "values",
      nodes: [
        { name: "trigger", type: "github.pr_opened", params: { repository: params.repository ?? "area/app" } },
        {
          name: "check",
          type: "logic.condition",
          params: { value: "{{ trigger.base }}", operator: params.operator ?? "equals", compare: "main" },
        },
        {
          name: "mail",
          type: "gmail.send_email",
          params: { to: "ada@example.com", subject: params.subject ?? "New PR", body: "{{ trigger.url }}" },
        },
      ],
      links: [
        { from: "trigger", to: "check" },
        { from: "check", to: "mail", branch: "true" },
      ],
    });
    assert.equal(repository.all().length, result.ok ? 1 : 0);
    return result.ok ? [] : result.errors;
  }

  test("saves valid values", async () => {
    assert.deepEqual(await errorsOf({}), []);
  });

  test("refuses each invalid value, naming the node and the parameter", async () => {
    assert.deepEqual(await errorsOf({ repository: "not a repo", operator: "bogus", subject: "a\nb" }), [
      { code: "INVALID_PARAM", node: "trigger", param: "repository" },
      { code: "INVALID_PARAM", node: "check", param: "operator" },
      { code: "INVALID_PARAM", node: "mail", param: "subject" },
    ]);
  });

  test("refuses a blank value once, as a missing one", async () => {
    for (const blank of ["", "  "]) {
      assert.deepEqual(await errorsOf({ repository: blank }), [
        { code: "MISSING_PARAM", node: "trigger", param: "repository" },
      ]);
    }
  });

  test("accepts a reference, whose value is only known at runtime", async () => {
    assert.deepEqual(await errorsOf({ operator: "{{ trigger.base }}", subject: "PR\n{{ trigger.title }}" }), []);
  });
});
