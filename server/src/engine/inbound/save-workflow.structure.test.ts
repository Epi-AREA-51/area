// The structure rules of a workflow (docs/data-model.md, "Structure rules"), checked on save with
// the real plugins.
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { plugins } from "../../plugins.ts";
import { InMemoryCredentialStore } from "../adapters/in-memory/in-memory-credential-store.ts";
import { InMemoryWorkflowRepository } from "../adapters/in-memory/in-memory-workflow-repository.ts";
import { NodeTypeRegistry } from "../adapters/registry/node-type-registry.ts";
import type { Branch, Link, Node } from "../domain/types.ts";
import { SaveWorkflow } from "./save-workflow.ts";

const trigger = (name = "trigger"): Node => ({ name, type: "github.pr_opened", params: { repository: "area/app" } });
const condition = (name = "check"): Node => ({
  name,
  type: "logic.condition",
  params: { value: "{{ trigger.base }}", operator: "equals", compare: "main" },
});
const action = (name: string, content = "Hello"): Node => ({ name, type: "discord.send_message", params: { content } });
const link = (from: string, to: string, branch?: Branch): Link => ({ from, to, ...(branch && { branch }) });

async function errorsOf(nodes: Node[], links: Link[]) {
  const registry = new NodeTypeRegistry(plugins(), () => ({
    http: () => Promise.reject(new Error("saving never calls a service")),
    logger: { info() {}, warn() {}, error() {} },
  }));
  const save = new SaveWorkflow(new InMemoryWorkflowRepository(), registry, registry, new InMemoryCredentialStore());
  const result = await save.execute({ ownerId: "ada", name: "structure", nodes, links });
  return result.ok ? [] : result.errors;
}

describe("SaveWorkflow: structure", () => {
  test("accepts a chain, and a condition with one or two branches", async () => {
    const one = [link("trigger", "check"), link("check", "a", "true")];

    assert.deepEqual(await errorsOf([trigger(), action("a"), action("b")], [link("trigger", "a"), link("a", "b")]), []);
    assert.deepEqual(await errorsOf([trigger(), condition(), action("a")], one), []);
    assert.deepEqual(
      await errorsOf([trigger(), condition(), action("a"), action("b")], [...one, link("check", "b", "false")]),
      [],
    );
  });

  test("needs exactly one trigger", async () => {
    assert.deepEqual(await errorsOf([action("a")], []), [{ code: "MISSING_TRIGGER", node: "a" }]);
    assert.deepEqual(await errorsOf([trigger(), trigger("second"), action("a")], [link("trigger", "a")]), [
      { code: "MULTIPLE_TRIGGERS", node: "second" },
    ]);
  });

  test("refuses a chain that splits, leaves a node alone or comes back to the trigger", async () => {
    const nodes = [trigger(), action("a"), action("b")];

    assert.deepEqual(await errorsOf(nodes, [link("trigger", "a"), link("trigger", "b")]), [{ code: "NOT_LINEAR", node: "trigger" }]);
    assert.deepEqual(await errorsOf(nodes, [link("trigger", "a")]), [{ code: "NOT_LINEAR", node: "b" }]);
    assert.deepEqual(await errorsOf(nodes, [link("trigger", "a"), link("a", "b"), link("b", "trigger")]), [
      { code: "NOT_LINEAR", node: "trigger" },
    ]);
  });

  test("refuses a second condition", async () => {
    const links = [link("trigger", "check"), link("check", "again", "true"), link("again", "a", "true")];

    assert.deepEqual(await errorsOf([trigger(), condition(), condition("again"), action("a")], links), [
      { code: "MULTIPLE_CONDITIONS", node: "again" },
    ]);
  });

  test("wants a branch on the links of a condition, and only there", async () => {
    assert.deepEqual(
      await errorsOf([trigger(), condition(), action("a")], [link("trigger", "check"), link("check", "a")]),
      [{ code: "INVALID_CONDITION_BRANCHES", node: "check" }],
    );
    assert.deepEqual(await errorsOf([trigger(), action("a")], [link("trigger", "a", "true")]), [
      { code: "BRANCH_OUTSIDE_CONDITION", node: "trigger" },
    ]);
  });

  test("refuses branches that meet again", async () => {
    const links = [
      link("trigger", "check"),
      link("check", "a", "true"),
      link("check", "b", "false"),
      link("a", "end"),
      link("b", "end"),
    ];

    assert.deepEqual(await errorsOf([trigger(), condition(), action("a"), action("b"), action("end")], links), [
      { code: "BRANCHES_MERGE", node: "end" },
    ]);
  });

  test("refuses a reference to the node itself or to a later one", async () => {
    const links = [link("trigger", "a"), link("a", "b")];

    assert.deepEqual(await errorsOf([trigger(), action("a", "{{ a.message_id }}"), action("b")], links), [
      { code: "SELF_REFERENCE", node: "a" },
    ]);
    assert.deepEqual(await errorsOf([trigger(), action("a", "{{ b.message_id }}"), action("b")], links), [
      { code: "FORWARD_REFERENCE", node: "a" },
    ]);
  });

  test("refuses a parameter the type does not declare", async () => {
    const extra: Node = { ...action("a"), params: { content: "Hello", color: "red" } };

    assert.deepEqual(await errorsOf([trigger(), extra], [link("trigger", "a")]), [
      { code: "UNKNOWN_PARAM", node: "a", param: "color" },
    ]);
  });
});
