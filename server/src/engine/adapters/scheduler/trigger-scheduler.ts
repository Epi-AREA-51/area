// Hook scheduler (ADR-0004: inbound adapter of the worker): runs a round of PollTriggers at a
// regular interval, with no client open. A round starts only once the previous one has ended.
//
// TRIGGER_POLL_SECONDS sets the interval (default 60); 0 turns the hooks off in this process.
// Several processes may poll at once: an occurrence still runs only once per workflow (ADR-0005).
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import type { Run } from "../../domain/run.ts";
import { PollTriggers } from "../../inbound/poll-triggers.ts";

const DEFAULT_SECONDS = 60;

/** Longest a round may last before the hooks count as stalled. A round polls the workflows in turn. */
const MAX_ROUND_MS = 5 * 60_000;

/** "off": TRIGGER_POLL_SECONDS is 0. "failed": the last round. "stalled": no round ended in time. */
export type HooksState = "running" | "off" | "failed" | "stalled";

export class PollIntervalError extends Error {
  constructor(value: string) {
    super(`TRIGGER_POLL_SECONDS must be a whole number of seconds, 0 to turn the hooks off: got "${value}"`);
    this.name = "PollIntervalError";
  }
}

/** The interval between two rounds, in milliseconds; undefined when the hooks are off. */
export function pollIntervalFromEnv(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") {
    return DEFAULT_SECONDS * 1000;
  }
  const seconds = Number(value);
  if (!Number.isSafeInteger(seconds) || seconds < 0) {
    throw new PollIntervalError(value);
  }
  return seconds === 0 ? undefined : seconds * 1000;
}

@Injectable()
export class TriggerScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger("Hooks");
  private readonly pollTriggers: PollTriggers;
  private readonly intervalMs: number | undefined;
  private timer: NodeJS.Timeout | undefined;
  private round: Promise<void> | undefined;
  private stopped = false;
  private lastRoundFailed = false;
  private lastRoundEndedAt = performance.now();

  constructor(@Inject(PollTriggers) pollTriggers: PollTriggers) {
    this.pollTriggers = pollTriggers;
    this.intervalMs = pollIntervalFromEnv(process.env["TRIGGER_POLL_SECONDS"]);
  }

  /** Whether the hooks work, for the health check. */
  get state(): HooksState {
    if (this.intervalMs === undefined) {
      return "off";
    }
    if (performance.now() - this.lastRoundEndedAt > this.intervalMs + MAX_ROUND_MS) {
      return "stalled";
    }
    return this.lastRoundFailed ? "failed" : "running";
  }

  onApplicationBootstrap(): void {
    if (this.intervalMs === undefined) {
      this.logger.log("TRIGGER_POLL_SECONDS is 0: the hooks are off in this process");
      return;
    }
    this.logger.log(`Polling the triggers of the enabled workflows every ${this.intervalMs / 1000} s`);
    this.schedule();
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.round;
  }

  /** One round now; the tests and the next timer call it. */
  async runRound(): Promise<void> {
    try {
      const { polled, runs, problems } = await this.pollTriggers.execute();
      for (const problem of problems) {
        const what = problem.stage === "poll" ? "was not polled" : "could not run";
        this.logger.warn(`Workflow ${problem.workflowId} ${what}: ${problem.error}`);
      }
      for (const run of runs) {
        this.logger.log(describe(run));
      }
      if (runs.length > 0 || problems.length > 0) {
        this.logger.log(`Round done: ${polled} workflows polled, ${runs.length} runs, ${problems.length} problems`);
      }
      this.lastRoundFailed = false;
    } catch (error) {
      this.lastRoundFailed = true;
      this.logger.error(`The round failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.lastRoundEndedAt = performance.now();
    }
  }

  private schedule(): void {
    if (this.stopped || this.intervalMs === undefined) {
      return;
    }
    this.timer = setTimeout(() => {
      this.round = this.runRound().finally(() => {
        this.round = undefined;
        this.schedule();
      });
    }, this.intervalMs);
    this.timer.unref();
  }
}

function describe(run: Run): string {
  const failed = run.nodes.find((node) => node.status === "failed");
  const outcome = failed === undefined ? "success" : `failed at ${failed.node}: ${failed.error ?? "no message"}`;
  return `Workflow ${run.workflowId} ran for event ${run.eventId}: ${outcome}`;
}
