import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { CHECK_TIMEOUT_MS, CheckHealth, type DependencyProbe, type ProbeResult } from "./check-health.ts";

const UP: ProbeResult = { status: "up" };
const UNREACHABLE: ProbeResult = { status: "down", reason: "UNREACHABLE" };

function setup(maxAgeMs = 0) {
  const run = vi.fn<DependencyProbe["run"]>(async () => UP);
  const logger = { log: vi.fn<(message: string) => void>(), warn: vi.fn<(message: string) => void>() };
  const health = new CheckHealth([{ name: "database", required: true, maxAgeMs, run }], logger);
  return { run, logger, health };
}

describe("CheckHealth", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("answers in time when several dependencies hang, and keeps the answer of the others", async () => {
    const hangs = () => new Promise<ProbeResult>(() => {});
    const logger = { log: () => {}, warn: () => {} };
    const health = new CheckHealth(
      [
        { name: "database", required: true, maxAgeMs: 0, run: hangs },
        { name: "github", required: false, maxAgeMs: 0, run: hangs },
        { name: "hooks", required: true, maxAgeMs: 0, run: async () => UP },
      ],
      logger,
    );

    const answer = health.execute();
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS);

    expect(await answer).toMatchObject({
      status: "error",
      dependencies: [
        { name: "database", status: "down", reason: "TIMEOUT" },
        { name: "github", status: "down", reason: "TIMEOUT" },
        { name: "hooks", status: "up" },
      ],
    });
  });

  test("shares one probe between simultaneous requests, and never starts a second on a hung one", async () => {
    const { run, health } = setup();
    let answerProbe: (result: ProbeResult) => void = () => {};
    run.mockReturnValueOnce(
      new Promise((resolve) => {
        answerProbe = resolve;
      }),
    );

    const flood = Promise.all(Array.from({ length: 50 }, () => health.execute()));
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS);
    await flood;
    const late = health.execute();
    expect(run).toHaveBeenCalledTimes(1);

    answerProbe(UP);
    expect((await late).status).toBe("ok");
    await health.execute();
    expect(run).toHaveBeenCalledTimes(2);
  });

  test("reuses an answer until it is maxAgeMs old, and gives the date of the check", async () => {
    const { run, health } = setup(30_000);
    const first = await health.execute();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(await health.execute()).toEqual(first);
    expect(run).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(await health.execute()).not.toEqual(first);
    expect(run).toHaveBeenCalledTimes(2);
  });

  test("hides the message of a probe that throws, and asks again the next time", async () => {
    const { run, health } = setup();
    run.mockImplementationOnce(() => {
      throw new Error("postgres://area:secret@db:5432");
    });
    const answer = await health.execute();
    expect(answer.dependencies[0]).toMatchObject({ status: "down", reason: "ERROR" });
    expect(JSON.stringify(answer)).not.toContain("secret");
    expect((await health.execute()).status).toBe("ok");
  });

  test("logs a change of state once, not each request", async () => {
    const { run, logger, health } = setup();
    await health.execute();
    expect(logger.log).not.toHaveBeenCalled();

    run.mockResolvedValue(UNREACHABLE);
    await health.execute();
    await health.execute();
    expect(logger.warn.mock.calls).toEqual([["database is down (UNREACHABLE)"]]);

    run.mockResolvedValue(UP);
    await health.execute();
    await health.execute();
    expect(logger.log.mock.calls).toEqual([["database is up again"]]);
  });
});
