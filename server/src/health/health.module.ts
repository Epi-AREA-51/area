import { Logger, Module } from "@nestjs/common";
import type { Pool } from "pg";
import { AuthModule } from "../auth/auth.module.ts";
import { Auth } from "../auth/auth.ts";
import { TriggerScheduler } from "../engine/adapters/scheduler/trigger-scheduler.ts";
import { EngineModule } from "../engine/engine.module.ts";
import { POOL } from "../shared/database/database.module.ts";
import { CheckHealth } from "./check-health.ts";
import { HealthController } from "./health.controller.ts";
import { databaseProbe, hooksProbe, oauthProviderProbe } from "./probes.ts";

@Module({
  imports: [AuthModule, EngineModule],
  controllers: [HealthController],
  providers: [
    {
      provide: CheckHealth,
      inject: [POOL, TriggerScheduler, Auth],
      useFactory: (pool: Pool | undefined, scheduler: TriggerScheduler, auth: Auth) =>
        new CheckHealth(
          [
            databaseProbe(pool),
            hooksProbe(scheduler),
            oauthProviderProbe("github", auth),
            oauthProviderProbe("google", auth),
          ],
          new Logger("Health"),
        ),
    },
  ],
})
export class HealthModule {}
