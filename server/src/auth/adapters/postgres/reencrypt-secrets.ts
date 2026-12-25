// Encrypts the stored service credentials again with the current secret, so an older one can be
// removed from the configuration (docs/security/SEC-CRYPTO.md, "Key rotation"). Every value is
// decrypted on the way, even those already up to date: an altered one is reported.
//
// Safe while the server runs: a row is only written if it still holds the value that was read.

import { and, eq, isNotNull, or } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import type { BetterAuthInstance } from "../../create-better-auth.ts";
import { assertEncryptedToken } from "../../oauth-token.ts";
import type { SecretBox } from "../../secret-box.ts";
import { account, serviceSecret } from "./schema.ts";

export type ReencryptReport = {
  readonly checked: number;
  readonly reencrypted: number;
  /** Changed by the server in the meantime: run again to check them. */
  readonly changed: number;
  /** Altered, or encrypted with a secret that is not configured. Which ones, never their value. */
  readonly unreadable: readonly string[];
};

type TokenColumn = "accessToken" | "refreshToken";
type TokenKey = Parameters<typeof symmetricEncrypt>[0]["key"];

export async function reencryptSecrets(
  db: NodePgDatabase,
  betterAuth: BetterAuthInstance,
  box: SecretBox,
): Promise<ReencryptReport> {
  const key: TokenKey = (await betterAuth.$context).secretConfig;
  let checked = 0;
  let reencrypted = 0;
  let changed = 0;
  const unreadable: string[] = [];

  /** renew gives the new value, or undefined when it is up to date; write says if the row was still the same. */
  async function visit(name: string, renew: () => Promise<string | undefined>, write: (value: string) => Promise<boolean>) {
    checked += 1;
    let renewed: string | undefined;
    try {
      renewed = await renew();
    } catch {
      unreadable.push(name);
      return;
    }
    if (renewed === undefined) {
      return;
    }
    if (await write(renewed)) {
      reencrypted += 1;
    } else {
      changed += 1;
    }
  }

  const accounts = await db
    .select({
      id: account.id,
      userId: account.userId,
      providerId: account.providerId,
      accessToken: account.accessToken,
      refreshToken: account.refreshToken,
    })
    .from(account)
    .where(or(isNotNull(account.accessToken), isNotNull(account.refreshToken)));
  for (const row of accounts) {
    for (const column of ["accessToken", "refreshToken"] satisfies TokenColumn[]) {
      const stored = row[column];
      if (stored !== null) {
        await visit(
          `${row.providerId} ${column} of user ${row.userId}`,
          () => renewToken(key, stored),
          async (value) => {
            const { rowCount } = await db
              .update(account)
              .set({ [column]: value })
              .where(and(eq(account.id, row.id), eq(account[column], stored)));
            return rowCount === 1;
          },
        );
      }
    }
  }

  const secrets = await db.select().from(serviceSecret);
  for (const { userId, service, secret } of secrets) {
    const owner = { userId, service };
    await visit(
      `${service} secret of user ${userId}`,
      async () => {
        const plain = box.open(secret, owner);
        return box.isCurrent(secret) ? undefined : box.seal(plain, owner);
      },
      async (value) => {
        const { rowCount } = await db
          .update(serviceSecret)
          .set({ secret: value })
          .where(and(eq(serviceSecret.userId, userId), eq(serviceSecret.service, service), eq(serviceSecret.secret, secret)));
        return rowCount === 1;
      },
    );
  }
  return { checked, reencrypted, changed, unreadable };
}

async function renewToken(key: TokenKey, stored: string): Promise<string | undefined> {
  assertEncryptedToken(stored);
  const token = await symmetricDecrypt({ key, data: stored });
  const isCurrent = typeof key === "string" || stored.startsWith(`$ba$${key.currentVersion}$`);
  return isCurrent ? undefined : symmetricEncrypt({ key, data: token });
}
