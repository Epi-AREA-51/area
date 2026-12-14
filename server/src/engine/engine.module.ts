import { Module } from "@nestjs/common";
import { InMemoryNodeTypeCatalog } from "./adapters/in-memory/in-memory-node-type-catalog.ts";
import { InMemoryWorkflowRepository } from "./adapters/in-memory/in-memory-workflow-repository.ts";
import { WorkflowsController } from "./adapters/http/workflows.controller.ts";
import { DEMO_NODE_TYPES } from "./demo.ts";
import { NODE_TYPE_CATALOG, WORKFLOW_REPOSITORY } from "./engine.tokens.ts";
import { SaveWorkflow } from "./inbound/save-workflow.ts";
import type { NodeTypeCatalog } from "./outbound/node-type-catalog.ts";
import type { WorkflowRepository } from "./outbound/workflow-repository.ts";

@Module({
  controllers: [WorkflowsController],
  providers: [
    { provide: WORKFLOW_REPOSITORY, useFactory: () => new InMemoryWorkflowRepository() },
    { provide: NODE_TYPE_CATALOG, useFactory: () => new InMemoryNodeTypeCatalog(DEMO_NODE_TYPES) },
    {
      provide: SaveWorkflow,
      useFactory: (repository: WorkflowRepository, catalog: NodeTypeCatalog) =>
        new SaveWorkflow(repository, catalog),
      inject: [WORKFLOW_REPOSITORY, NODE_TYPE_CATALOG],
    },
  ],
})
export class EngineModule {}
