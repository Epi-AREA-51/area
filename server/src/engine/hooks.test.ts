// The hooks through the whole application, with no client open: a user connects Discord, saves and
// turns on a workflow over HTTP; a round of the worker then finds the trigger's new occurrence and
// sends the message with the user's webhook. Test plugins stand for GitHub and Discord.
import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { definePlugin } from "@area/plugin-sdk";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { AppModule } from "../app.module.ts";
import { configureApp } from "../configure-app.ts";
import { PollTriggers } from "./inbound/poll-triggers.ts";

const sent = vi.hoisted(() => [] as { content: string | undefined; webhook: string | undefined }[]);
const since = vi.hoisted(() => [] as Date[]);

vi.mock("../plugins.ts", () => ({
  plugins: () => [
    definePlugin({
      service: "github",
      nodeTypes: [
        {
          key: "github.pr_opened",
          kind: "trigger",
          params: ["repository"],
          publishes: ["title"],
          description: { fr: "PR ouverte", en: "PR opened" },
          poll: async (_ctx, _params, from) => {
            since.push(from);
            return [{ eventId: "pr-1", data: { title: "Fix login" } }];
          },
          execute: async (ctx) => ({ outputs: { title: ctx.event["title"] ?? "" } }),
        },
      ],
    }),
    definePlugin({
      service: "discord",
      nodeTypes: [
        {
          key: "discord.send_message",
          kind: "action",
          params: ["content"],
          publishes: [],
          credential: true,
          description: { fr: "Envoie", en: "Sends" },
          execute: async (ctx, params) => {
            sent.push({ content: params["content"], webhook: ctx.credential });
            return { outputs: {} };
          },
        },
      ],
    }),
  ],
}));

const PUBLIC_URL = "http://localhost:8081";
const WEBHOOK = "https://discord.com/api/webhooks/123456789/abc_DEF-123";
const ENV = { AUTH_PUBLIC_URL: PUBLIC_URL, DATABASE_URL: undefined, TRIGGER_POLL_SECONDS: "0" };

describe("Hooks through the application (in memory)", () => {
  let app: INestApplication;
  let url: string;
  let cookie = "";
  const previous: Record<string, string | undefined> = {};

  async function call(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("origin", PUBLIC_URL);
    headers.set("cookie", cookie);
    if (init.body !== undefined) headers.set("content-type", "application/json");
    return fetch(`${url}${path}`, { ...init, headers });
  }

  beforeAll(async () => {
    for (const [key, value] of Object.entries(ENV)) {
      previous[key] = process.env[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    app = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await app.listen(0, "127.0.0.1");
    url = await app.getUrl();
    const signUp = await call("/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({ name: "Ada", email: "ada@example.com", password: "correct horse battery" }),
    });
    cookie = signUp.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  });

  afterAll(async () => {
    await app.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  test("a round of the worker runs the enabled workflow once, with the user's webhook", async () => {
    expect((await call("/connections/discord", { method: "PUT", body: JSON.stringify({ webhookUrl: WEBHOOK }) })).status).toBe(200);
    const created = await call("/workflows", {
      method: "POST",
      body: JSON.stringify({
        name: "PR to Discord",
        nodes: [
          { name: "trigger", type: "github.pr_opened", params: { repository: "ada/app" } },
          { name: "notify", type: "discord.send_message", params: { content: "New PR: {{ trigger.title }}" } },
        ],
        links: [{ from: "trigger", to: "notify" }],
      }),
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    const hooks = app.get(PollTriggers);

    expect(await hooks.execute()).toEqual({ polled: 0, runs: [], problems: [] });

    const before = new Date();
    expect((await call(`/workflows/${id}`, { method: "PATCH", body: '{"enabled":true}' })).status).toBe(200);
    const first = await hooks.execute();
    const second = await hooks.execute();

    expect(first.runs.map((run) => [run.workflowId, run.status])).toEqual([[id, "success"]]);
    expect(second.runs).toEqual([]);
    expect(sent).toEqual([{ content: "New PR: Fix login", webhook: WEBHOOK }]);
    expect(since[0]?.getTime()).toBeGreaterThanOrEqual(before.getTime() - 1000);
  });
});
