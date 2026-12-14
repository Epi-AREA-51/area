import { Module } from "@nestjs/common";
import { EngineModule } from "./engine/engine.module.ts";
import { HealthController } from "./health.controller.ts";
import { ContractModule } from "./shared/contract/index.ts";

@Module({
  imports: [ContractModule, EngineModule],
  controllers: [HealthController],
})
export class AppModule {}
