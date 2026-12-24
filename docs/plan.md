# Plan at the MVP (#59, #75)

Draft of 2026-12-14, for the team to check before Suivi 2 (Monday 2026-12-21). The subject asks
for an updated plan and, for each change, the evidence behind it and its cost (p.2, p.12).

## Where we are

| Deliverable | Issue | State |
| --- | --- | --- |
| Deployable product | #56 | Done: `podman compose up` |
| Workflow running end to end | #57 | Done: GitHub → condition → Discord → Gmail, see [below](#mvp-workflow) |
| Technical documentation | #58 | Done: [ADR-0004](adr/0004-area-server-architecture.md), [data model](data-model.md) |
| Progress on 6 of the 16 catalogue points | #60 | SYS-HEALTH, SYS-SECRETS, ENG-EXT started; SEC-CRYPTO designed |
| CI on every contribution | #42 | Done, on [Epitech's runners](ci.md) |
| OpenAPI covering the MVP | #61 | Done: every MVP route, served with Swagger UI, see [API contract](api-contract.md) |
| Android client | #36 | Done (#152), tested on a phone |

## Changes since M1

| Change | Evidence | Cost |
| --- | --- | --- |
| Android: Expo → Flutter ([ADR 0003](adr/0003-flutter-for-android.md)) | Rebuild 404 s → 82 s, APK 37 → 30 MB, JS packages 455 → 94 | Two front-end languages, nothing shared between clients; Expo skeleton thrown away after 3 days |
| CI on Epitech's self-hosted runners, no longer on a mirror | GitHub started the mirror's sync 2 to 8 h late, and #218 and #219 were merged unchecked | The workflow installs its own tools, such as the Android SDK, and Epitech can change the runners |
| ENG-ADMIN added, 14 → 16 points | 7 features could not give 4 members two each (p.10) | 2 more points for M3 |
| M2 limited to GitHub, Discord, Gmail ([catalogue](catalogue.md)) | M2 needs one workflow; the counts apply at Final | M3 must add 2 services and 7 components |
| PostgreSQL 18 → 19 | 19.0 released; same checks, same results | Checks run again |

Decisions taken since, none reversing M1: event deduplication
([ADR 0005](adr/0005-event-deduplication.md)), Discord through a channel webhook (#147), Drizzle
for migrations (#151), server address on Android
([ADR 0006](adr/0006-server-address-in-the-android-client.md)).

## What did not go to plan

- The task breakdown (#10) and method (#4) were never finished: the board has no dates, efforts
  or dependencies. The gaps below surfaced one week before the deadline, and no time was tracked.
- Branches are not protected: on 2026-12-13 two docs commits reached `dev` without review.

## MVP workflow

GitHub "pull request opened" → condition "base is `main`" → Discord message → email: a trigger,
one condition and two reactions (#57). Every piece is merged:

| Piece | Where | Issues, pull requests |
| --- | --- | --- |
| Save, validate and substitute | `SaveWorkflow`, `POST /workflows` | #20, #21, #24, #26 |
| GitHub trigger "pull request opened" | `plugins/github` | #177 |
| Condition | `plugins/logic` (`logic.condition`) | #155 |
| Discord and Gmail reactions | `plugins/discord`, `plugins/gmail` | #147, #149 |
| Workflow runner: nodes in order, condition branches, owner's credentials | `RunWorkflow` | #171 |
| Hooks: the worker polls the enabled workflows, no client open | `PollTriggers`, `TriggerScheduler` | #27, #172 |
| Event recorded once in PostgreSQL | `EventStore` | #151 |
| Services endpoint | `GET /about.json` | #18, #41, #175 |
| Accounts and service tokens on the server | Better Auth, `/connections` | #14, #164, #162 |

How to run it from the web client: [services.md](services.md#3-run-a-first-workflow). The tests
that show it: `server/src/engine/inbound/run-workflow.test.ts` (this shape: trigger, condition,
two reactions, both branches) and `server/src/engine/hooks.test.ts` (through the whole
application: a user connects Discord, saves and turns on a workflow, and a round of the worker
sends the message).

Still missing around it: runs are written to the logs, not saved nor shown (`RunRepository`,
SYS-OBS #106), and account confirmation (#12) is open.

## Plan to 2026-12-21

| By | What |
| --- | --- |
| Tue 12-15 | Open the missing issues, assign every M2 "Must", put dates on the board; merge #151 |
| Thu 12-17 | Accounts and tokens with Better Auth (#12, #14); GitHub Action, condition, runner |
| Fri 12-18 | Hooks (#27); services endpoint and OpenAPI (#18, #41, #61) |
| Sat 12-19 | Workflow created from the builder (#29), or the API if late; SYS-HEALTH and SEC-CRYPTO progress |
| Sun 12-20 | Full run on a clean stack, demo rehearsed |

If the full run is not ready, we show each piece on its own and say so (#71).

## After the MVP

- **12-22 → 01-03:** 2 more services and a second component per service; build the 8 features.
- **01-04 → 01-10:** every acceptance criterion observable ([features](features.md)), security
  evidence notes.
- **01-11 → 01-17:** accessibility audit, post-mortem, presentation.

## Risks

- **Unowned MVP pieces:** no end-to-end run on 12-21. Assign them on 12-15.
- **Better Auth late:** #14, SEC-AUTH and SEC-CRYPTO all wait on it.
- **Gmail in "Testing" mode:** tokens expire after 7 days. Reconnect before each demo.
- **Holidays:** availability unknown. Ask at the next meeting.
