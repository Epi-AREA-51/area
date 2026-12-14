import { Logger, Module } from "@nestjs/common";
import { plugins } from "../plugins.ts";
import { InMemoryWorkflowRepository } from "./adapters/in-memory/in-memory-workflow-repository.ts";
import { WorkflowsController } from "./adapters/http/workflows.controller.ts";
import { NodeTypeRegistry } from "./adapters/registry/node-type-registry.ts";
import { NODE_EXECUTOR, NODE_TYPE_CATALOG, WORKFLOW_REPOSITORY } from "./engine.tokens.ts";
import { SaveWorkflow } from "./inbound/save-workflow.ts";
import type { NodeTypeCatalog } from "./outbound/node-type-catalog.ts";
import type { WorkflowRepository } from "./outbound/workflow-repository.ts";

function pluginLogger(service: string): Logger {
  return new Logger(`plugin:${service}`);
}

@Module({
  controllers: [WorkflowsController],
  providers: [
    { provide: WORKFLOW_REPOSITORY, useFactory: () => new InMemoryWorkflowRepository() },
    {
      provide: NodeTypeRegistry,
      useFactory: () =>
        new NodeTypeRegistry(plugins(), (service) => {
          const logger = pluginLogger(service);
          return {
            http: (input, init) => fetch(input, init),
            logger: {
              info: (message) => logger.log(message),
              warn: (message) => logger.warn(message),
              error: (message) => logger.error(message),
            },
          };
        }),
    },
    { provide: NODE_TYPE_CATALOG, useExisting: NodeTypeRegistry },
    { provide: NODE_EXECUTOR, useExisting: NodeTypeRegistry },
    {
      provide: SaveWorkflow,
      useFactory: (repository: WorkflowRepository, catalog: NodeTypeCatalog) =>
        new SaveWorkflow(repository, catalog),
      inject: [WORKFLOW_REPOSITORY, NODE_TYPE_CATALOG],
    },
  ],
})
export class EngineModule {}
