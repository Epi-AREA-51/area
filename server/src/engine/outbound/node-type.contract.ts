// Contract of the NodeType port: what every connector adapter must guarantee.
// Each adapter's test calls it with a sample run (parameters and a fake fetch),
// so no test ever reaches a real third-party service.
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import type { NodeType, NodeTypeContext } from "./node-type.ts";

export type NodeTypeSample = {
  readonly params: Readonly<Record<string, string>>;
  readonly context: NodeTypeContext;
};

const SERVICE_DOT_ACTION = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/;
const FLAT_KEY = /^[a-z][a-z0-9_]*$/;

export function nodeTypeContract(
  adapterName: string,
  createNodeType: () => NodeType,
  createSample: () => NodeTypeSample,
): void {
  describe(`${adapterName} respects the NodeType contract`, () => {
    test("its key has the form service.action", () => {
      assert.match(createNodeType().key, SERVICE_DOT_ACTION);
    });

    test("its published keys are flat and unique", () => {
      const { publishes } = createNodeType();

      for (const key of publishes) {
        assert.match(key, FLAT_KEY);
      }
      assert.equal(new Set(publishes).size, publishes.length);
    });

    test("execute publishes exactly the keys it declares", async () => {
      const nodeType = createNodeType();
      const { params, context } = createSample();

      const published = await nodeType.execute(params, context);

      assert.deepEqual(Object.keys(published).toSorted(), [...nodeType.publishes].toSorted());
    });

    test("execute publishes only strings, numbers and booleans", async () => {
      const nodeType = createNodeType();
      const { params, context } = createSample();

      const published = await nodeType.execute(params, context);

      for (const value of Object.values(published)) {
        assert.ok(["string", "number", "boolean"].includes(typeof value), `unexpected ${typeof value}`);
      }
    });
  });
}
