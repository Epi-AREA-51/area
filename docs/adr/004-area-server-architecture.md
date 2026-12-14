# ADR-004 — AREA server architecture

- **Date:** 2026-11-28
- **Status:** Proposed (to be validated by the group, Milestone 2)
- **Updated:** 2026-12-11, aligned with the [data model](../data-model.md)
- **Deciders:** AREA team (4 members)
- **Supersedes:** None

The AREA server will be a **modular monolith** whose engine follows a **hexagonal architecture** (ports and adapters), deployed as two processes, `api` and `worker`, built from the same code.

## Context

Three requirements of the project brief drive this choice:

- one installation serves every user: **one server, one database**;
- all business logic lives on the server and must be “isolated behind abstractions”;
- hooks detect Actions **with no client open**.

Complexity is concentrated in the **workflow engine**: validation, node execution, key substitution, condition, run recording. The other modules (accounts, subscriptions) are mostly CRUD. The team has 4 people and a few weeks.

## Decision criteria

The choice answers two separate questions that combine: **how to split and deploy the product**, and **how to organize the code inside a module**.

| Criterion | Why it matters here |
| --- | --- |
| Team size and duration | 4 people over a few weeks: setup cost must stay low |
| Engine testability | Test execution without a database or third-party API, in CI |
| ENG-EXT | A new connector must not modify the engine |
| SYS-OBS | A single store of execution records |
| Deployment | Reproducible Docker Compose, autonomous hooks |
| Work split | Clear boundaries to work in parallel and let each member defend their part |

## Alternatives: splitting and deployment

The modular monolith is chosen; the two other options are rejected **for this project**, not declared bad in general.

| Option | Principle | Advantages | Drawbacks for AREA | Verdict |
| --- | --- | --- | --- | --- |
| Classic monolith | One codebase with no internal boundaries | Simplest to start | The engine gets mixed with controllers and the database; hard to split the work | Rejected |
| **Modular monolith** | One codebase, independent modules (auth, engine, connectors, admin, observability), each with a public interface | Single deployment, no network between modules, one owner per module | Discipline needed to respect boundaries | **Chosen** |
| Microservices | One deployed service and one database per domain | Independent deployment and scaling | Network calls between services to secure and make robust; data spread with no shared transaction; conflicts with the single store required by SYS-OBS; too many pipelines for 4 people | Rejected |

Two vocabulary notes:

- **Kubernetes is not a reason to build microservices.** It is a deployment tool; a monolith runs well on it with several replicas.
- **The “services” in the brief (Gmail, Discord…) are external third-party APIs.** Calling them is an outbound HTTP call whatever the architecture; here we say “third-party services” and “internal modules”.

Had we chosen microservices, every workflow run would cross several services over the network, and tracing a run would require distributed tracing.

## Alternatives: internal organization of a module

Hexagonal is chosen for the engine. Hexagonal, Clean and Onion belong to the **same family**: the domain at the center, dependencies pointing toward it. They differ mostly in vocabulary and in the number of named layers.

| Option | Principle | Advantages | Drawbacks for AREA | Verdict |
| --- | --- | --- | --- | --- |
| Classic layers | Controller → service → repository | Simple, known by everyone | The engine depends directly on the database and third-party APIs: hard to test and extend | Chosen for simple modules only |
| **Hexagonal** | The core defines ports (interfaces), adapters implement them | Describes our need directly: plugging several implementations into one contract | Extra glue code; risk of over-engineering if ports are added everywhere | **Chosen for the engine** |
| Clean | Entities, use cases, adapters, frameworks in concentric circles | Domain testable without infrastructure | More named layers than we need | Rejected, principles kept |
| Onion | Domain model, domain services, application services, infrastructure outside | Clear separation of the domain | Same benefit as hexagonal, with more layers to justify | Rejected |

Onion's rings organize the **direction of dependencies**; they are not security layers. Authentication and authorization are handled at the application's entry point, whatever the option.

### Ports identified in AREA

| Port (core interface) | Adapters | Feature served |
| --- | --- | --- |
| Node types: `NodeTypeCatalog` (validation) and `NodeExecutor` (execution) | `NodeTypeRegistry`, filled at startup with the plugins of `plugins/` | ENG-EXT |
| Workflow, event and run repositories | PostgreSQL, or in memory for tests | SYS-OBS, tests |
| Identity provider and OAuth | One per provider | SEC-AUTH |
| Trigger (hook) | Polling, webhook | Common base |
| Inbound API | HTTP controllers described in OpenAPI | Common base |

## Decision

We choose a **modular monolith** for splitting, and a **hexagonal architecture** for the engine, where the complexity lives. Simple modules (accounts, subscriptions) stay in classic layers.

```mermaid
flowchart TB
    web["Web client (React)"] -- HTTP --> api
    mobile["Mobile client"] -- HTTP --> api

    subgraph server["AREA server: modular monolith"]
        api["api process<br/>HTTP, described in OpenAPI<br/>auth, builder, admin, history"]
        worker["worker process<br/>hooks, no client open<br/>workflow execution"]
        auth["Auth<br/>accounts, OIDC"]
        engine["Engine<br/>hexagonal core"]
        connectors["Connectors<br/>plugins/* packages<br/>on @area/plugin-sdk"]
        admin["Admin<br/>role, audit"]
        obs["Observability<br/>runs, metrics"]
        api --> engine
        worker --> engine
        connectors -. implements .-> engine
    end

    server -- reads and writes --> db[("PostgreSQL (single database)")]
    connectors -- outbound calls --> tp["Third-party APIs"]
    obs -- metrics --> mon["Prometheus + Grafana"]
```

