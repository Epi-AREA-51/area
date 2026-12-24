// The workflow routes over HTTP: each signed-in user sees and changes only their own workflows.
import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { definePlugin } from "@area/plugin-sdk";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { AppModule } from "../../../app.module.ts";
import { configureApp } from "../../../configure-app.ts";
import { ErrorResponse } from "../../../shared/contract/index.ts";

// A trigger with no parameter nor credential keeps these workflows short.
vi.mock("../../../plugins.ts", () => ({
  plugins: () => [
    definePlugin({
      service: "test",
      nodeTypes: [
        {
          key: "test.tick",
          kind: "trigger",
          params: [],
          publishes: [],
          description: { fr: "Tic", en: "Tick" },
          poll: async () => [],
          execute: async () => ({ outputs: {} }),
        },
      ],
    }),
    definePlugin({
      service: "discord",
      nodeTypes: [
        {
          key: "discord.send_message",
          kind: "action",
          params: [],
          publishes: [],
          credential: true,
          description: { fr: "Envoie", en: "Sends" },
          execute: async () => ({ outputs: {} }),
        },
      ],
    }),
  ],
}));

const PUBLIC_URL = "http://localhost:8081";
const ENV = { AUTH_PUBLIC_URL: PUBLIC_URL, DATABASE_URL: undefined };
const WORKFLOW = { name: "Tick", nodes: [{ name: "tick", type: "test.tick", params: {} }], links: [] };
const TO_DISCORD = {
  name: "Tick to Discord",
  nodes: [
    { name: "tick", type: "test.tick", params: {} },
    { name: "notify", type: "discord.send_message", params: {} },
  ],
  links: [{ from: "tick", to: "notify" }],
};
const WEBHOOK = "https://discord.com/api/webhooks/123456789/abc_DEF-123";
const NOT_CONNECTED = {
  statusCode: 400,
  issues: [
    {
      path: "nodes[1]",
      code: "SERVICE_NOT_CONNECTED",
      message: 'Connect discord on the Services page before turning the workflow on: "notify" uses it',
    },
  ],
};

