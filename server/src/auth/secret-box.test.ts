import { createCipheriv, hkdfSync, randomBytes } from "node:crypto";
import { describe, expect, test } from "vitest";
import { SecretBox } from "./secret-box.ts";

const FIRST = "a-secret-of-at-least-thirty-two-characters";
const SECOND = "another-secret-of-thirty-two-characters-or-more";
const WEBHOOK = "https://discord.com/api/webhooks/1/abc";
const ADA = { userId: "ada", service: "discord" };

const REFUSED = /unable to authenticate data|Unknown secret format|not in BETTER_AUTH_SECRETS|which is not set/;

const unversioned = new SecretBox({ versioned: [], unversioned: FIRST });

/** A value as the server stored it before versions: v1, without the user and the service. */
function sealV1(secret: string, plain: string): string {
  const key = Buffer.from(hkdfSync("sha256", secret, "", "area:service-secret", 32));
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const sealed = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64")}`;
}

describe("SecretBox", () => {
  test("opens what it sealed, and never stores it in clear", () => {
    const sealed = unversioned.seal(WEBHOOK, ADA);
    expect(sealed).toMatch(/^v2:-:/);
    expect(sealed).not.toContain("discord");
    expect(sealed).not.toBe(unversioned.seal(WEBHOOK, ADA));
    expect(unversioned.open(sealed, ADA)).toBe(WEBHOOK);
  });

  test("refuses another secret", () => {
    const other = new SecretBox({ versioned: [], unversioned: SECOND });
    expect(() => other.open(unversioned.seal(WEBHOOK, ADA), ADA)).toThrow("unable to authenticate data");
  });

  test("refuses a value with any one character changed", () => {
    const box = new SecretBox({ versioned: [{ version: 1, value: FIRST }, { version: 2, value: SECOND }] });
    // Lengths 0 to 2 cover the three ways base64 ends: "", "=" and "==".
    for (const plain of [WEBHOOK, `${WEBHOOK}d`, `${WEBHOOK}de`]) {
      const sealed = box.seal(plain, ADA);
      for (let index = 0; index < sealed.length; index += 1) {
        for (const character of ["A", "B", "2", "-", "=", ":", " "].filter((candidate) => candidate !== sealed[index])) {
          const altered = sealed.slice(0, index) + character + sealed.slice(index + 1);
          expect(() => box.open(altered, ADA), `position ${index} changed to "${character}"`).toThrow(REFUSED);
        }
      }
    }
  });

  test("refuses a value copied from another user or another service", () => {
    const sealed = unversioned.seal(WEBHOOK, ADA);
    expect(() => unversioned.open(sealed, { ...ADA, userId: "eve" })).toThrow("unable to authenticate data");
    expect(() => unversioned.open(sealed, { ...ADA, service: "slack" })).toThrow("unable to authenticate data");
  });

  test("refuses what it did not seal, and a value too short to hold a tag", () => {
    for (const value of ["", "plain", WEBHOOK, "v2:-:", "v2:-:AAAA", "v3:-:AAAA", "v1:"]) {
      expect(() => unversioned.open(value, ADA)).toThrow("Unknown secret format");
    }
  });

  test("seals with the first version, and still opens the older ones", () => {
    const before = unversioned.seal(WEBHOOK, ADA);
    const rotated = new SecretBox({ versioned: [{ version: 2, value: SECOND }], unversioned: FIRST });
    const after = rotated.seal(WEBHOOK, ADA);

    expect(after).toMatch(/^v2:2:/);
    expect(rotated.open(before, ADA)).toBe(WEBHOOK);
    expect(rotated.open(after, ADA)).toBe(WEBHOOK);
    expect([rotated.isCurrent(before), rotated.isCurrent(after)]).toEqual([false, true]);
  });

  test("says which secret is missing once it was removed", () => {
    const before = unversioned.seal(WEBHOOK, ADA);
    const second = new SecretBox({ versioned: [{ version: 2, value: SECOND }] });
    const third = new SecretBox({ versioned: [{ version: 3, value: FIRST }] });
    expect(() => second.open(before, ADA)).toThrow("BETTER_AUTH_SECRET, which is not set");
    expect(() => third.open(second.seal(WEBHOOK, ADA), ADA)).toThrow("version 2, which is not in BETTER_AUTH_SECRETS");
  });

  test("opens the values stored before versions, and asks to seal them again", () => {
    const old = sealV1(FIRST, WEBHOOK);
    expect(unversioned.open(old, ADA)).toBe(WEBHOOK);
    expect(unversioned.isCurrent(old)).toBe(false);
  });
});
