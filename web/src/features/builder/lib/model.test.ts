import { describe, expect, it } from "vitest";

import { ABOUT_FIXTURE } from "./about.fixture";
import { catalogFromAbout, getNodeType, setCatalog, type NodeTypeDef } from "./catalog";
import { layoutWorkflow } from "./layout";
import {
  addNode,
  addTrigger,
  allowedKinds,
  availableValues,
  checkNodeName,
  emptyWorkflow,
  EXAMPLE_WORKFLOW,
  openSlots,
  removeNode,
  renameNode,
  validate,
  type Workflow,
  type WorkflowNode,
} from "./model";

setCatalog(catalogFromAbout(ABOUT_FIXTURE));

function def(type: string): NodeTypeDef {
  const found = getNodeType(type);
  if (!found) throw new Error(`unknown type ${type}`);
  return found;
}

const PR = def("github.pr_opened");
const DISCORD = def("discord.send_message");
const EMAIL = def("gmail.send_email");
const CONDITION = def("logic.condition");

/** trigger -> send_message */
function chain(): Workflow {
  const start = addTrigger(emptyWorkflow("test"), PR);
  return addNode(start, { after: "trigger" }, DISCORD).workflow;
}

describe("adding nodes", () => {
  it("starts with a trigger only", () => {
    const workflow = emptyWorkflow("test");
    expect(allowedKinds(workflow)).toEqual(["trigger"]);
    expect(addTrigger(workflow, DISCORD)).toBe(workflow);
    expect(addTrigger(workflow, PR).nodes).toEqual([
      { name: "trigger", type: PR.type, params: { repository: "" } },
    ]);
  });

  it("appends at the end of the chain with a unique name", () => {
    const first = chain();
    const { workflow, name } = addNode(first, { after: "send_message" }, DISCORD);

    expect(name).toBe("send_message_2");
    expect(workflow.links).toEqual([
      { from: "trigger", to: "send_message" },
      { from: "send_message", to: "send_message_2" },
    ]);
  });

  it("inserts between two nodes", () => {
    const { workflow } = addNode(chain(), { after: "trigger" }, EMAIL);

    expect(workflow.links).toEqual([
      { from: "trigger", to: "send_email" },
      { from: "send_email", to: "send_message" },
    ]);
  });

  it("puts the rest of the chain in the true branch of an inserted condition", () => {
    const { workflow } = addNode(chain(), { after: "trigger" }, CONDITION);

    expect(workflow.links).toEqual([
      { from: "trigger", to: "condition" },
      { from: "condition", to: "send_message", branch: "true" },
    ]);
    expect(openSlots(workflow)).toHaveLength(2);
    expect(openSlots(workflow)).toEqual(
      expect.arrayContaining([{ after: "condition", branch: "false" }, { after: "send_message" }]),
    );
  });

  it("allows a single condition", () => {
    const { workflow } = addNode(chain(), { after: "send_message" }, CONDITION);

    expect(allowedKinds(workflow, { after: "condition", branch: "true" })).toEqual(["reaction"]);
    expect(addNode(workflow, { after: "condition", branch: "true" }, CONDITION).workflow).toBe(
      workflow,
    );
  });
});

describe("removing nodes", () => {
  it("joins the parent to the child", () => {
    const { workflow } = addNode(chain(), { after: "trigger" }, EMAIL);
    const result = removeNode(workflow, "send_email");

    expect(result.ok && result.workflow.links).toEqual([{ from: "trigger", to: "send_message" }]);
  });

  it("keeps the trigger while other nodes depend on it", () => {
    expect(removeNode(chain(), "trigger")).toEqual({ ok: false, reason: "isTrigger" });
  });

  it("refuses to remove a condition with two branches", () => {
    expect(removeNode(EXAMPLE_WORKFLOW, "is_bot")).toEqual({
      ok: false,
      reason: "conditionHasTwoBranches",
    });
  });

  it("replaces a condition by its remaining branch", () => {
    const withoutEmail = removeNode(EXAMPLE_WORKFLOW, "send_email");
    if (!withoutEmail.ok) throw new Error("send_email should be removable");
    const result = removeNode(withoutEmail.workflow, "is_bot");

    expect(result.ok && result.workflow.links).toEqual([{ from: "trigger", to: "send_message" }]);
  });
});

