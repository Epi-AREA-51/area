import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PATH_METADATA } from "@nestjs/common/constants.js";
import { DiscoveryService, MetadataScanner, Reflector } from "@nestjs/core";
import { CONTRACT_METADATA, type ContractDefinition } from "./contract.decorator.ts";

export class ContractCheckError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`API contract check failed:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
    this.name = "ContractCheckError";
    this.problems = problems;
  }
}

@Injectable()
export class ContractCheck implements OnModuleInit {
  private readonly discovery: DiscoveryService;
  private readonly scanner: MetadataScanner;
  private readonly reflector: Reflector;

  constructor(discovery: DiscoveryService, scanner: MetadataScanner, reflector: Reflector) {
    this.discovery = discovery;
    this.scanner = scanner;
    this.reflector = reflector;
  }

  onModuleInit(): void {
    const problems = this.findProblems();
    if (problems.length > 0) {
      throw new ContractCheckError(problems);
    }
  }

  private findProblems(): string[] {
    const problems: string[] = [];
    for (const wrapper of this.discovery.getControllers()) {
      const instance: unknown = wrapper.instance;
      if (!instance || typeof instance !== "object") {
        continue;
      }
      const prototype = Object.getPrototypeOf(instance) as Record<string, unknown>;
      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler = prototype[name];
        if (typeof handler !== "function") {
          continue;
        }
        if (this.reflector.get<unknown>(PATH_METADATA, handler) === undefined) {
          continue;
        }
        const route = `${wrapper.name}.${name}`;
        const contract = this.reflector.get<ContractDefinition | undefined>(
          CONTRACT_METADATA,
          handler,
        );
        if (!contract) {
          problems.push(`${route} has no @Contract`);
        } else if (!contract.public && !contract.errors.includes(401)) {
          problems.push(`${route} is protected but its contract does not declare 401`);
        }
      }
    }
    return problems;
  }
}
