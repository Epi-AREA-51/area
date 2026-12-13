import "reflect-metadata";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { AppModule } from "./app.module.ts";
import { configureApp } from "./configure-app.ts";
import { renderOpenApiDocument } from "./openapi-document.ts";
import { ErrorResponse } from "./shared/contract/index.ts";

interface OpenApiDocument {
  paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
  components: { schemas: Record<string, unknown> };
}

describe("application", () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    app = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await app.listen(0, "127.0.0.1");
    url = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  test("GET /health answers ok", async () => {
    const response = await fetch(`${url}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  test("GET /docs serves the browsable interface", async () => {
    const response = await fetch(`${url}/docs`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
  });

  test("GET /openapi.json documents /health with its success and error responses", async () => {
    const response = await fetch(`${url}/openapi.json`);
    expect(response.status).toBe(200);
    const document = (await response.json()) as OpenApiDocument;
    expect(Object.keys(document.paths)).toEqual(["/health"]);
    expect(Object.keys(document.paths["/health"]?.get?.responses ?? {})).toEqual(["200", "500"]);
    expect(Object.keys(document.components.schemas).toSorted()).toEqual([
      "ErrorResponse",
      "Health",
      "Issue",
    ]);
  });

  test("an unknown route answers a JSON ErrorResponse, not an HTML page", async () => {
    const response = await fetch(`${url}/nowhere`);
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(ErrorResponse.parse(await response.json())).toEqual({
      statusCode: 404,
      error: "Not Found",
      message: "Cannot GET /nowhere",
    });
  });
});

test("the committed openapi.json matches the code", async () => {
  const committed = await readFile(join(import.meta.dirname, "..", "openapi.json"), "utf8");
  expect(committed).toBe(await renderOpenApiDocument());
});
