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

/** A step as about.json gives it, with only what these tests read. */
const step = (name: string, params: string[]) => ({
  name,
  description: "",
  descriptions: { fr: "", en: "" },
  params: params.map((param) => ({ name: param, secret: false })),
  publishes: [],
  credential: false,
});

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

  it("offers the hours and days of the weather steps, and leaves the city as a text", () => {
    const weather = {
      name: "weather",
      actions: [step("weather.rain_tomorrow", ["city", "time"])],
      reactions: [step("weather.get_forecast", ["city", "day"])],
      conditions: [],
    };
    setCatalog(
      catalogFromAbout({
        ...ABOUT_FIXTURE,
        server: { ...ABOUT_FIXTURE.server, services: [weather] },
      }),
    );

    const [city, time] = getNodeType("weather.rain_tomorrow")?.params ?? [];
    expect(city?.options).toBeUndefined();
    expect(time?.options).toHaveLength(24);
    expect(time?.options).toContain("18:00");
    expect(getNodeType("weather.get_forecast")?.params[1]?.options).toEqual(["today", "tomorrow"]);
  });

  it("knows only the steps of the last answer", () => {
    setCatalog([]);
    expect(getNodeType("github.pr_opened")).toBeUndefined();
    expect(catalogServices()).toEqual([]);
  });
});
