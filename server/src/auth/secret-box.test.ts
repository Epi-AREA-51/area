import { describe, expect, test } from "vitest";
import { SecretBox } from "./secret-box.ts";

const SECRET = "a-secret-of-at-least-thirty-two-characters";

describe("SecretBox", () => {
  test("opens what it sealed, and never stores it in clear", () => {
    const box = new SecretBox(SECRET);
    const sealed = box.seal("https://discord.com/api/webhooks/1/abc");
    expect(sealed).not.toContain("discord");
    expect(sealed).not.toBe(box.seal("https://discord.com/api/webhooks/1/abc"));
    expect(box.open(sealed)).toBe("https://discord.com/api/webhooks/1/abc");
  });

  test("refuses another secret and a changed value", () => {
    const sealed = new SecretBox(SECRET).seal("value");
    expect(() => new SecretBox(`${SECRET}!`).open(sealed)).toThrow("unable to authenticate data");
    const bytes = Buffer.from(sealed.slice(3), "base64");
    bytes[bytes.length - 1] = (bytes.at(-1) ?? 0) ^ 1;
    expect(() => new SecretBox(SECRET).open(`v1:${bytes.toString("base64")}`)).toThrow("unable to authenticate data");
    expect(() => new SecretBox(SECRET).open("plain")).toThrow("Unknown secret format");
  });
});
