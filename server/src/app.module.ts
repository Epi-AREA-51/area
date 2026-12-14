import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module.ts";
import { EngineModule } from "./engine/engine.module.ts";
import { HealthController } from "./health.controller.ts";
import { ContractModule } from "./shared/contract/index.ts";
import { DatabaseModule } from "./shared/database/database.module.ts";

@Module({
  imports: [ContractModule, DatabaseModule, AuthModule, EngineModule],
  controllers: [HealthController],
})
export class AppModule {}
