import "reflect-metadata";
import { type INestApplication, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { AppModule } from "../app.module.ts";
import { ContractModule } from "../shared/contract/index.ts";
import { CheckHealth, type DependencyProbe, type ProbeResult } from "./check-health.ts";
import { HealthController } from "./health.controller.ts";

const checkedAt = expect.stringMatching(/^\d{4}-.*Z$/);

describe("GET /health on the whole application, in memory and without OAuth clients", () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    for (const name of ["DATABASE_URL", "GITHUB_CLIENT_ID", "GOOGLE_CLIENT_ID", "TRIGGER_POLL_SECONDS"]) {
      vi.stubEnv(name, "");
    }
    app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(0, "127.0.0.1");
    url = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  test("lists every dependency, without a session", async () => {
    const response = await fetch(`${url}/health`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "ok",
      dependencies: [
        { name: "database", required: true, status: "disabled", checkedAt },
        { name: "hooks", required: true, status: "up", checkedAt },
        { name: "github", required: false, status: "disabled", checkedAt },
        { name: "google", required: false, status: "disabled", checkedAt },
      ],
    });
  });
});

describe("GET /health with a dependency down", () => {
  let app: INestApplication;
  let url: string;
  let database: ProbeResult;
  let github: ProbeResult;

  function probe(name: DependencyProbe["name"], required: boolean, result: () => ProbeResult): DependencyProbe {
    return { name, required, maxAgeMs: 0, run: async () => result() };
  }

  @Module({
    imports: [ContractModule],
    controllers: [HealthController],
    providers: [
      {
        provide: CheckHealth,
        useFactory: () =>
          new CheckHealth([probe("database", true, () => database), probe("github", false, () => github)], {
            log: () => {},
            warn: () => {},
          }),
      },
    ],
  })
  class ProbeModule {}

  beforeAll(async () => {
    app = await NestFactory.create(ProbeModule, { logger: false });
    await app.listen(0, "127.0.0.1");
    url = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  test("answers 503 and names the required dependency", async () => {
    database = { status: "down", reason: "UNREACHABLE" };
    github = { status: "up" };
    const response = await fetch(`${url}/health`);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      status: "error",
      dependencies: [
        { name: "database", required: true, status: "down", reason: "UNREACHABLE", checkedAt },
        { name: "github", required: false, status: "up", checkedAt },
      ],
    });
  });

  test("answers 200 and degraded when only an optional dependency is down", async () => {
    database = { status: "up" };
    github = { status: "down", reason: "TIMEOUT" };
    const response = await fetch(`${url}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "degraded" });
  });

  test("GET /health/live answers ok whatever the dependencies", async () => {
    database = { status: "down", reason: "UNREACHABLE" };
    const response = await fetch(`${url}/health/live`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});
