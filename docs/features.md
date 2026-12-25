# Additional features (#5)

**Status:** selected at M1. The selection may still change at M2 (#84) and is frozen afterwards.
Criteria are quoted from `area-additional_features.pdf` (v6.4.0). Architecture:
[ADR-0004](adr/0004-area-server-architecture.md), data: [data-model.md](data-model.md).

## Selection

| Id | Topic | Difficulty | Issue | Owner | State on 2026-12-12 |
| --- | --- | --- | --- | --- | --- |
| ENG-TEMPLATES | Shareable templates | 3 | #96 | @Ilhan-Davenne | Not started |
| SYS-OBS | Observability | 3 | #106 | @Aa-D-Wlter | Designed: Run and NodeRun in the data model |
| SEC-AUTH | Authentication hardening | 2 | #97 | @Ilhan-Davenne | Designed: Better Auth chosen |
| ENG-EXT | Extensible connectors | 2 | #94 | @gankkai404 | Designed: plugins and registry |
| ENG-ADMIN | Administration area | 2 | #91 | @gankkai404 | Designed: Admin module in ADR-0004 |
| SEC-CRYPTO | Encryption at rest | 2 | #98 | @PHILIPPEEwan | Designed: tokens encrypted by Auth |
| SYS-SECRETS | Secrets management | 1 | #108 | @Aa-D-Wlter | Started: settings come from the environment |
| SYS-HEALTH | Health checks | 1 | #104 | @PHILIPPEEwan | Implemented: `/health` names each dependency, `/health/live` for Compose |
| **Total** | | **16** | | | |

- **Points:** the subject asks for at least 2 × 4 members = 8. The selection takes 16, so a
  feature can fail without dropping below the minimum.
- **Domains:** software engineering 7, systems 5, security 4.
- **Owners:** two features each, 3 to 5 points per member. ENG-ADMIN was added when owners were
  set, on 2026-12-12.
- **M2:** at least a third of the points (6) must show observable progress. The shortest path is
  SYS-HEALTH, SYS-SECRETS, ENG-EXT and SEC-CRYPTO (6 points), which the MVP needs anyway: a
  stack to check, secrets to configure, connectors to add and tokens to store.
- **Security evidence:** SEC-AUTH and SEC-CRYPTO each get an evidence note following
  `area-security_evidence.pdf` (#47), in `docs/security/`.

## Why these

The product stores other people's access to their GitHub, Discord and Gmail accounts and acts
with it while nobody watches. The selection follows that risk:

- **Who may log in, and what a stolen database gives away:** SEC-AUTH and SEC-CRYPTO.
- **What leaks through the repository, images and logs:** SYS-SECRETS.
- **What happened while nobody watched, and what is broken now:** SYS-OBS and SYS-HEALTH.
- **Growing to 5 services without touching the engine:** ENG-EXT.
- **Supporting users without opening the database or seeing their tokens:** ENG-ADMIN, the Admin
  module ADR-0004 already plans.
- **Sharing a workflow without sharing the account behind it:** ENG-TEMPLATES, which tests that
  the data model really keeps workflows apart from credentials.

These are the parts of a real product that are easiest to get wrong and hardest to see from the
outside, which is what we want to practise.

## Acceptance criteria and where to observe them

"Where" is the plan until the feature is built. Each row becomes a command or a screen the
evaluator can run.

Each feature starts with the customer's words, quoted from the same document, then the need we
read behind them (#72).

### ENG-TEMPLATES: Shareable templates (3)

> "I want to share an automation without sharing my credentials."

**Need:** A user gives a working automation to someone else, who runs it with their own accounts.
Neither gets access to the other's services.

| Criterion | How it is shown | Where |
| --- | --- | --- |
| Export from the web client as one portable file with no credentials or tokens | Export a workflow, `grep` the file for the user's tokens | Web: workflow page. Server: export use case |
| Another user imports it and binds it to their own subscriptions | Second account imports the file and picks its own connections | Web: import screen |
| A missing subscription is reported by name, nothing is created | Import with no Discord connection: the error names Discord, the workflow count is unchanged | Server: import use case, one transaction |
| A tampered or invalid definition is rejected, nothing is created | Edit one value and break the structure, import both | Server: schema check, then the same validator as on save (#21) |
| The format is documented and versioned, with a policy for older versions | Read the format page | `docs/template-format.md` |

The file holds node types, parameters and links, and the services it needs, never a connection
id. Open: whether "tampered" covers a file that is still valid after the edit, which would need a
signature by the server.

### SYS-OBS: Observability (3)

> "I need to understand a workflow execution after it happened and see the product's behavior over
> time."

**Need:** A workflow runs while nobody watches. Its owner must find out later what ran, with which
data and where it failed. The team must see whether failures are increasing.

| Criterion | How it is shown | Where |
| --- | --- | --- |
| Every run writes a record: AREA, user, timing, nodes with inputs and outputs, outcome | Run the MVP workflow, read its record | Run and NodeRun, saved by `RunRepository` |
| Finished runs are never rewritten, and the enforcement is explained | Try to update a finished run in SQL and see it refused | PostgreSQL rule or trigger, on top of the append-only repository |
| Run count, failure rate and duration over HTTP, readable by a market tool | `curl /metrics` | Prometheus format, computed from the run table |
| A provisioned dashboard comes up with the stack, filled after a few runs | `docker compose up`, open Grafana | Prometheus and Grafana in `compose.yaml`, dashboard as a file |
| From the web client alone: how much it ran over a period, which AREA fails most | Open the statistics page | Web: history and statistics |
| History, metrics and web views read one single store | Show that `/metrics` and the pages query the run table | Observability module, read only (ADR-0004) |

Metrics are computed from the run table, not kept as separate counters, so the store stays single.

### SEC-AUTH: Authentication hardening (2)

> "Nobody must abuse our login callback, and a bot must not try passwords all night without
> resistance or evidence."

**Need:** An attacker must not take over an account through the login redirect or by guessing
passwords. Attempts are slowed and leave a trace, and the real user can still get in.

| Criterion | How it is shown | Where |
| --- | --- | --- |
| Redirect targets follow an exact allow list, with who controls it; a close but wrong target is rejected | Login with `redirect=https://area.example.evil` | Better Auth configuration, list in the environment |
| An unsolicited or replayed callback is rejected, and we explain what differs | Replay a captured callback URL | OAuth `state`, single use and bound to the session |
| Authorization code interception is mitigated, mechanism and limits explained | Exchange a stolen code without the verifier | PKCE |
| The same protections hold on the mobile login | Same attacks from the Android app | Flutter login flow with PKCE |
| Registration and login are rate limited, limits documented | Read the limits | Server configuration, documented in the evidence note |
| Over the limit: dedicated status and retry signal, with the attack loop used before | Rerun the loop | `429` with `Retry-After` |
| A legitimate user is never locked out for good, recovery stated | Wait for the window, log in | Time windows, no permanent lock |
| Limited attempts logged with address and time, never the password; two attack indicators documented | Read the log after the loop | Server logs, evidence note |

### ENG-EXT: Extensible connectors (2)

> "A new integration should not require rewriting the engine."

**Need:** A developer adds a service without touching the code that runs everyone's workflows, so
existing ones can't break.

| Criterion | How it is shown | Where |
| --- | --- | --- |
| Nodes follow one documented interface covering validation and execution | Read the interface | `@area/plugin-sdk` ([benchmark](tech-selection/backend.md)) |
| Node types register at startup, apart from execution logic, no dynamic loading of third-party code | Read the loader | Plugins compiled in the image, registry filled at startup |
| Adding the last node type did not change the engine | `git show --stat` on that commit | Only the plugin and its registration change |
| `HOWTOCONTRIBUTE.md` has a procedure, and a trivial node is added from it at the defense | Follow the procedure live | `HOWTOCONTRIBUTE.md` |
| A new component appears in `about.json` with no second catalogue and no change to the payload shape | `curl` the discovery endpoint before and after | Discovery endpoint (#41), read from the registry |

### ENG-ADMIN: Administration area (2)

> "Support must administer the product without opening the database or stealing user credentials."

**Need:** Support can find and stop a problem account or service. They never need the database or
see a token, and each change is traceable to a person.

| Criterion | How it is shown | Where |
| --- | --- | --- |
| An administrator role protects an administration area; a normal user is refused | Call an admin route as a normal user | `403` from the api, role checked at the entry point |
| Administrators inspect and disable users and services; a disabled user cannot authenticate, and AREA using a disabled service stop triggering | Disable a user and log in as them; disable GitHub and open a pull request | Admin through the Auth public interface; a service flag the engine reads (ADR-0004) |
| Administrators inspect user AREA without learning third-party tokens | Open a user's workflow as admin, look for the token | Admin through the Engine (`ListWorkflows`), never `ServiceConnection` |
| State-changing admin actions are audited with actor and time | Disable a user, read the audit log | Admin module, audit table |
| The admin area links to execution records instead of copying them, since SYS-OBS is selected | Follow a link from a user to their runs | Admin pages link to the SYS-OBS history |

### SEC-CRYPTO: Encryption at rest (2)

> "Assume an attacker obtains the database. Limit what the dump reveals."

**Need:** A stolen database must not let anyone act on users' GitHub, Discord or Gmail accounts.

**Limit:** The customer asks to limit what the dump reveals, but the criteria only require
encrypting tokens. The database also stores personal data from runs, such as email senders and
message contents ([data model](data-model.md)), and we do not plan to encrypt it.

| Criterion | How it is shown | Where |
| --- | --- | --- |
| What a dump exposed before encryption, and which data is sensitive | `pg_dump` before, kept in the evidence note | `docs/security/SEC-CRYPTO.md` |
| Third-party tokens encrypted with an authenticated cipher, ciphertext visible in the database | `SELECT` the token column | Auth module, `ServiceConnection` |
| The key lives outside the source, the repository and the database, provisioning documented | Show where the key comes from | Environment variable, listed in `.env.example` |
| No token, clear or encrypted, in the logs of a full run | Run the MVP workflow, `grep` the logs | Every service's logs |
| Key rotation documented, including data under the old key | Read the procedure | Evidence note |
| One altered byte is detected and the token refused | Edit one byte in SQL, run the workflow | Decryption fails on the authentication tag, the node fails with a clear error |

Better Auth can encrypt OAuth tokens (`encryptOAuthTokens`). Before relying on it, we check that
its cipher is authenticated and that a tampered token is refused, not silently used.

### SYS-SECRETS: Secrets management (1)

> "Prove secrets do not leak through source, images or logs."

**Need:** Someone who can read our repository, images or logs must find no usable key, and we can
prove it.

| Criterion | How it is shown | Where |
| --- | --- | --- |
| Secret scan over content and history is clean, or each old secret is documented as revoked | Run the scanner on the whole history | CI, and the command in `HOWTOCONTRIBUTE.md` |
| A complete `.env.example` documents every variable with a harmless placeholder | Read the file | `.env.example` at the root |
| A fresh clone configured from the example starts a running product | Clone, copy, `docker compose up` | README |
| Secrets reach containers through the environment, never committed files or baked images | Inspect the images | `compose.yaml`, Dockerfiles |
| No secret in any service log | `docker compose logs`, `grep` a full run | All services |

### SYS-HEALTH: Health checks (1)

> "Tell me which dependency is failing."

**Need:** When the product stops working, whoever runs it knows within a second which part is
down, without reading logs.

| Criterion | How it is shown | Where |
| --- | --- | --- |
| A machine-readable endpoint reports each dependency: database, auth providers, what runs the hooks | `curl /health` | `server/src/health/` |
| A required dependency down turns the answer into a failing status | Status code with the database down | `503` |
| The evaluator stops the database and sees it named | `docker compose stop db`, `curl /health` | Same endpoint |
| Bounded checks: answer within one second even when a dependency hangs | Time the call with a hung dependency | Checks run in parallel, each with its own timeout |
| No secret, connection string or stack trace exposed | Read the failing answer | Same endpoint |

| Dependency | Required | How it is checked | Down when |
| --- | --- | --- | --- |
| `database` | Yes | `select 1` on the server's own pool, at each call | No answer in 700 ms, connection refused, or an error |
| `hooks` | Yes | The state of the trigger scheduler | The last round failed (`ROUND_FAILED`), or none ended for the interval plus 5 minutes (`STALLED`) |
| `github`, `google` | No | `HEAD` on the provider's authorization host, at most every 30 s | No answer in 700 ms, no connection, or a 5xx |

- **Status:** `ok` (200), `degraded` (200, only an optional dependency is down) or `error` (503).
  Without GitHub or Google, accounts and the other services still work: they are optional.
- **`disabled`** is a dependency this server does not use: no OAuth client, `TRIGGER_POLL_SECONDS=0`,
  or no `DATABASE_URL`. It is never a failure.
- **After a database stop**, `hooks` goes down too at its next round, since it cannot read the
  workflows. It comes back at the first round that succeeds, up to `TRIGGER_POLL_SECONDS` after the
  database.
- **The route is public**, so it gives reason codes, never an error message, and a flood of calls
  does not reach the dependencies: at most one check of each runs at a time.
- **Not covered:** a server started while the database is down stops at the migrations, so nothing
  answers. Compose starts it only once the database is healthy.

The Compose health check of `api` uses `/health/live`, which only tests that the process answers.
With `/health`, a database stop would mark the server unhealthy too, and hide which one is failing.

The Android client calls this endpoint to check a typed server address (#36,
[ADR 0006](adr/0006-server-address-in-the-android-client.md)). It accepts `200` and `503` when the
body is a Health object, so the path and the `status` field stay stable when the detail per
dependency is added.