describe("renaming nodes", () => {
  it("renames the links and the references", () => {
    const workflow = renameNode(EXAMPLE_WORKFLOW, "trigger", "pr");

    expect(workflow.links[0]).toEqual({ from: "pr", to: "is_bot" });
    expect(workflow.nodes.find((node) => node.name === "send_message")?.params.content).toBe(
      "New PR by {{pr.author}}: {{pr.url}}",
    );
    expect(validate(workflow)).toEqual([]);
  });

  it("rejects invalid and taken names", () => {
    expect(checkNodeName(EXAMPLE_WORKFLOW, "trigger", "my trigger")).toBe("invalid");
    expect(checkNodeName(EXAMPLE_WORKFLOW, "trigger", "{{x}}")).toBe("invalid");
    expect(checkNodeName(EXAMPLE_WORKFLOW, "trigger", "is_bot")).toBe("taken");
    expect(checkNodeName(EXAMPLE_WORKFLOW, "trigger", "trigger")).toBeNull();
  });
});

describe("available values", () => {
  it("lists the keys of the previous nodes only", () => {
    expect(
      availableValues(EXAMPLE_WORKFLOW, "send_message").map(
        (value) => `${value.node}.${value.key}`,
      ),
    ).toEqual([
      "trigger.title",
      "trigger.url",
      "trigger.author",
      "trigger.base",
      "trigger.number",
      "is_bot.result",
    ]);
    expect(availableValues(EXAMPLE_WORKFLOW, "trigger")).toEqual([]);
  });
});

describe("validation", () => {
  it("asks for a workflow name", () => {
    expect(validate({ ...EXAMPLE_WORKFLOW, name: " " })).toEqual([{ code: "noName" }]);
  });

  it("accepts the example", () => {
    expect(validate(EXAMPLE_WORKFLOW)).toEqual([]);
  });

  it("accepts a condition with one branch, not with none", () => {
    const onlyOtherwise: Workflow = {
      ...EXAMPLE_WORKFLOW,
      nodes: EXAMPLE_WORKFLOW.nodes.filter((node) => node.name !== "send_email"),
      links: EXAMPLE_WORKFLOW.links.filter((link) => link.to !== "send_email"),
    };
    expect(validate(onlyOtherwise)).toEqual([]);

    const noBranch: Workflow = {
      ...EXAMPLE_WORKFLOW,
      nodes: [
        ...EXAMPLE_WORKFLOW.nodes.slice(0, 2),
        { ...EXAMPLE_WORKFLOW.nodes[2]!, name: "after" },
      ],
      links: [
        { from: "trigger", to: "after" },
        { from: "after", to: "is_bot" },
      ],
    };
    expect(validate(noBranch)).toContainEqual({ code: "emptyBranch", node: "is_bot" });
  });

  it("asks for a trigger, then a reaction", () => {
    expect(validate(emptyWorkflow("test"))).toEqual([{ code: "noTrigger" }]);
    const onlyTrigger = addTrigger(emptyWorkflow("test"), PR);
    expect(validate(onlyTrigger).map((issue) => issue.code)).toEqual([
      "noReaction",
      "requiredParam",
    ]);
  });

  it("reports references to unknown nodes, unknown keys and later nodes", () => {
    const base = chain();
    const workflow: Workflow = {
      ...base,
      nodes: base.nodes.map((node): WorkflowNode =>
        node.name === "trigger"
          ? { ...node, params: { repository: "{{send_message.message_url}}" } }
          : {
              ...node,
              params: { content: "{{ trigger.nope }} {{missing.url}} {{bad}}" },
            },
      ),
    };

    expect(validate(workflow)).toEqual([
      {
        code: "unknownReference",
        node: "trigger",
        param: "repository",
        detail: "{{send_message.message_url}}",
      },
      {
        code: "unknownReference",
        node: "send_message",
        param: "content",
        detail: "{{ trigger.nope }}",
      },
      {
        code: "unknownReference",
        node: "send_message",
        param: "content",
        detail: "{{missing.url}}",
      },
      { code: "invalidReference", node: "send_message", param: "content", detail: "{{bad}}" },
    ]);
  });
});

describe("layout", () => {
  it("draws the chain left to right and the branches above and below", () => {
    const positions = layoutWorkflow(EXAMPLE_WORKFLOW);

    expect(positions.get("trigger")).toEqual({ x: 0, y: 0 });
    expect(positions.get("is_bot")?.y).toBe(0);
    expect(positions.get("send_email")?.y).toBeLessThan(0);
    expect(positions.get("send_message")?.y).toBeGreaterThan(0);
  });
});
