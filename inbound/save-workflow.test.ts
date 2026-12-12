// SaveWorkflow use case (#21): a valid workflow is saved, an invalid one is
// never saved and its errors are returned (docs/data-model.md, "Saving a workflow").
// The test wires the in-memory adapter itself; production code in inbound/ never imports adapters/.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { SaveWorkflow } from "./save-workflow.ts";
import { InMemoryWorkflowRepository } from "../adapters/in-memory/in-memory-workflow-repository.ts";
import type { Node } from "../domain/types.ts";

function node(name: string): Node {
  return { name, type: "test.noop", params: {} };
}

describe("SaveWorkflow", () => {
  test("saves a valid workflow", async () => {
    const repository = new InMemoryWorkflowRepository();
    const saveWorkflow = new SaveWorkflow(repository);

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
    const saveWorkflow = new SaveWorkflow(repository);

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
});
