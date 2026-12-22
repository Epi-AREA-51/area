import { describe, expect, test, vi } from "vitest";
import { authConfigFromEnv, AuthConfigError, MOBILE_APP_ORIGIN } from "./auth-config.ts";

describe("authConfigFromEnv", () => {
  test("uses a fixed secret in development and the default public URL", () => {
    const config = authConfigFromEnv({});
    expect(config.secret.length).toBeGreaterThanOrEqual(32);
    expect(config.publicUrl).toBe("http://localhost:8081");
    expect(config.trustedOrigins).toEqual(["http://localhost:8081", MOBILE_APP_ORIGIN]);
    expect(config.github).toBeUndefined();
  });

  test("draws a random secret in production without BETTER_AUTH_SECRET, and says so", () => {
    const warn = vi.fn<(message: string) => void>();
    const first = authConfigFromEnv({ NODE_ENV: "production" }, warn);
    const second = authConfigFromEnv({ NODE_ENV: "production" }, warn);
    expect(first.secret).not.toBe(second.secret);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  test("refuses a short secret", () => {
    expect(() => authConfigFromEnv({ BETTER_AUTH_SECRET: "short" })).toThrow(AuthConfigError);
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
