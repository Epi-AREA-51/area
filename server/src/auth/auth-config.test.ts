import { describe, expect, test, vi } from "vitest";
import { authConfigFromEnv, AuthConfigError, MOBILE_APP_ORIGIN } from "./auth-config.ts";

const OLD = "the-old-versioned-secret-of-32-characters";
const NEW = "the-new-versioned-secret-of-32-characters";

describe("authConfigFromEnv", () => {
  test("uses the default public URL, and no OAuth client", () => {
    const config = authConfigFromEnv({});
    expect(config.publicUrl).toBe("http://localhost:8081");
    expect(config.trustedOrigins).toEqual(["http://localhost:8081", MOBILE_APP_ORIGIN]);
    expect(config.github).toBeUndefined();
  });

  test.each(["production", "development", undefined])("draws a random secret without one (NODE_ENV %s), and says so", (mode) => {
    const warn = vi.fn<(message: string) => void>();
    const first = authConfigFromEnv({ NODE_ENV: mode }, warn);
    const second = authConfigFromEnv({ NODE_ENV: mode, BETTER_AUTH_SECRET: "", BETTER_AUTH_SECRETS: "" }, warn);
    expect(first.secrets.unversioned).toHaveLength(44);
    expect(first.secrets.unversioned).not.toBe(second.secrets.unversioned);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  test("refuses a short secret", () => {
    expect(() => authConfigFromEnv({ BETTER_AUTH_SECRET: "short" })).toThrow(AuthConfigError);
  });

  test("reads the versioned secrets, the current one first", () => {
    const warn = vi.fn<(message: string) => void>();
    const env = { BETTER_AUTH_SECRETS: `3:${NEW}, 2:${OLD}` };
    expect(authConfigFromEnv(env, warn).secrets).toEqual({
      versioned: [{ version: 3, value: NEW }, { version: 2, value: OLD }],
    });
    expect(authConfigFromEnv({ ...env, BETTER_AUTH_SECRET: OLD }, warn).secrets.unversioned).toBe(OLD);
    expect(warn).not.toHaveBeenCalled();
  });

  test.each([
    ["no version", NEW],
    ["a version that is not a number", `new:${NEW}`],
    ["a negative version", `-1:${NEW}`],
    ["a version with a leading zero", `01:${NEW}`],
    ["a short secret", "2:hunter2"],
    ["an empty entry", `2:${NEW},`],
    ["a version twice", `2:${NEW},2:${OLD}`],
  ])("refuses BETTER_AUTH_SECRETS with %s, without quoting it", (_name, value) => {
    const read = () => authConfigFromEnv({ BETTER_AUTH_SECRETS: value });
    expect(read).toThrow(AuthConfigError);
    expect(read).not.toThrow(/hunter2|versioned-secret/);
  });

  test("reads the origins and the OAuth clients given in full", () => {
    const config = authConfigFromEnv({
      AUTH_PUBLIC_URL: "http://localhost:5173/some/path",
      AUTH_TRUSTED_ORIGINS: "http://10.0.2.2:8081, http://localhost:5173",
      GITHUB_CLIENT_ID: "id",
      GITHUB_CLIENT_SECRET: "secret",
      GOOGLE_CLIENT_ID: "only-the-id",
    });
    expect(config.publicUrl).toBe("http://localhost:5173");
    expect(config.trustedOrigins).toEqual(["http://localhost:5173", MOBILE_APP_ORIGIN, "http://10.0.2.2:8081"]);
    expect(config.github).toEqual({ clientId: "id", clientSecret: "secret" });
    expect(config.google).toBeUndefined();
  });
});
