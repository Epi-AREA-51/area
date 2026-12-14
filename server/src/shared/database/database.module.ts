// The PostgreSQL connection, when DATABASE_URL is set: Drizzle on a pg pool, with the migrations of
// server/drizzle applied at startup. Without DATABASE_URL (tests, a quick local run) DATABASE is
// undefined and the modules fall back to their in-memory adapters, so nothing is kept.

import { Global, Inject, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

export const DATABASE = Symbol("DATABASE");
const POOL = Symbol("POOL");

export type Database = NodePgDatabase | undefined;

const MIGRATIONS = new URL("../../../drizzle", import.meta.url).pathname;

class PoolCloser implements OnApplicationShutdown {
  readonly #pool: Pool | undefined;

  constructor(@Inject(POOL) pool: Pool | undefined) {
    this.#pool = pool;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.#pool?.end();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: POOL,
      useFactory: (): Pool | undefined => {
        const url = process.env["DATABASE_URL"];
        if (url === undefined || url === "") {
          new Logger("Database").warn("DATABASE_URL is not set: accounts, connections and workflows are kept in memory only");
          return undefined;
        }
        return new Pool({ connectionString: url });
      },
    },
    {
      provide: DATABASE,
      inject: [POOL],
      useFactory: async (pool: Pool | undefined): Promise<Database> => {
        if (!pool) {
          return undefined;
        }
        const db = drizzle(pool);
        await migrate(db, { migrationsFolder: MIGRATIONS });
        return db;
      },
    },
    PoolCloser,
  ],
  exports: [DATABASE],
})
export class DatabaseModule {}
