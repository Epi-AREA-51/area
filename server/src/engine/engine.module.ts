import { Logger, Module } from "@nestjs/common";
import { Auth } from "../auth/auth.ts";
import { AuthModule } from "../auth/auth.module.ts";
import { DATABASE, type Database } from "../shared/database/database.module.ts";
import { plugins } from "../plugins.ts";
import { AuthCredentialStore } from "./adapters/auth/auth-credential-store.ts";
import { InMemoryWorkflowRepository } from "./adapters/in-memory/in-memory-workflow-repository.ts";
import { PostgresWorkflowRepository } from "./adapters/postgres/postgres-workflow-repository.ts";
import { WorkflowsController } from "./adapters/http/workflows.controller.ts";
import { NodeTypeRegistry } from "./adapters/registry/node-type-registry.ts";
import { CREDENTIAL_STORE, NODE_EXECUTOR, NODE_TYPE_CATALOG, WORKFLOW_REPOSITORY } from "./engine.tokens.ts";
import { SaveWorkflow } from "./inbound/save-workflow.ts";
import type { NodeTypeCatalog } from "./outbound/node-type-catalog.ts";
import type { WorkflowRepository } from "./outbound/workflow-repository.ts";

function pluginLogger(service: string): Logger {
  return new Logger(`plugin:${service}`);
}

@Module({
  imports: [AuthModule],
  controllers: [WorkflowsController],
  providers: [
    {
      provide: WORKFLOW_REPOSITORY,
      inject: [DATABASE],
      useFactory: (db: Database): WorkflowRepository =>
        db ? new PostgresWorkflowRepository(db) : new InMemoryWorkflowRepository(),
    },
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
    { provide: CREDENTIAL_STORE, inject: [Auth], useFactory: (auth: Auth) => new AuthCredentialStore(auth) },
    {
      provide: SaveWorkflow,
      useFactory: (repository: WorkflowRepository, catalog: NodeTypeCatalog) =>
        new SaveWorkflow(repository, catalog),
      inject: [WORKFLOW_REPOSITORY, NODE_TYPE_CATALOG],
    },
  ],
})
export class EngineModule {}