describe("Workflows over HTTP (in memory)", () => {
  let app: INestApplication;
  let url: string;
  let ada: string;
  let grace: string;
  const previous: Record<string, string | undefined> = {};

  async function call(cookie: string | undefined, path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("origin", PUBLIC_URL);
    if (init.body !== undefined) headers.set("content-type", "application/json");
    if (cookie !== undefined) headers.set("cookie", cookie);
    return fetch(`${url}${path}`, { ...init, headers });
  }

  async function signUp(email: string): Promise<string> {
    const response = await call(undefined, "/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({ name: "Ada", email, password: "correct horse battery" }),
    });
    expect(response.status).toBe(200);
    return response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  }

  async function create(cookie: string, name: string): Promise<string> {
    const response = await call(cookie, "/workflows", {
      method: "POST",
      body: JSON.stringify({ ...WORKFLOW, name }),
    });
    expect(response.status).toBe(201);
    return ((await response.json()) as { id: string }).id;
  }

  async function names(cookie: string): Promise<string[]> {
    const response = await call(cookie, "/workflows");
    expect(response.status).toBe(200);
    return ((await response.json()) as { items: { name: string }[] }).items.map((item) => item.name);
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
    ada = await signUp("ada@example.com");
    grace = await signUp("grace@example.com");
  });

  afterAll(async () => {
    await app.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  test("refuses every route without a session, with a JSON ErrorResponse", async () => {
    const routes: [string, RequestInit][] = [
      ["/workflows", {}],
      ["/workflows", { method: "POST", body: JSON.stringify(WORKFLOW) }],
      ["/workflows/00000000-0000-4000-8000-000000000001", {}],
      ["/workflows/00000000-0000-4000-8000-000000000001", { method: "PUT", body: JSON.stringify(WORKFLOW) }],
      ["/workflows/00000000-0000-4000-8000-000000000001", { method: "PATCH", body: '{"enabled":true}' }],
      ["/workflows/00000000-0000-4000-8000-000000000001", { method: "DELETE" }],
    ];
    for (const [path, init] of routes) {
      const response = await call(undefined, path, init);
      expect(response.status).toBe(401);
      expect(ErrorResponse.parse(await response.json())).toMatchObject({ statusCode: 401 });
    }
  });

  test("lists only the signed-in user's workflows", async () => {
    await create(ada, "Ada's first");
    await create(grace, "Grace's first");
    await create(ada, "Ada's second");

    expect(await names(ada)).toEqual(["Ada's first", "Ada's second"]);
    expect(await names(grace)).toEqual(["Grace's first"]);
  });

  test("answers 404 for another user's workflow, and leaves it untouched", async () => {
    const id = await create(ada, "Ada's private");

    expect((await call(grace, `/workflows/${id}`)).status).toBe(404);
    const patch = await call(grace, `/workflows/${id}`, { method: "PATCH", body: '{"enabled":true}' });
    expect(patch.status).toBe(404);
    expect((await call(grace, `/workflows/${id}`, { method: "DELETE" })).status).toBe(404);

    const mine = await call(ada, `/workflows/${id}`);
    expect(mine.status).toBe(200);
    expect(await mine.json()).toMatchObject({ name: "Ada's private", enabled: false });

    expect((await call(ada, `/workflows/${id}`, { method: "PATCH", body: '{"enabled":true}' })).status).toBe(200);
    expect((await call(ada, `/workflows/${id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(ada, `/workflows/${id}`)).status).toBe(404);
  });

  test("turns a workflow on only once the services it uses are connected", async () => {
    const owner = await signUp("ken@example.com");
    const created = await call(owner, "/workflows", { method: "POST", body: JSON.stringify(TO_DISCORD) });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };

    const refused = await call(owner, `/workflows/${id}`, { method: "PATCH", body: '{"enabled":true}' });
    expect(refused.status).toBe(400);
    expect(ErrorResponse.parse(await refused.json())).toMatchObject(NOT_CONNECTED);
    expect(await (await call(owner, `/workflows/${id}`)).json()).toMatchObject({ enabled: false });

    const connect = await call(owner, "/connections/discord", { method: "PUT", body: JSON.stringify({ webhookUrl: WEBHOOK }) });
    expect(connect.status).toBe(200);
    const enabled = await call(owner, `/workflows/${id}`, { method: "PATCH", body: '{"enabled":true}' });
    expect(enabled.status).toBe(200);
    expect(await enabled.json()).toMatchObject({ enabled: true });

    expect((await call(owner, "/connections/discord", { method: "DELETE" })).status).toBe(204);
    const disabled = await call(owner, `/workflows/${id}`, { method: "PATCH", body: '{"enabled":false}' });
    expect(disabled.status).toBe(200);
    expect(await disabled.json()).toMatchObject({ enabled: false });
  });

  test("never saves a workflow turned on while the services it uses are not connected", async () => {
    const owner = await signUp("margaret@example.com");

    const refused = await call(owner, "/workflows", { method: "POST", body: JSON.stringify({ ...TO_DISCORD, enabled: true }) });

    expect(refused.status).toBe(400);
    expect(ErrorResponse.parse(await refused.json())).toMatchObject(NOT_CONNECTED);
    expect(await names(owner)).toEqual([]);
  });

  test("edits the name, nodes and links of a workflow, and keeps its id and state", async () => {
    const owner = await signUp("hedy@example.com");
    const id = await create(owner, "Before");

    const edited = await call(owner, `/workflows/${id}`, { method: "PUT", body: JSON.stringify({ ...WORKFLOW, name: "After" }) });

    expect(edited.status).toBe(200);
    expect(await edited.json()).toMatchObject({ id, name: "After", enabled: false });
    expect(await names(owner)).toEqual(["After"]);
  });

  test("refuses an invalid edit or one that changes the state, and leaves the workflow untouched", async () => {
    const owner = await signUp("joan@example.com");
    const id = await create(owner, "Untouched");

    const invalid = await call(owner, `/workflows/${id}`, {
      method: "PUT",
      body: JSON.stringify({ ...WORKFLOW, nodes: [...WORKFLOW.nodes, ...WORKFLOW.nodes] }),
    });
    expect(invalid.status).toBe(400);
    expect(ErrorResponse.parse(await invalid.json()).issues?.map((issue) => issue.code)).toContain("DUPLICATE_NODE_NAME");

    const withState = await call(owner, `/workflows/${id}`, { method: "PUT", body: JSON.stringify({ ...WORKFLOW, enabled: true }) });
    expect(withState.status).toBe(400);

    expect(await (await call(owner, `/workflows/${id}`)).json()).toMatchObject({ name: "Untouched", enabled: false });
  });

  test("answers 404 when editing another user's workflow", async () => {
    const owner = await signUp("ida@example.com");
    const other = await signUp("radia@example.com");
    const id = await create(owner, "Mine");

    const edited = await call(other, `/workflows/${id}`, { method: "PUT", body: JSON.stringify({ ...WORKFLOW, name: "Theirs" }) });

    expect(edited.status).toBe(404);
    expect(await names(owner)).toEqual(["Mine"]);
  });

  test("refuses to add a service not connected to an enabled workflow, which stays on as it was", async () => {
    const owner = await signUp("frances@example.com");
    const id = await create(owner, "Enabled");
    expect((await call(owner, `/workflows/${id}`, { method: "PATCH", body: '{"enabled":true}' })).status).toBe(200);

    const refused = await call(owner, `/workflows/${id}`, { method: "PUT", body: JSON.stringify(TO_DISCORD) });

    expect(refused.status).toBe(400);
    expect(ErrorResponse.parse(await refused.json())).toMatchObject(NOT_CONNECTED);
    expect(await (await call(owner, `/workflows/${id}`)).json()).toMatchObject({ name: "Enabled", enabled: true });
  });
});
