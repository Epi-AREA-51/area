import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller.ts";
import { ContractModule } from "./shared/contract/index.ts";

@Module({
  imports: [ContractModule],
  controllers: [HealthController],
})
export class AppModule {}