Both processes come from the same code and share the same database: `api` answers the clients, `worker` runs the hooks and executes workflows with no client open. Modules call each other through their public interfaces. The Connectors module is not a neighbor of the engine: it is the set of plugins in `plugins/`, one pnpm package per service (`plugins/logic`, `plugins/discord`, `plugins/gmail`). A plugin depends only on `@area/plugin-sdk` (`packages/plugin-sdk`), so it cannot import the engine: the boundary is guaranteed by the dependencies between packages. At startup, `api` or `worker` reads the list in `server/src/plugins.ts`; the `NodeTypeRegistry` checks each plugin (`checkPlugins`, a refused plugin stops the startup) and keeps its node types by key, in memory.

### Engine organization

```mermaid
flowchart TB
    http["HTTP controllers<br/>inbound adapter, api process"] -- call --> inports
    sched["Hook scheduler<br/>inbound adapter, worker process"] -- call --> inports

    subgraph engine["Engine (hexagon)"]
        inports["Inbound ports: the use cases<br/>SaveWorkflow · EnableWorkflow · RunWorkflow · ListRuns"]
        domain["Domain (the core)<br/>Entities: Workflow, Node, TriggerEvent, Run, NodeRun<br/>Rules: validator, key resolver, executor"]
        outports["Outbound ports: defined by the core<br/>WorkflowRepository · EventStore · RunRepository<br/>NodeTypeCatalog · NodeExecutor · CredentialStore"]
        inports --> domain --> outports
    end

    pg["PostgreSQL<br/>or in memory"] -- implement --> outports
    registry["NodeTypeRegistry<br/>filled at startup"] -- implements --> outports
    plugins["Plugins: plugins/*<br/>logic, Discord, Gmail…"] -- loaded by --> registry
    plugins -- depend only on --> sdk["@area/plugin-sdk<br/>NodeTypeDefinition · definePlugin · checkPlugins"]
    tokens["Tokens<br/>encrypted in DB"] -- implement --> outports
```

The bottom arrows point up: adapters depend on the ports defined by the core, never the reverse. The registry is one object behind two ports: `SaveWorkflow` asks `NodeTypeCatalog` for the kinds, parameters and published keys of each type, and `RunWorkflow` asks `NodeExecutor` to run a node by its key. Validation and execution therefore read the same source. In tests, PostgreSQL and the plugins are replaced by in-memory adapters and fake executors, without touching the domain; each plugin is tested on its own with a fake HTTP client.

### Communication between modules

A module calls another only through its **public interface**, never by reading its tables or internal code, and no dependency goes both ways.

| Caller | Callee | Why | Through |
| --- | --- | --- | --- |
| Admin | Engine | Inspect a user's workflows and runs without seeing their tokens | Engine inbound ports (`ListWorkflows`, `ListRuns`) |
| Admin | Auth | Disable a user | Auth public interface |
| Engine | Auth | Get a user's token for a service | Outbound port `CredentialStore`, whose adapter calls Auth |
| Observability | Engine | Read runs for history, statistics and metrics | Run read interface |

- **Auth does not call the engine.** A disabled user is a flag: the engine stops triggering their workflows, and `CredentialStore` refuses to provide their tokens.
- **The engine writes runs; Observability reads them and never modifies them.** Only one module writes to the single store required by SYS-OBS.
- **A service disabled by Admin is a catalog flag** that the engine reads when selecting which workflows to trigger.

Rejected alternative: letting modules read each other's tables directly. It is faster to write, but it couples modules, exposes tokens to Admin and makes run immutability impossible to guarantee. The rule is checked in code review, or by a linter rule on imports.

### Data ownership

Each piece of data has exactly one module allowed to write it; the others go through that module's interface. Details in the [data model](../data-model.md).

| Data | Owner (only writer) | Readers |
| --- | --- | --- |
| Workflow, with its Nodes and Links | Engine, through the Workflow aggregate root | Admin through `ListWorkflows` |
| TriggerEvent | Engine, through `EventStore` (the worker detects, the Engine records) | Engine |
| Run, with its NodeRuns | Engine, through the Run aggregate root | Observability (read only), Admin through `ListRuns` |
| ServiceConnection (OAuth tokens) | Auth | Engine through `CredentialStore`, only while running a node; never Admin |
| User | Auth | Admin through the Auth public interface |
| NodeType | Plugins in `plugins/` (code loaded at startup, no table) | Engine, through the `NodeTypeRegistry` |

## Accepted consequences

**Positive**

- The engine is tested with in-memory adapters, without a database or third-party API, which serves CI.
- Adding a service = adding a plugin package and one line in `server/src/plugins.ts`, without touching the core: this is the evidence ENG-EXT expects.
- History, metrics and web views read the same database, as SYS-OBS requires.
- A single Docker Compose deployment, easy to reproduce.
- If a module ever had to become a separate service, its boundaries already exist.

**Negative**

- More glue code: interfaces, mapping between domain objects and tables.
- The core must never import an adapter; to be checked in code review (or by a linter rule on imports).
- The `api` and `worker` processes share the database: concurrency between them (two workers on the same event) must be handled. This is answered by [ADR-0005](0005-event-deduplication.md) (event deduplication): recording an event and knowing whether it is new is one atomic operation.
- Simple modules in classic layers create two styles in the code; the rule must be documented in HOWTOCONTRIBUTE.md.
