import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { CONTRACT_METADATA, type ContractDefinition } from "./contract.decorator.ts";

const contracts = new WeakMap<object, ContractDefinition>();

export function contractOf(request: object): ContractDefinition | undefined {
  return contracts.get(request);
}

@Injectable()
export class ContractGuard implements CanActivate {
  private readonly reflector: Reflector;

  constructor(reflector: Reflector) {
    this.reflector = reflector;
  }

  canActivate(context: ExecutionContext): boolean {
    const contract = this.reflector.get<ContractDefinition | undefined>(
      CONTRACT_METADATA,
      context.getHandler(),
    );
    if (contract && context.getType() === "http") {
      contracts.set(context.switchToHttp().getRequest<object>(), contract);
    }
    return true;
  }
}
