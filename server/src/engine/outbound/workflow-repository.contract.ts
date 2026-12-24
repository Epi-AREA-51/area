// Contract of the WorkflowRepository port: what every adapter must guarantee.
// Not a test file itself: the in-memory and PostgreSQL tests both call it.
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { Workflow } from "../domain/workflow.ts";
import { InvalidCursorError } from "./page.ts";
import type { WorkflowRepository } from "./workflow-repository.ts";

const ADA = "user-ada";
const GRACE = "user-grace";

function workflow(ownerId: string, name: string, id?: string, enabled = false): Workflow {
  return new Workflow({
    ...(id === undefined ? {} : { id }),
    ownerId,
    name,
    enabled,
    nodes: [
      { name: "trigger", type: "github.pr_opened", params: { repository: "area/area" } },
      { name: "check", type: "logic.condition", params: { value: "{{ trigger.title }}", operator: "contains", compare: "fix" } },
      { name: "notify", type: "discord.send_message", params: { content: "New PR: {{ trigger.url }}" } },
    ],
    links: [
      { from: "trigger", to: "check" },
      { from: "check", to: "notify", branch: "true" },
    ],
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
  });
}

async function names(repository: WorkflowRepository, ownerId: string, limit = 50): Promise<string[]> {
  const found: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await repository.list(ownerId, cursor === undefined ? { limit } : { cursor, limit });
    found.push(...page.items.map((item) => item.name));
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return found;
}

export function workflowRepositoryContract(adapterName: string, createRepository: () => WorkflowRepository): void {
  describe(`${adapterName} respects the WorkflowRepository contract`, () => {
    test("gives back a saved workflow as it was, to its owner only", async () => {
      const repository = createRepository();
      const saved = workflow(ADA, "PR to Discord");
      await repository.save(saved);

      const found = await repository.get(ADA, saved.id);
      assert.deepEqual(found, saved);
      assert.equal(await repository.get(GRACE, saved.id), undefined);
      assert.equal(await repository.get(ADA, "00000000-0000-4000-8000-000000000000"), undefined);
    });

    test("lists the owner's workflows in the order they were saved, page by page", async () => {
      const repository = createRepository();
      for (const name of ["one", "two", "three", "four", "five"]) {
        await repository.save(workflow(ADA, name));
      }
      await repository.save(workflow(GRACE, "not Ada's"));

      const first = await repository.list(ADA, { limit: 2 });
      assert.deepEqual(first.items.map((item) => item.name), ["one", "two"]);
      assert.notEqual(first.nextCursor, null);
      assert.deepEqual(await names(repository, ADA, 2), ["one", "two", "three", "four", "five"]);
      assert.deepEqual(await names(repository, GRACE), ["not Ada's"]);
      assert.deepEqual(await repository.list("nobody", { limit: 2 }), { items: [], nextCursor: null });
    });

    test("ends with a null cursor when the last page is full", async () => {
      const repository = createRepository();
      await repository.save(workflow(ADA, "one"));
      await repository.save(workflow(ADA, "two"));

      assert.equal((await repository.list(ADA, { limit: 2 })).nextCursor, null);
    });

    test("refuses a cursor it did not give", async () => {
      const repository = createRepository();

      await assert.rejects(repository.list(ADA, { cursor: "not-a-cursor", limit: 2 }), InvalidCursorError);
    });

    test("saving again replaces the workflow, but never another user's", async () => {
      const repository = createRepository();
      const saved = workflow(ADA, "before");
      await repository.save(saved);

      await repository.save(workflow(ADA, "after", saved.id));
      await repository.save(workflow(GRACE, "taken", saved.id));

      assert.equal((await repository.get(ADA, saved.id))?.name, "after");
      assert.equal(await repository.get(GRACE, saved.id), undefined);
      assert.deepEqual(await names(repository, ADA), ["after"]);
    });

    test("enables and disables the owner's workflow only", async () => {
      const repository = createRepository();
      const saved = workflow(ADA, "PR to Discord");
      await repository.save(saved);

      assert.equal(await repository.setEnabled(GRACE, saved.id, true), undefined);
      assert.equal((await repository.get(ADA, saved.id))?.enabled, false);

      const enabled = await repository.setEnabled(ADA, saved.id, true);
      assert.equal(enabled?.enabled, true);
      assert.ok((enabled?.updatedAt ?? saved.updatedAt) > saved.updatedAt);
      assert.equal((await repository.get(ADA, saved.id))?.enabled, true);
      assert.equal(await repository.setEnabled(ADA, "00000000-0000-4000-8000-000000000000", true), undefined);
    });

    test("deletes the owner's workflow only", async () => {
      const repository = createRepository();
      const saved = workflow(ADA, "PR to Discord");
      await repository.save(saved);

      assert.equal(await repository.delete(GRACE, saved.id), false);
      assert.notEqual(await repository.get(ADA, saved.id), undefined);
      assert.equal(await repository.delete(ADA, saved.id), true);
      assert.equal(await repository.get(ADA, saved.id), undefined);
      assert.equal(await repository.delete(ADA, saved.id), false);
    });

    test("lists the enabled workflows of every owner, for the worker", async () => {
      const repository = createRepository();
      await repository.save(workflow(ADA, "Ada on", undefined, true));
      await repository.save(workflow(ADA, "Ada off"));
      await repository.save(workflow(GRACE, "Grace on", undefined, true));

      assert.deepEqual(
        (await repository.listEnabled()).map((item) => [item.ownerId, item.name]),
        [
          [ADA, "Ada on"],
          [GRACE, "Grace on"],
        ],
      );
    });

    test("remembers when a workflow was turned on, until it is turned off", async () => {
      const repository = createRepository();
      const saved = workflow(ADA, "PR to Discord");
      await repository.save(saved);
      assert.equal((await repository.get(ADA, saved.id))?.enabledAt, undefined);

      const enabled = await repository.setEnabled(ADA, saved.id, true);
      const enabledAt = enabled?.enabledAt;
      assert.ok(enabledAt instanceof Date);
      assert.deepEqual((await repository.get(ADA, saved.id))?.enabledAt, enabledAt);

      const again = await repository.setEnabled(ADA, saved.id, true);
      assert.deepEqual(again?.enabledAt, enabledAt);

      assert.equal((await repository.setEnabled(ADA, saved.id, false))?.enabledAt, undefined);
      assert.equal((await repository.get(ADA, saved.id))?.enabledAt, undefined);
    });

    test("keeps the date a workflow saved enabled was turned on", async () => {
      const repository = createRepository();
      const saved = workflow(ADA, "Saved on", undefined, true);
      await repository.save(saved);

      assert.deepEqual((await repository.get(ADA, saved.id))?.enabledAt, new Date("2026-12-01T10:00:00.000Z"));
    });
  });
}
