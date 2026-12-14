// GET /about.json over HTTP (#41): the catalogue comes from the plugins the server loaded.
import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { AppModule } from "../../../app.module.ts";
import { configureApp } from "../../../configure-app.ts";
import { plugins } from "../../../plugins.ts";
import { About } from "./about.schemas.ts";

describe("GET /about.json", () => {
  let app: INestApplication;
  let url: string;
  const previous = process.env["DATABASE_URL"];

  beforeAll(async () => {
    delete process.env["DATABASE_URL"];
    app = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await app.listen(0, "127.0.0.1");
    url = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
    if (previous !== undefined) process.env["DATABASE_URL"] = previous;
  });

  test("answers without a session, with the caller's address and the server's time", async () => {
    const before = Math.floor(Date.now() / 1000);
    const response = await fetch(`${url}/about.json`);
    expect(response.status).toBe(200);
    const about = About.parse(await response.json());

    expect(about.client.host).toMatch(/127\.0\.0\.1/);
    expect(about.server.current_time).toBeGreaterThanOrEqual(before);
    expect(about.server.current_time).toBeLessThanOrEqual(Math.ceil(Date.now() / 1000));
  });

  test("lists every node type of every loaded plugin, once, under its service and its kind", async () => {
    const about = About.parse(await (await fetch(`${url}/about.json`)).json());
    const listed = about.server.services.flatMap((service) =>
      [...service.actions, ...service.reactions, ...service.conditions].map((nodeType) => nodeType.name),
    );
    const loaded = plugins().flatMap((plugin) => plugin.nodeTypes.map((nodeType) => nodeType.key));

    expect(listed.toSorted()).toEqual(loaded.toSorted());
    expect(about.server.services.map((service) => service.name)).toEqual(
      [...new Set(plugins().map((plugin) => plugin.service))].toSorted(),
    );
  });

  test("describes a node type with its parameters, secrets, published keys and connection", async () => {
    const about = About.parse(await (await fetch(`${url}/about.json`)).json());
    const logic = about.server.services.find((service) => service.name === "logic");
    const discord = about.server.services.find((service) => service.name === "discord");

    expect(logic?.conditions).toEqual([
      {
        name: "logic.condition",
        description: "Compares two texts and picks the true or the false branch",
        descriptions: {
          fr: "Compare deux textes et choisit la branche vraie ou fausse",
          en: "Compares two texts and picks the true or the false branch",
        },
        params: [
          { name: "value", secret: false },
          { name: "operator", secret: false },
          { name: "compare", secret: false },
        ],
        publishes: ["result"],
        credential: false,
      },
    ]);
    const send = discord?.reactions.find((nodeType) => nodeType.name === "discord.send_message");
    expect(send?.params.filter((param) => param.secret).map((param) => param.name)).toEqual(
      plugins()
        .flatMap((plugin) => plugin.nodeTypes)
        .find((nodeType) => nodeType.key === "discord.send_message")?.secretParams ?? [],
    );
  });
});
