import { describe, expect, it } from "vitest";

import { ABOUT_FIXTURE } from "./about.fixture";
import {
  catalogFromAbout,
  catalogServices,
  CONDITION_OPERATORS,
  getNodeType,
  nodeTypesOfKinds,
  setCatalog,
} from "./catalog";

describe("catalogue from about.json", () => {
  it("turns the actions into triggers and keeps the server's order", () => {
    setCatalog(catalogFromAbout(ABOUT_FIXTURE));

    expect(catalogServices()).toEqual(["discord", "github", "gmail", "logic"]);
    expect(nodeTypesOfKinds(["trigger"]).map((def) => def.type)).toEqual(["github.pr_opened"]);
    expect(nodeTypesOfKinds(["reaction"]).map((def) => def.type)).toEqual([
      "discord.send_message",
      "gmail.send_email",
    ]);
    expect(getNodeType("github.pr_opened")).toMatchObject({
      service: "github",
      kind: "trigger",
      credential: true,
      publishes: ["title", "url", "author", "base", "number"],
      params: [{ name: "repository", required: true, secret: false }],
    });
  });

  it("adds the operators of the condition, which about.json cannot give", () => {
    setCatalog(catalogFromAbout(ABOUT_FIXTURE));

    const operator = getNodeType("logic.condition")?.params.find(({ name }) => name === "operator");
    expect(operator?.options).toEqual(CONDITION_OPERATORS);
  });

  it("knows only the steps of the last answer", () => {
    setCatalog([]);
    expect(getNodeType("github.pr_opened")).toBeUndefined();
    expect(catalogServices()).toEqual([]);
  });
});
