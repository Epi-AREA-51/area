import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module.ts";
import { EngineModule } from "./engine/engine.module.ts";
import { HealthModule } from "./health/health.module.ts";
import { ContractModule } from "./shared/contract/index.ts";
import { DatabaseModule } from "./shared/database/database.module.ts";

@Module({
  imports: [ContractModule, DatabaseModule, HealthModule, AuthModule, EngineModule],
})
export class AppModule {}
