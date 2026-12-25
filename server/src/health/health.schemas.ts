import { z } from "zod";

export const DownReason = z.enum(["TIMEOUT", "UNREACHABLE", "ERROR", "ROUND_FAILED", "STALLED"]).meta({
  description:
    "TIMEOUT: no answer in time. UNREACHABLE: the connection failed. ERROR: it answered with an error. " +
    "ROUND_FAILED: the last round of the hooks failed. STALLED: the hooks have ended no round for too long.",
});
export type DownReason = z.output<typeof DownReason>;

export const DependencyHealth = z
  .object({
    name: z.enum(["database", "hooks", "github", "google"]),
    required: z.boolean().meta({ description: "The product does not work without it: when it is down, the answer is a 503" }),
    status: z.enum(["up", "down", "disabled"]).meta({ description: "disabled: not configured on this server, so not checked" }),
    reason: DownReason.optional(),
    checkedAt: z.iso.datetime().meta({ description: "github and google are asked at most every 30 s" }),
  })
  .meta({ id: "DependencyHealth" });
export type DependencyHealth = z.output<typeof DependencyHealth>;

// The Android client relies on the path and on `status` (ADR 0006): keep them stable.
export const Health = z
  .object({
    status: z.enum(["ok", "degraded", "error"]).meta({
      description: "ok: nothing is down. degraded: only optional dependencies are down. error: a required one is down.",
    }),
    dependencies: z.array(DependencyHealth),
  })
  .meta({ id: "Health" });
export type Health = z.output<typeof Health>;

export const Liveness = z.object({ status: z.literal("ok") }).meta({ id: "Liveness" });
export type Liveness = z.output<typeof Liveness>;
