import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE, DiscoveryModule } from "@nestjs/core";
import { ContractCheck } from "./contract.check.ts";
import { ContractGuard } from "./contract.guard.ts";
import { ContractInterceptor } from "./contract.interceptor.ts";
import { ErrorResponseFilter } from "./error-response.filter.ts";
import { createValidationPipe } from "./validation.ts";

@Module({
  imports: [DiscoveryModule],
  providers: [
    ContractCheck,
    { provide: APP_GUARD, useClass: ContractGuard },
    { provide: APP_INTERCEPTOR, useClass: ContractInterceptor },
    { provide: APP_FILTER, useClass: ErrorResponseFilter },
    { provide: APP_PIPE, useFactory: createValidationPipe },
  ],
})
export class ContractModule {}
