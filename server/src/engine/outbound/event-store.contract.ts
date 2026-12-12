// Contract of the EventStore port: what every adapter must guarantee.
// Not a test file itself: each adapter's test calls it (in memory today, PostgreSQL later),
// which shows the adapters are interchangeable.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { EventStore } from "./event-store.ts";
import type { TriggerEvent } from "../domain/trigger-event.ts";

const pr1ForWorkflow42: TriggerEvent = { eventId: "github-pr-1", workflowId: "42" };

export function eventStoreContract(adapterName: string, createStore: () => EventStore): void {
  describe(`${adapterName} respects the EventStore contract`, () => {
    test("an event seen for the first time is new", async () => {
      const store = createStore();

      assert.equal(await store.recordIfNew(pr1ForWorkflow42), true);
    });

    test("the same event seen again is not new", async () => {
      const store = createStore();
      await store.recordIfNew(pr1ForWorkflow42);

      assert.equal(await store.recordIfNew({ eventId: "github-pr-1", workflowId: "42" }), false);
    });

    test("another event for the same workflow is new", async () => {
      const store = createStore();
      await store.recordIfNew(pr1ForWorkflow42);

      assert.equal(await store.recordIfNew({ eventId: "github-pr-2", workflowId: "42" }), true);
    });

    test("the same event for another workflow is new", async () => {
      const store = createStore();
      await store.recordIfNew(pr1ForWorkflow42);

      assert.equal(await store.recordIfNew({ eventId: "github-pr-1", workflowId: "43" }), true);
    });

    test("two simultaneous records of the same event: exactly one is new", async () => {
      const store = createStore();

      const answers = await Promise.all([
        store.recordIfNew(pr1ForWorkflow42),
        store.recordIfNew(pr1ForWorkflow42),
      ]);

      assert.equal(answers.filter((isNew) => isNew).length, 1);
    });
  });
}
