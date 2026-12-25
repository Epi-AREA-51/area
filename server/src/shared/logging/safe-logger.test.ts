import { DrizzleQueryError } from "drizzle-orm/errors";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { redactError, redactText } from "./redact.ts";
import { SafeLogger } from "./safe-logger.ts";

const TOKEN = "v2:-:c2VhbGVk";

function queryError(): DrizzleQueryError {
  const cause = Object.assign(new Error("null value in column"), { code: "23502", detail: `Failing row contains (${TOKEN}).` });
  return new DrizzleQueryError("insert into service_secret values ($1, $2)", ["two\nlines", TOKEN], cause);
}

describe("SafeLogger", () => {
  let written = "";

  beforeEach(() => {
    written = "";
    const keep = (chunk: unknown) => {
      written += String(chunk);
      return true;
    };
    vi.spyOn(process.stdout, "write").mockImplementation(keep);
    vi.spyOn(process.stderr, "write").mockImplementation(keep);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("hides the values of a failed query, given as an error, a message or a stack", () => {
    const logger = new SafeLogger();
    logger.error(queryError());
    logger.error(`PUT /connections failed: ${queryError().message}`, queryError().stack);
    logger.warn({ message: "kept" }, "Hooks");

    expect(written).toContain("insert into service_secret");
    expect(written).toContain("safe-logger.test.ts");
    expect(written).toContain("kept");
    expect(written).not.toContain(TOKEN);
    expect(written).not.toContain("two");
  });
});

describe("redactError", () => {
  test("changes the error and its causes, and survives a cycle", () => {
    const error = queryError();
    const outer = new Error("wrapped", { cause: error });
    (error.cause as Error).cause = outer;

    redactError(outer);

    expect(JSON.stringify([error.message, error.stack, error.params, error.cause])).not.toContain(TOKEN);
    expect(error.cause).toMatchObject({ code: "23502" });
  });

  test("leaves anything else as it is", () => {
    expect(() => redactError(undefined)).not.toThrow();
    expect(redactText("Workflow 1 ran for event 2: success")).toBe("Workflow 1 ran for event 2: success");
  });
});
