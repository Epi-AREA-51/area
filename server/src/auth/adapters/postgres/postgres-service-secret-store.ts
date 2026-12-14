// PostgreSQL adapter of ServiceSecretStore, table service_secret.

import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { ServiceSecretStore } from "../../service-secret-store.ts";
import { serviceSecret } from "./schema.ts";

export class PostgresServiceSecretStore implements ServiceSecretStore {
  readonly #db: NodePgDatabase;

  constructor(db: NodePgDatabase) {
    this.#db = db;
  }

  async get(userId: string, service: string): Promise<string | undefined> {
    const rows = await this.#db
      .select({ secret: serviceSecret.secret })
      .from(serviceSecret)
      .where(and(eq(serviceSecret.userId, userId), eq(serviceSecret.service, service)));
    return rows[0]?.secret;
  }

  async put(userId: string, service: string, sealed: string): Promise<void> {
    await this.#db
      .insert(serviceSecret)
      .values({ userId, service, secret: sealed })
      .onConflictDoUpdate({
        target: [serviceSecret.userId, serviceSecret.service],
        set: { secret: sealed, createdAt: new Date() },
      });
  }

  async delete(userId: string, service: string): Promise<boolean> {
    const deleted = await this.#db
      .delete(serviceSecret)
      .where(and(eq(serviceSecret.userId, userId), eq(serviceSecret.service, service)))
      .returning();
    return deleted.length > 0;
  }

  async servicesOf(userId: string): Promise<readonly { service: string; createdAt: Date }[]> {
    return this.#db
      .select({ service: serviceSecret.service, createdAt: serviceSecret.createdAt })
      .from(serviceSecret)
      .where(eq(serviceSecret.userId, userId));
  }
}
