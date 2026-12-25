// The hook scheduler: its interval from the environment, and its rounds over time.
import assert from "node:assert/strict";
import { afterEach, describe, test, vi } from "vitest";
import type { PollTriggers } from "../../inbound/poll-triggers.ts";
import { PollIntervalError, pollIntervalFromEnv, TriggerScheduler } from "./trigger-scheduler.ts";

describe("pollIntervalFromEnv", () => {
  test("polls every 60 s by default, and turns the hooks off with 0", () => {
    assert.equal(pollIntervalFromEnv(undefined), 60_000);
    assert.equal(pollIntervalFromEnv(""), 60_000);
    assert.equal(pollIntervalFromEnv("15"), 15_000);
    assert.equal(pollIntervalFromEnv("0"), undefined);
  });

  test("refuses a value that is not a whole number of seconds", () => {
    for (const value of ["-1", "1.5", "often"]) {
      assert.throws(() => pollIntervalFromEnv(value), PollIntervalError);
    }
  });
});

describe("TriggerScheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  function scheduler(seconds: string) {
    vi.stubEnv("TRIGGER_POLL_SECONDS", seconds);
    const execute = vi.fn<PollTriggers["execute"]>(async () => ({ polled: 0, runs: [], problems: [] }));
    const pollTriggers = { execute } as unknown as PollTriggers;
    return { scheduler: new TriggerScheduler(pollTriggers), execute };
  }

  test("runs a round at each interval, and none after the shutdown", async () => {
    vi.useFakeTimers();
    const { scheduler: hooks, execute } = scheduler("10");

    hooks.onApplicationBootstrap();
    assert.equal(execute.mock.calls.length, 0);
    await vi.advanceTimersByTimeAsync(10_000);
    await vi.advanceTimersByTimeAsync(10_000);
    assert.equal(execute.mock.calls.length, 2);

    await hooks.onApplicationShutdown();
    await vi.advanceTimersByTimeAsync(60_000);
    assert.equal(execute.mock.calls.length, 2);
  });

  test("never polls when the hooks are off", async () => {
    vi.useFakeTimers();
    const { scheduler: hooks, execute } = scheduler("0");

    hooks.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(600_000);

    assert.equal(execute.mock.calls.length, 0);
  });

  test("keeps polling after a round that failed", async () => {
    vi.useFakeTimers();
    const { scheduler: hooks, execute } = scheduler("10");
    execute.mockRejectedValueOnce(new Error("database down"));

    hooks.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(20_000);

    assert.equal(execute.mock.calls.length, 2);
    await hooks.onApplicationShutdown();
  });

  test("tells the health check whether the hooks work", async () => {
    vi.useFakeTimers();
    const { scheduler: hooks, execute } = scheduler("10");

    hooks.onApplicationBootstrap();
    assert.equal(hooks.state, "running");
    execute.mockRejectedValueOnce(new Error("database down"));
    await vi.advanceTimersByTimeAsync(10_000);
    assert.equal(hooks.state, "failed");
    await vi.advanceTimersByTimeAsync(10_000);
    assert.equal(hooks.state, "running");

    execute.mockReturnValueOnce(new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(300_000);
    assert.equal(hooks.state, "running");
    await vi.advanceTimersByTimeAsync(11_000);
    assert.equal(hooks.state, "stalled");

    assert.equal(scheduler("0").scheduler.state, "off");
  });
});
