import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  Body,
  ConflictException,
  Controller,
  Get,
  type INestApplication,
  Logger,
  Module,
  NotFoundException,
  Post,
  type Type,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { ContractCheckError } from "./contract.check.ts";
import { Contract } from "./contract.decorator.ts";
import { ContractModule } from "./contract.module.ts";
import { ErrorResponse } from "./error.schemas.ts";

const Probe = z.object({ id: z.uuid(), name: z.string() });
type Probe = z.output<typeof Probe>;

const NewProbe = z.strictObject({
  name: z.string().min(1),
  tags: z.array(z.string()),
});
type NewProbe = z.output<typeof NewProbe>;

@Controller("probe")
class ProbeController {
  @Get("complete")
  @Contract({ summary: "Complete", status: 200, response: Probe, public: true })
  complete(): Probe {
    return { id: randomUUID(), name: "probe" };
  }

  @Get("missing-field")
  @Contract({ summary: "Missing field", status: 200, response: Probe, public: true })
  missingField(): Probe {
    return { id: randomUUID() } as Probe;
  }

  @Get("extra-field")
  @Contract({ summary: "Extra field", status: 200, response: Probe, public: true })
  extraField(): Probe {
    const probe = { id: randomUUID(), name: "probe", secret: "hidden" };
    return probe;
  }

  @Get("declared-error")
  @Contract({ summary: "Declared", status: 200, response: Probe, errors: [404], public: true })
  declaredError(): Probe {
    throw new NotFoundException("No such probe");
  }

  @Get("undeclared-error")
  @Contract({ summary: "Undeclared", status: 200, response: Probe, errors: [404], public: true })
  undeclaredError(): Probe {
    throw new ConflictException("Probe already exists");
  }

  @Get("crash")
  @Contract({ summary: "Crash", status: 200, response: Probe, public: true })
  crash(): Probe {
    throw new Error("Database unreachable");
  }

  @Post()
  @Contract({ summary: "Create", status: 201, response: Probe, errors: [400], public: true })
  create(@Body({ schema: NewProbe }) input: NewProbe): Probe {
    return { id: randomUUID(), name: input.name };
  }
}

@Controller("bare")
class BareController {
  @Get()
  bare(): string {
    return "no contract";
  }
}

@Controller("unguarded")
class UnguardedController {
  @Get()
  @Contract({ summary: "Protected without 401", status: 200, response: Probe, errors: [404] })
  get(): Probe {
    return { id: randomUUID(), name: "probe" };
  }
}

async function start(...controllers: Type[]): Promise<INestApplication> {
  @Module({ imports: [ContractModule], controllers })
  class ProbeModule {}

  const app = await NestFactory.create(ProbeModule, { logger: false, abortOnError: false });
  try {
    await app.listen(0, "127.0.0.1");
  } catch (error) {
    await app.close();
    throw error;
  }
  return app;
}

describe("startup check", () => {
  test("refuses to start when a route has no contract", async () => {
    const failure = start(ProbeController, BareController);
    await expect(failure).rejects.toThrow(ContractCheckError);
    await expect(failure).rejects.toThrow("BareController.bare has no @Contract");
  });

  test("refuses to start when a protected route does not declare 401", async () => {
    await expect(start(UnguardedController)).rejects.toThrow(
      "UnguardedController.get is protected but its contract does not declare 401",
    );
  });
});

describe("contract enforcement", () => {
  let app: INestApplication;
  let url: string;
  let logged: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    app = await start(ProbeController);
    url = await app.getUrl();
  });

  beforeEach(() => {
    logged = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    logged.mockRestore();
  });

  afterAll(async () => {
    await app.close();
  });

  function post(path: string, body: string): Promise<Response> {
    return fetch(`${url}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
  }

  test("lets a response that matches its contract through", async () => {
    const response = await fetch(`${url}/probe/complete`);
    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    expect(Probe.parse(body)).toEqual(body);
  });

  test("answers 500 when the response lacks a field, and logs why", async () => {
    const response = await fetch(`${url}/probe/missing-field`);
    expect(response.status).toBe(500);
    expect(ErrorResponse.parse(await response.json())).toEqual({
      statusCode: 500,
      error: "Internal Server Error",
      message: "Internal server error",
    });
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining(
        "GET /probe/missing-field failed: Response of GET /probe/missing-field breaks its contract",
      ),
      expect.any(String),
    );
  });

  test("removes fields the contract does not describe", async () => {
    const response = await fetch(`${url}/probe/extra-field`);
    expect(response.status).toBe(200);
    expect(Object.keys((await response.json()) as object).toSorted()).toEqual(["id", "name"]);
  });

  test("formats a declared error as an ErrorResponse", async () => {
    const response = await fetch(`${url}/probe/declared-error`);
    expect(response.status).toBe(404);
    expect(ErrorResponse.parse(await response.json())).toEqual({
      statusCode: 404,
      error: "Not Found",
      message: "No such probe",
    });
    expect(logged).not.toHaveBeenCalled();
  });

  test("turns an undeclared error status into a logged 500", async () => {
    const response = await fetch(`${url}/probe/undeclared-error`);
    expect(response.status).toBe(500);
    expect(ErrorResponse.parse(await response.json())).toEqual({
      statusCode: 500,
      error: "Internal Server Error",
      message: "Internal server error",
    });
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining(
        "GET /probe/undeclared-error answered 409, which its contract does not declare",
      ),
      expect.any(String),
    );
  });

  test("turns an unexpected exception into a logged 500 without leaking its message", async () => {
    const response = await fetch(`${url}/probe/crash`);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      statusCode: 500,
      error: "Internal Server Error",
      message: "Internal server error",
    });
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining("Database unreachable"),
      expect.any(String),
    );
  });

  test("never logs the query string, which may carry codes or tokens", async () => {
    await fetch(`${url}/probe/crash?code=secret-oauth-code`);
    expect(logged).toHaveBeenCalledWith(
      expect.stringContaining("GET /probe/crash failed"),
      expect.any(String),
    );
    expect(JSON.stringify(logged.mock.calls)).not.toContain("secret-oauth-code");
  });

  test("reports every invalid field of a request body as an issue", async () => {
    const response = await post("/probe", JSON.stringify({ name: "", tags: ["ok", 3], extra: true }));
    expect(response.status).toBe(400);
    expect(ErrorResponse.parse(await response.json())).toEqual({
      statusCode: 400,
      error: "Bad Request",
      message: "The request is invalid",
      issues: expect.arrayContaining([
        expect.objectContaining({ path: "name", code: "TOO_SMALL" }),
        expect.objectContaining({ path: "tags[1]", code: "INVALID_TYPE" }),
        expect.objectContaining({ path: "", code: "UNRECOGNIZED_KEYS" }),
      ]),
    });
  });

  test("answers 400 in the ErrorResponse format when the JSON body cannot be parsed", async () => {
    const response = await post("/probe", '{"name":');
    expect(response.status).toBe(400);
    expect(ErrorResponse.parse(await response.json()).statusCode).toBe(400);
  });

  test("answers 404 in the ErrorResponse format for an unknown route", async () => {
    const response = await fetch(`${url}/nowhere`);
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(ErrorResponse.parse(await response.json()).statusCode).toBe(404);
  });
});
