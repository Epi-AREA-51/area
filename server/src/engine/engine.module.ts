import { Logger, Module } from "@nestjs/common";
import { Auth } from "../auth/auth.ts";
import { AuthModule } from "../auth/auth.module.ts";
import { DATABASE, type Database } from "../shared/database/database.module.ts";
import { plugins } from "../plugins.ts";
import { AuthCredentialStore } from "./adapters/auth/auth-credential-store.ts";
import { InMemoryEventStore } from "./adapters/in-memory/in-memory-event-store.ts";
import { InMemoryWorkflowRepository } from "./adapters/in-memory/in-memory-workflow-repository.ts";
import { PostgresEventStore } from "./adapters/postgres/postgres-event-store.ts";
import { PostgresWorkflowRepository } from "./adapters/postgres/postgres-workflow-repository.ts";
import { AboutController } from "./adapters/http/about.controller.ts";
import { WorkflowsController } from "./adapters/http/workflows.controller.ts";
import { NodeTypeRegistry } from "./adapters/registry/node-type-registry.ts";
import { TriggerScheduler } from "./adapters/scheduler/trigger-scheduler.ts";
import {
  CREDENTIAL_STORE,
  EVENT_STORE,
  NODE_EXECUTOR,
  NODE_TYPE_CATALOG,
  WORKFLOW_REPOSITORY,
} from "./engine.tokens.ts";
import { PollTriggers } from "./inbound/poll-triggers.ts";
import { RunWorkflow } from "./inbound/run-workflow.ts";
import { EnableWorkflow } from "./inbound/enable-workflow.ts";
import { SaveWorkflow } from "./inbound/save-workflow.ts";
import type { CredentialStore } from "./outbound/credential-store.ts";
import type { EventStore } from "./outbound/event-store.ts";
import type { NodeExecutor } from "./outbound/node-executor.ts";
import type { NodeTypeCatalog } from "./outbound/node-type-catalog.ts";
import type { WorkflowRepository } from "./outbound/workflow-repository.ts";

function pluginLogger(service: string): Logger {
  return new Logger(`plugin:${service}`);
}

@Module({
  imports: [AuthModule],
  controllers: [AboutController, WorkflowsController],
  providers: [
    {
      provide: WORKFLOW_REPOSITORY,
      inject: [DATABASE],
      useFactory: (db: Database): WorkflowRepository =>
        db ? new PostgresWorkflowRepository(db) : new InMemoryWorkflowRepository(),
    },
    {
      provide: EVENT_STORE,
      inject: [DATABASE],
      useFactory: (db: Database): EventStore => (db ? new PostgresEventStore(db) : new InMemoryEventStore()),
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
      useFactory: (repository: WorkflowRepository, catalog: NodeTypeCatalog, executor: NodeExecutor, credentials: CredentialStore) =>
        new SaveWorkflow(repository, catalog, executor, credentials),
      inject: [WORKFLOW_REPOSITORY, NODE_TYPE_CATALOG, NODE_EXECUTOR, CREDENTIAL_STORE],
    },
    {
      provide: EnableWorkflow,
      useFactory: (repository: WorkflowRepository, executor: NodeExecutor, credentials: CredentialStore) =>
        new EnableWorkflow(repository, executor, credentials),
      inject: [WORKFLOW_REPOSITORY, NODE_EXECUTOR, CREDENTIAL_STORE],
    },
    {
      provide: RunWorkflow,
      useFactory: (events: EventStore, catalog: NodeTypeCatalog, executor: NodeExecutor, credentials: CredentialStore) =>
        new RunWorkflow(events, catalog, executor, credentials),
      inject: [EVENT_STORE, NODE_TYPE_CATALOG, NODE_EXECUTOR, CREDENTIAL_STORE],
    },
    {
      provide: PollTriggers,
      useFactory: (
        repository: WorkflowRepository,
        catalog: NodeTypeCatalog,
        executor: NodeExecutor,
        credentials: CredentialStore,
        runWorkflow: RunWorkflow,
      ) => new PollTriggers(repository, catalog, executor, credentials, runWorkflow),
      inject: [WORKFLOW_REPOSITORY, NODE_TYPE_CATALOG, NODE_EXECUTOR, CREDENTIAL_STORE, RunWorkflow],
    },
    TriggerScheduler,
  ],
  exports: [RunWorkflow, PollTriggers, TriggerScheduler],
})
export class EngineModule {}
