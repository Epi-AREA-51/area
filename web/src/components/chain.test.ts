import { describe, expect, it } from "vitest";

import { ABOUT_FIXTURE } from "@/features/builder/lib/about.fixture";
import { catalogFromAbout, setCatalog } from "@/features/builder/lib/catalog";
import { emptyWorkflow, EXAMPLE_WORKFLOW } from "@/features/builder/lib/model";

import { chainOf } from "./chain";

setCatalog(catalogFromAbout(ABOUT_FIXTURE));

describe("chainOf", () => {
  it("splits after the condition, the true branch first", () => {
    const { steps, branches } = chainOf(EXAMPLE_WORKFLOW);

    expect(steps.map((step) => step.kind)).toEqual(["trigger", "condition"]);
    expect(branches.map((branch) => branch.map((step) => step.service))).toEqual([
      ["gmail"],
      ["discord"],
    ]);
  });

  it("draws nothing for a workflow without steps", () => {
    expect(chainOf(emptyWorkflow(""))).toEqual({ steps: [], branches: [] });
  });
});
