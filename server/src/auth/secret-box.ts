// Encrypts the service credentials that are not OAuth tokens (a Discord webhook URL), before they
// are stored. AES-256-GCM, with a key derived from the Auth secret (HKDF-SHA256): changing the
// secret makes the stored credentials unreadable, so the user connects these services again.
// OAuth tokens are encrypted by Better Auth itself (encryptOAuthTokens).

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

export class SecretBox {
  readonly #key: Buffer;

  constructor(secret: string) {
    this.#key = Buffer.from(hkdfSync("sha256", secret, "", "area:service-secret", 32));
  }

  seal(plain: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.#key, iv);
    const sealed = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return `${VERSION}:${Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64")}`;
  }

  /** Throws when the value was not sealed with this secret, or was changed. */
  open(value: string): string {
    const [version, payload] = value.split(":");
    if (version !== VERSION || payload === undefined) {
      throw new Error("Unknown secret format");
    }
    const bytes = Buffer.from(payload, "base64");
    const decipher = createDecipheriv("aes-256-gcm", this.#key, bytes.subarray(0, IV_BYTES));
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
  }
}
