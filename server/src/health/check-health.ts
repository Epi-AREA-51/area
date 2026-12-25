// GET /health (SYS-HEALTH, #104): asks every dependency at once, and answers within a second even
// when one of them hangs.
//
// The route is public, so a flood of requests must not become a flood of probes: each dependency has
// at most one probe running, shared by the requests that arrive meanwhile, and maxAgeMs keeps the
// answer of the third parties for a while.
import type { Logger } from "@nestjs/common";
import type { DependencyHealth, DownReason, Health } from "./health.schemas.ts";

/** Longest wait for one dependency. They are asked in parallel: it bounds the whole answer too. */
export const CHECK_TIMEOUT_MS = 700;

export type ProbeResult =
  | { readonly status: "up" | "disabled" }
  | { readonly status: "down"; readonly reason: DownReason };

export interface DependencyProbe {
  readonly name: DependencyHealth["name"];
  /** Whether the product stops working without it: the answer is then a 503. */
  readonly required: boolean;
  /** How long an answer is reused, in milliseconds. 0 asks every time. */
  readonly maxAgeMs: number;
  /** Must end at some point, even after CHECK_TIMEOUT_MS: no other probe starts before. */
  run(): Promise<ProbeResult>;
}

type HealthLogger = Pick<Logger, "log" | "warn">;

export class CheckHealth {
  readonly #dependencies: readonly Dependency[];

  constructor(probes: readonly DependencyProbe[], logger: HealthLogger) {
    this.#dependencies = probes.map((probe) => new Dependency(probe, logger));
  }

  async execute(): Promise<Health> {
    const dependencies = await Promise.all(this.#dependencies.map((dependency) => dependency.check()));
    return { status: overall(dependencies), dependencies };
  }
}

function overall(dependencies: readonly DependencyHealth[]): Health["status"] {
  const down = dependencies.filter(({ status }) => status === "down");
  if (down.some(({ required }) => required)) {
    return "error";
  }
  return down.length > 0 ? "degraded" : "ok";
}

class Dependency {
  readonly #probe: DependencyProbe;
  readonly #logger: HealthLogger;
  #running: Promise<DependencyHealth> | undefined;
  #last: { readonly health: DependencyHealth; readonly at: number } | undefined;
  #down = false;

  constructor(probe: DependencyProbe, logger: HealthLogger) {
    this.#probe = probe;
    this.#logger = logger;
  }

  async check(): Promise<DependencyHealth> {
    if (this.#last !== undefined && performance.now() - this.#last.at < this.#probe.maxAgeMs) {
      return this.#last.health;
    }
    this.#running ??= this.#run().finally(() => {
      this.#running = undefined;
    });
    const health = await this.#withinTimeout(this.#running);
    this.#logChange(health);
    return health;
  }

  async #run(): Promise<DependencyHealth> {
    let result: ProbeResult;
    try {
      result = await this.#probe.run();
    } catch {
      result = { status: "down", reason: "ERROR" };
    }
    const health = this.#healthOf(result);
    this.#last = { health, at: performance.now() };
    return health;
  }

  async #withinTimeout(running: Promise<DependencyHealth>): Promise<DependencyHealth> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<DependencyHealth>((resolve) => {
      timer = setTimeout(() => resolve(this.#healthOf({ status: "down", reason: "TIMEOUT" })), CHECK_TIMEOUT_MS);
    });
    try {
      return await Promise.race([running, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  #healthOf(result: ProbeResult): DependencyHealth {
    return { name: this.#probe.name, required: this.#probe.required, ...result, checkedAt: new Date().toISOString() };
  }

  // Only the changes: anyone can call the route, and must not be able to fill the logs.
  #logChange({ name, status, reason }: DependencyHealth): void {
    const down = status === "down";
    if (down === this.#down) {
      return;
    }
    this.#down = down;
    if (down) {
      this.#logger.warn(`${name} is down (${reason ?? "no reason"})`);
    } else {
      this.#logger.log(`${name} is up again`);
    }
  }
}
