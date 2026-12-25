// The check in front of Better Auth's own decryption: together, no altered token is ever used.
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { describe, expect, test } from "vitest";
import { assertEncryptedToken } from "./oauth-token.ts";

const SECRET = "a-secret-of-at-least-thirty-two-characters";
const VERSIONED = { keys: new Map([[1, SECRET], [2, `${SECRET}!`]]), currentVersion: 2 };

describe("assertEncryptedToken", () => {
  test.each([["one secret", SECRET], ["versions", VERSIONED]])("accepts what Better Auth encrypts (%s)", async (_name, key) => {
    const stored = await symmetricEncrypt({ key, data: "gho_token" });
    expect(() => assertEncryptedToken(stored)).not.toThrow();
    expect(await symmetricDecrypt({ key, data: stored })).toBe("gho_token");
  });

  test("lets an account without a token through", () => {
    expect(() => assertEncryptedToken(null)).not.toThrow();
    expect(() => assertEncryptedToken(undefined)).not.toThrow();
  });

  test("refuses a token in clear", () => {
    for (const stored of ["", "gho_token", "ya29.a0Af", "deadbeef"]) {
      expect(() => assertEncryptedToken(stored)).toThrow("not in its encrypted form");
    }
  });

  test.each([["one secret", SECRET], ["versions", VERSIONED]])("refuses a token with any one character changed (%s)", async (_name, key) => {
    const stored = await symmetricEncrypt({ key, data: "gho_token" });
    const accepted: string[] = [];
    for (let index = 0; index < stored.length; index += 1) {
      const original = stored[index] ?? "";
      const candidates = new Set(["0", "1", "f", "z", "$", " ", original.toUpperCase()]);
      candidates.delete(original);
      for (const character of candidates) {
        const altered = stored.slice(0, index) + character + stored.slice(index + 1);
        try {
          assertEncryptedToken(altered);
          await symmetricDecrypt({ key, data: altered });
          accepted.push(`position ${index}: ${character}`);
        } catch {
          // Refused, as it should be.
        }
      }
    }
    expect(accepted).toEqual([]);
  });
});
