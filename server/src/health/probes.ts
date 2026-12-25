// The dependencies of the product, and how each one is asked whether it works. An error is reduced to
// a reason code: its message may hold a host, a user or a query.
import { DatabaseError, type Pool, type QueryConfig } from "pg";
import type { OAuthProvider } from "../auth/services.ts";
import type { HooksState } from "../engine/adapters/scheduler/trigger-scheduler.ts";
import { CHECK_TIMEOUT_MS, type DependencyProbe, type ProbeResult } from "./check-health.ts";

/** Without a pool (no DATABASE_URL), the data is in memory: there is no database to check. */
export function databaseProbe(pool: Pick<Pool, "query"> | undefined): DependencyProbe {
  // query_timeout closes a connection whose server no longer answers, which would otherwise be held
  // forever. @types/pg only knows it on the whole client.
  const query: QueryConfig & { readonly query_timeout: number } = { text: "select 1", query_timeout: CHECK_TIMEOUT_MS };
  return {
    name: "database",
    required: true,
    maxAgeMs: 0,
    async run() {
      if (pool === undefined) {
        return { status: "disabled" };
      }
      try {
        await pool.query(query);
        return { status: "up" };
      } catch (error) {
        return { status: "down", reason: error instanceof DatabaseError ? "ERROR" : "UNREACHABLE" };
      }
    },
  };
}

const HOOKS_RESULTS: Readonly<Record<HooksState, ProbeResult>> = {
  running: { status: "up" },
  off: { status: "disabled" },
  failed: { status: "down", reason: "ROUND_FAILED" },
  stalled: { status: "down", reason: "STALLED" },
};

export function hooksProbe(scheduler: { readonly state: HooksState }): DependencyProbe {
  return { name: "hooks", required: true, maxAgeMs: 0, run: async () => HOOKS_RESULTS[scheduler.state] };
}

/** Where the provider starts an authorization. Both answer a HEAD without an account nor a client. */
const PROVIDER_URLS: Readonly<Record<OAuthProvider, string>> = {
  github: "https://github.com/login/oauth/authorize",
  google: "https://accounts.google.com/.well-known/openid-configuration",
};

/**
 * Optional: without the provider, no new service can be connected, but the accounts and the other
 * services still work. Any answer below 500 means that the provider is there: GitHub redirects.
 */
export function oauthProviderProbe(
  provider: OAuthProvider,
  auth: { hasClient(provider: OAuthProvider): boolean },
  http: typeof fetch = fetch,
): DependencyProbe {
  return {
    name: provider,
    required: false,
    maxAgeMs: 30_000,
    async run() {
      if (!auth.hasClient(provider)) {
        return { status: "disabled" };
      }
      try {
        const { status } = await http(PROVIDER_URLS[provider], {
          method: "HEAD",
          redirect: "manual",
          signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        });
        return status < 500 ? { status: "up" } : { status: "down", reason: "ERROR" };
      } catch (error) {
        const timedOut = error instanceof Error && error.name === "TimeoutError";
        return { status: "down", reason: timedOut ? "TIMEOUT" : "UNREACHABLE" };
      }
    },
  };
}
