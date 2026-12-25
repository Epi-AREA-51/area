// Encrypts the service credentials that are not OAuth tokens (a Discord webhook URL), before they
// are stored. AES-256-GCM, with a key derived from each secret of the server (HKDF-SHA256).
// OAuth tokens are encrypted by Better Auth itself (encryptOAuthTokens), with the same secrets.
//
// Stored form: v2:<version of the secret, or "-" for BETTER_AUTH_SECRET>:<base64 of IV, tag, ciphertext>.
// The user and the service are authenticated with it: a value copied to another row is refused.
// v1:<base64> came before versions, without the user and the service. It is only read.

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { Secrets } from "./auth-config.ts";

const IV_BYTES = 12;
const TAG_BYTES = 16;
const UNVERSIONED = "-";

/** The row a value belongs to. */
export type SecretOwner = { readonly userId: string; readonly service: string };

export class SecretBox {
  readonly #keys = new Map<string, Buffer>();
  readonly #current: string;

  constructor({ versioned, unversioned }: Secrets) {
    for (const { version, value } of versioned) {
      this.#keys.set(String(version), deriveKey(value));
    }
    if (unversioned !== undefined) {
      this.#keys.set(UNVERSIONED, deriveKey(unversioned));
    }
    this.#current = versioned[0] === undefined ? UNVERSIONED : String(versioned[0].version);
  }

  seal(plain: string, owner: SecretOwner): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.#key(this.#current), iv, { authTagLength: TAG_BYTES });
    cipher.setAAD(ownerBytes(owner));
    const sealed = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return `v2:${this.#current}:${Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64")}`;
  }

  /** Throws when the value was altered, belongs to another owner, or its secret is not known. */
  open(value: string, owner: SecretOwner): string {
    const { version, payload, aad } = parse(value, owner);
    const bytes = Buffer.from(payload, "base64");
    // Node ignores what is not base64: without this, some altered values would still open.
    if (bytes.length < IV_BYTES + TAG_BYTES || bytes.toString("base64") !== payload) {
      throw new Error("Unknown secret format");
    }
    const decipher = createDecipheriv("aes-256-gcm", this.#key(version), bytes.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    });
    if (aad !== undefined) {
      decipher.setAAD(aad);
    }
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
  }

  /** False when the value should be sealed again: older secret, or older format. */
  isCurrent(value: string): boolean {
    return value.startsWith(`v2:${this.#current}:`);
  }

  #key(version: string): Buffer {
    const key = this.#keys.get(version);
    if (key === undefined) {
      throw new Error(
        version === UNVERSIONED
          ? "Encrypted with BETTER_AUTH_SECRET, which is not set"
          : `Encrypted with version ${version}, which is not in BETTER_AUTH_SECRETS`,
      );
    }
    return key;
  }
}

function parse(value: string, owner: SecretOwner): { version: string; payload: string; aad?: Buffer } {
  const [format, ...parts] = value.split(":");
  const [first, second] = parts;
  if (format === "v1" && parts.length === 1 && first !== undefined) {
    return { version: UNVERSIONED, payload: first };
  }
  if (format === "v2" && parts.length === 2 && first !== undefined && second !== undefined) {
    return { version: first, payload: second, aad: ownerBytes(owner) };
  }
  throw new Error("Unknown secret format");
}

function deriveKey(secret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "", "area:service-secret", 32));
}

function ownerBytes({ userId, service }: SecretOwner): Buffer {
  return Buffer.from(JSON.stringify([userId, service]), "utf8");
}
