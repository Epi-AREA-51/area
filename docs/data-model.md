# Data model (#8)

**Status:** draft, 2026-12-11. Architecture: [ADR-0004](adr/0004-area-server-architecture.md).
Persistence: [ADR-0001](adr/0001-postgresql-for-persistence.md).

## Scope

This document describes the domain data of the AREA server as designed in ADR-0004: which data exist,
which module owns and writes each of them, what each one is responsible for, and the rules that must
always hold. It is the input for the OpenAPI contract (#9), which needs to know which module acts on
which data.

Not covered yet:

- the exact SQL schema (tables, columns, indexes), written once the open decisions below are settled;
- the HTTP endpoints themselves, which belong to the OpenAPI contract (#9).

## Roles

| | Role | Woken up by |
| --- | --- | --- |
| **Workflow** | Data created by the user, stored in PostgreSQL | Nothing: it is read, it does not act |
| **Engine** | Code that validates and runs a workflow (the hexagon of ADR-0004) | The api or the worker |
| **api** | Entry point, process | The user |
| **worker** | Entry point, process | Third-party services and time (polling) |

The api and the worker play the same role towards the Engine: both are inbound adapters that call its
inbound ports. Only what knocks at the door changes.

Definition and execution are kept apart everywhere in the model: an Action is to a TriggerEvent what a
Workflow is to a Run. The first is defined once; the second is what happens each time.

## Main paths

### Saving a workflow

Triggered by the user clicking "Save" in the builder. No third-party service is contacted.

```
User clicks "Save"
  → api process (inbound adapter: HTTP controller)
    → Engine: inbound port SaveWorkflow (use case)
      → Domain: Workflow, the aggregate root
          checks its invariants with the rules (validator)
          holds its Nodes and Links
      → outbound port WorkflowRepository
        → PostgreSQL adapter (in-memory adapter in tests)
```

If an invariant fails, nothing is saved and the api returns the errors, each one pointing to a node by its name (#21).

### Running a workflow

Triggered by a third-party service, through the worker. No client needs to be open.

```
1. The worker detects an event at a third-party service (e.g. PR #1 opened on GitHub)
2. The worker calls the Engine's inbound port RunWorkflow
3. The Engine asks WorkflowRepository for the active workflows listening to this Action

For each workflow found:
  4. The Engine asks EventStore to record the event (event_id + workflow_id)
     and to say whether it is new, in a single operation
     → not new: nothing to do for this workflow, go to the next one
  5. The Engine creates a Run (running), and RunRepository saves it right away
  6. Each node runs:
       - NodeExecutor port: the NodeTypeRegistry runs the node type of the node's key,
         whose plugin calls the third-party service (Discord, Gmail…)
       - CredentialStore port (with Auth, #14): when the node type sets `credential: true`, the
         Engine gets the owner's token or webhook for the plugin's service from Auth and gives it
         to the plugin in `ctx.credential`. A service the owner has not connected, or a credential
         that cannot be read (a token that no longer decrypts or refreshes), fails the node
     A NodeRun records what the node produced, and RunRepository saves it after each node
  7. RunRepository saves the Run's final status (success or failed)
```

Why this order:

- The TriggerEvent key contains `workflow_id`, so the workflows must be known (step 3) before the event is recorded (step 4).
- Checking and recording the event are one atomic operation: two workers seeing the same event cannot both get "new".
- Runs are independent: a "not new" answer or a failure for one workflow does not stop the others.
- The Run is saved at creation and after each node, so a stop in the middle still leaves a trace showing how far the execution went.

How it is built today (#27, #57):

- The hook scheduler (`engine/adapters/scheduler`) calls the inbound port `PollTriggers` every `TRIGGER_POLL_SECONDS` (60 by default, 0 turns it off). `PollTriggers` reads every enabled workflow (`WorkflowRepository.listEnabled`) and calls its trigger's `poll` with the node's parameters, the owner's credential when the trigger needs one, and the date the workflow was turned on (`enabledAt`). Each occurrence goes to `RunWorkflow` (steps 4 and 6); an occurrence polled again is "not new".
- The scheduler runs in the `api` process: Compose has no `worker` service yet. A `worker` service would start the same image with the hooks on, and `api` would set `TRIGGER_POLL_SECONDS=0`. Running both at once stays safe, since EventStore answers "new" once.
- Runs are returned by `RunWorkflow` and written to the logs, not saved yet: `RunRepository` (steps 5 and 7) is still to build.

## Aggregates and ports

Rule: **one repository per aggregate root**, not one per table. A repository is an outbound port defined by the Engine's domain; adapters implement it (PostgreSQL in production, in memory in tests).

| Aggregate (root and content) | Repository | Why a separate aggregate |
| --- | --- | --- |
| Workflow, with its Nodes and Links | `WorkflowRepository` | Nodes and Links never exist without their workflow: the whole aggregate is loaded and saved through its root, which guarantees the invariants. |
| TriggerEvent | `EventStore` | Can exist without a Run (e.g. an event already seen). Single method: record the event and say whether it is new. |
| Run, with its NodeRuns | `RunRepository` | Different lifecycle from the Workflow: the history stays even if the workflow changes. |

Other outbound ports (not repositories):

| Port | Implemented by | Used when |
| --- | --- | --- |
| `NodeTypeCatalog` | `NodeTypeRegistry`, filled at startup with the plugins of `plugins/` | On save: kinds, parameters and published keys of each type (#20, #21, #24), invalid values (#201) |
| `NodeExecutor` | The same `NodeTypeRegistry` | Only while a node runs (step 6) |
| `CredentialStore` | An adapter that calls Auth | Only while a node that needs a token runs (step 6) |

## Entities

### Workflow (aggregate root)

- **Responsibility:** the definition of a workflow, created by the user and stored in PostgreSQL. As aggregate root, it holds its Nodes and Links and guarantees their invariants by calling the rules (validator) before saving.
- **Owner:** Engine, through the Workflow root and the SaveWorkflow use case.
- **Readers:** Engine (called by the api and the worker). Admin goes through the Engine (`ListWorkflows`), never through the table.
- **Lifecycle:** draft in the builder → saved (validated on "Save"), off → turned on and off by its owner (`EnableWorkflow`, `PATCH /workflows/{id}`). Turning it on is refused while a service its steps use is not connected (#203); turning it off is always accepted.
- **Invariants:** two nodes of the same workflow never share a name; no link points to a node that does not exist.
- **Structure rules (subject p.5, #20):** exactly one trigger; a linear chain; at most one condition, never nested; the condition has one or two successors, on different branches (`"true"`, `"false"`), and a branch left out means "do nothing"; the two branches never merge. The kind of each node (trigger, condition, action) comes from its NodeType. A workflow with no condition, or with a single reaction, stays valid. The Workflow root checks these rules with the others before saving.
- **Parameter values (#201):** on save, a blank value is refused, and each NodeType checks its own values (`validate`): a repository, an operator. A value holding a `{{ reference }}` is only known, and checked, at runtime.
- **Relations:** contains N Nodes and N Links; saved by `WorkflowRepository` as a whole.

### Node

- **Responsibility:** one step of a workflow; it names its NodeType and carries its parameters.
- **Owner:** Engine, through the Workflow root.
- **Identity:** a fixed name, unique within its workflow (not a position). Two nodes of different workflows may share a name. The name lets a validation error point to the right node (#21) and lets a published key such as `{{trigger.url}}` refer to it (#24).
- **Lifecycle:** never exists without its workflow; loaded and saved with it.
- **Relations:** belongs to one Workflow; refers to one NodeType by its key (e.g. `discord.send_message`), never by its class.

### Link

- **Responsibility:** connects two nodes of the same workflow.
- **Owner:** Engine, through the Workflow root.
- **Identity:** at most one link between two given nodes.
- **Lifecycle:** disappears as soon as one of its two nodes disappears.
- **Invariants:** a link never points to a node that does not exist. A link cannot see the other nodes, so the Workflow root enforces this rule.

### TriggerEvent (aggregate root)

- **Responsibility:** an occurrence of an Action, detected at a third-party service, for a workflow. Example: an occurrence of the Action "PR opened" (PR #1), detected on GitHub, for workflow 42.
- **Owner:** Engine, through `EventStore`. The worker detects the event and calls the Engine; the Engine records it.
- **Readers:** Engine; Observability for SYS-OBS (to confirm).
- **Identity:** `event_id` + `workflow_id`. Two workflows listening to the same repository each get their own TriggerEvent.
- **Lifecycle:** created first, when the event is detected. Can exist without a Run. Kept to know what has already been seen.
- **Invariants:** never two TriggerEvents with the same `event_id` + `workflow_id`; checking and recording happen in one operation.
- **Relations:** belongs to one workflow; causes at most one Run.
- **Sensitive data:** the content of the occurrence (PR title and author, mail subject or sender…). Personal data, not secrets.

### Run and NodeRun (aggregate root: Run)

- **Responsibility:** the log of one execution of a workflow, caused by a TriggerEvent. The Run executes nothing (the Engine's executor does): it records what happens, node by node, in its NodeRuns.
- **Owner:** Engine, through the Run root.
- **Readers:** Observability, which reads and never modifies (SYS-OBS).
- **Lifecycle:** `running` → `success` or `failed`. Stays in the database afterwards: it is the history the user reads.
- **Invariants:** a `running` Run only adds NodeRuns, it never modifies or removes one already saved; once `success` or `failed`, a Run never changes; a NodeRun never exists without its Run; two Runs are independent (one does not wait for the other, and one failing does not make the other fail).
- **Relations:** one Run for one Workflow and one TriggerEvent; contains N NodeRuns; saved by `RunRepository`.
- **Sensitive data:** node outputs (e.g. content of a message or a mail).

### ServiceConnection (Auth)

- **Responsibility:** links a user to a third-party service (their GitHub, Discord, Gmail account…) and keeps the token returned by that service.
- **Owner:** Auth. The Engine asks for a token; it never stores one.
- **Readers:** Engine, through `CredentialStore`, only while running a node that needs the token. Never Admin.
- **Invariants:** a token is never readable by a module other than Auth.
- **Sensitive data:** the OAuth token (SEC-SECRETS), stored encrypted (ADR-0001, ADR-0004, [SEC-CRYPTO](security/SEC-CRYPTO.md)).

### NodeType (Connectors)

- **Responsibility:** describes a type of trigger, condition or action (e.g. "PR opened", "Discord: send a message") and the code that runs it. Written as a `NodeTypeDefinition` of `@area/plugin-sdk`: `key`, `kind`, `params`, `secretParams`, `publishes`, `description` (fr, en) and `execute`. Adding a service means adding a plugin, without changing the Engine (ENG-EXT).
- **Owner:** Connectors, the plugins in `plugins/` (one pnpm package per service). It is code, not data written by the user: no table.
- **Identity:** a key such as `github.pr_opened` or `discord.send_message`, frozen once published.
- **Readers:** Engine, through the `NodeTypeRegistry`. It is filled once at startup from `server/src/plugins.ts` (ADR-0004), refuses a plugin that breaks a rule, and keeps each type by its key in memory. It answers both `NodeTypeCatalog` (validation) and `NodeExecutor` (execution). The domain knows the key, never the plugin.
- **Relations:** used by 0..N Nodes.

### User (Auth)

- **Owner:** Auth.
- To be detailed: see SEC-AUTH in Requirements and the open decisions.

## Example: the MVP workflow

The MVP workflow (#57): GitHub "PR opened" → condition "base is `main`" → Discord message, then Gmail
mail to the reviewer. Node names below are illustrative.

**After the user clicks "Save"** (definition, nothing has happened yet):

- one Workflow, owned by the user;
- its Nodes: the trigger, the condition, the Discord node and the Gmail node, each with its name and parameters (`repository`, `content`, `to`…);
- the Links between them.

**At 10:00, PR #1 ("Fix login", towards `main`); at 10:05, PR #2 ("Add tests", towards `dev`).**
What exists at 10:06 (execution):

| Data | PR #1 | PR #2 |
| --- | --- | --- |
| TriggerEvent (`event_id` + `workflow_id`) | yes | yes |
| Run | yes, `success` | yes, `success`: the condition answered no and its "no" branch is empty |
| NodeRuns | trigger (publishes `title`, `url`, `author`, `base`, `number`), condition (true), Discord (publishes `message_id`), Gmail (publishes `message_id`) | trigger, condition (false) |

Nothing created at 10:06 existed at "Save" time: the PR titles and the Discord message URL live in
TriggerEvent and NodeRun, never in Node.

## Requirements

| Requirement | Source | Model category | Port / module | What it imposes |
| --- | --- | --- | --- | --- |
| SYS-OBS | Feature chosen for M2 | Run / NodeRun | `RunRepository` / Engine writes, Observability reads | A finished Run never changes. Observability reads and never modifies. |
| SEC-AUTH | Feature chosen for M2 | User | "Identity provider and OAuth" port, one adapter per provider / Auth | Authentication happens at the entry point (api), not in the Engine. A disabled user: the Engine stops triggering their workflows and `CredentialStore` refuses their tokens. To be detailed. |
| SEC-SECRETS | Feature chosen for M2 | ServiceConnection | `CredentialStore` / Auth | Tokens are encrypted in the database. Only Auth keeps them; the Engine gets them only while running a node; Admin never sees them. Personal data in TriggerEvent and NodeRun are not secrets but must still be protected (GDPR). |
| ENG-EXT | Feature chosen for M2 | NodeType | NodeType port / Connectors | Adding a service (e.g. Notion) means adding and registering an adapter, without changing the Engine. |
| Validation errors shown in the builder | #21 | Node, Workflow | SaveWorkflow, validator rule / Engine | Each node has a fixed name, unique in its workflow, so an error points to the right node even after another node is inserted. |
| Published keys (`{{trigger.url}}`) | #24 | Node | Key resolver rule / Engine | A key refers to a node by its name, not its position. If the node is deleted, the error is explicit (`UNDECLARED_REFERENCE`) instead of silently wrong data. |

## Decisions taken

| Decision | Why | Rejected alternative |
| --- | --- | --- |
| A condition may have a single branch; the branch left out does nothing | The MVP workflow notifies nobody for a pull request towards another branch | Two branches always, with a node that does nothing |
| Three aggregates (Workflow, TriggerEvent, Run), one repository each | Nodes and Links never exist without their workflow; TriggerEvent can exist without a Run; Run history must survive workflow changes | One repository per table |
| The Workflow root guarantees its invariants before saving | A Node or a Link alone cannot see the other nodes | Checking each part separately |
| A node is identified by a fixed name, unique in its workflow | Errors (#21) and published keys (#24) must keep pointing to the right node | Its position in the workflow |
| TriggerEvent key is `event_id` + `workflow_id` | Each workflow listening to the same event gets its own occurrence | `event_id` alone (the POC's key, which would let one workflow "consume" the event for the others) |
| Recording an event and knowing whether it is new is one atomic operation | Two workers seeing the same event cannot both run it (answers ADR-0004 "two workers on the same event") | Check first, then write |
| "Not new": do nothing for that workflow | Someone already handles it; running again would send a second message and a second mail | Re-running the existing Run |
| At most one Run per TriggerEvent (0 or 1) | Follows from the key: one TriggerEvent per workflow | - |
| Workflows are looked up before the event is recorded | The key needs `workflow_id` | Recording the event first |
| Runs are independent | One failing service must not block or fail another workflow | Sharing a Run between workflows |
| A "no" answer of a condition still creates a Run, `success`, with the NodeRuns of the trigger and the condition (#57) | The history shows that the event was seen and why nothing was sent | No Run when the chosen branch is empty, which looks like a missed event |
| A finished Run never changes; the Engine writes, Observability reads | Reliable history (SYS-OBS) | - |
| The Run is saved at creation and after each node; a running Run only adds NodeRuns | A stop in the middle leaves a trace of how far the execution went | Saving only at the end (nothing left after a crash) |
| Tokens are owned by Auth and lent through `CredentialStore` | Admin must never see tokens; the Engine only needs them while running a node | Engine storing tokens |
| A Node refers to its NodeType by a key; the `NodeTypeRegistry`, filled at startup, maps keys to the node types of the plugins | Several plugins are active at once and the domain must not import any of them (ENG-EXT: a new service is one plugin plus one line in `server/src/plugins.ts`) | The domain choosing the plugin itself |
| NodeType is code only: plugins compiled in the image, loaded at startup, no table (#155) | A type is code; a table would be a second source that can disagree with it | A `node_types` table |
| Trigger, condition and action are all Nodes; their NodeType gives the `kind` (#155) | The structure rules read the kind, without special nodes | A separate trigger entity |
| A service credential (webhook, token) is kept by Auth and given to the node in `ctx.credential` when it runs, never a parameter of the workflow (#169, #173) | Stored once per user, encrypted, refreshed by Auth; workflows hold no secret | A secret parameter in each node, stored in clear in the workflow (the MVP's first version, #159) |
| A workflow is turned on only when its owner has connected every service its steps use (#203). Otherwise `PATCH /workflows/{id}` and `POST /workflows` with `enabled: true` answer 400, with one `SERVICE_NOT_CONNECTED` issue per service: its `path` is the first node using the service, its message names it. A connection whose credential cannot be read counts as not connected | An enabled workflow that can never run looks active to the user, and nothing tells them why it does nothing | A warning: the workflow turns on and the answer lists the services, which a client can ignore |

The atomic deduplication is detailed in [ADR-0005](adr/0005-event-deduplication.md); data ownership will be added to ADR-0004
("Communication between modules").

## Open decisions

| Question | What it affects |
| --- | --- |
| Which data structure holds the two successors of the condition? The shape is fixed by #20 (two successors, no nesting, no merge); only the representation is open. | Links, RunWorkflow, OpenAPI contract |
| Is the draft stored on the server or only in the client? | Workflow lifecycle, validation status (#21) |
| Does a running execution follow the old or the new version of an edited workflow? Should a Run keep a copy of the definition? | Workflow, Run |
| What makes a workflow unique, and what identifies a Run? | Workflow, Run |
| Does the worker poll GitHub once when several workflows watch the same repository? | Hooks, API rate limits |
| Should the content of an event be stored in full, and for how long? | TriggerEvent, NodeRun, GDPR |
| ServiceConnection cardinalities: several GitHub accounts per user? Shared between workflows? State when a Gmail token expires? | ServiceConnection |
| What does deleting a user (GDPR) delete? | User, ServiceConnection, Workflow, Run |

## Known limits

Accepted for the MVP:

- **Worker stopping between steps 4 and 5.** The event is recorded as seen but no Run exists yet. At the next poll the event is "not new", so nobody runs it: the event is lost without a trace. Rare; to fix later.
- **Server restarting during step 6.** The Run stays in `running`, with the NodeRuns of the nodes already finished. Not ideal, but the user can see how far the execution went. The Run is not resumed: resuming could send a message or a mail twice.
- **Service disconnected after the workflow was turned on.** The workflow stays on. If the trigger needs the service, the worker skips its poll and logs "Connect <service> on the Services page first"; if a later node does, the run fails at that node with the same error in its NodeRun. The check of #203 is only made when the workflow is turned on.

## Glossary

- **Definition / execution:** what exists when the user saves (Workflow, Node, Link) versus what is created each time an event happens (TriggerEvent, Run, NodeRun).
- **Aggregate:** a group of objects saved and loaded together (e.g. a Workflow with its Nodes and Links).
- **Aggregate root:** the object of an aggregate through which every change goes, and which guarantees its invariants.
- **Repository:** an outbound port that behaves like a collection of aggregates (find, save); one per aggregate root.
- **Port / adapter:** a port is an interface defined by the Engine's core; an adapter implements it (PostgreSQL, in memory, a connector…).
- **Occurrence:** one actual happening of an Action (PR #1 opened), as opposed to the Action type ("PR opened").
- **Invariant:** a rule that must never be false.
