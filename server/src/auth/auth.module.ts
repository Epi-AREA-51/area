import { Logger, Module } from "@nestjs/common";
import { DATABASE, type Database } from "../shared/database/database.module.ts";
import { ConnectionsController } from "./adapters/http/connections.controller.ts";
import { InMemoryServiceSecretStore } from "./adapters/in-memory/in-memory-service-secret-store.ts";
import { PostgresServiceSecretStore } from "./adapters/postgres/postgres-service-secret-store.ts";
import { authConfigFromEnv } from "./auth-config.ts";
import { SessionGuard } from "./auth.guard.ts";
import { Auth } from "./auth.ts";
import { createBetterAuth } from "./create-better-auth.ts";
import { SecretBox } from "./secret-box.ts";

@Module({
  controllers: [ConnectionsController],
  providers: [
    {
      provide: Auth,
      inject: [DATABASE],
      useFactory: (db: Database) => {
        const logger = new Logger("Auth");
        const config = authConfigFromEnv(process.env, (message) => logger.warn(message));
        const secrets = db ? new PostgresServiceSecretStore(db) : new InMemoryServiceSecretStore();
        return new Auth(createBetterAuth(config, db), secrets, new SecretBox(config.secrets), config);
      },
    },
    SessionGuard,
  ],
  exports: [Auth, SessionGuard],
})
export class AuthModule {}
