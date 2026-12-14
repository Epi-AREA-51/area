# Plan at the MVP (#59, #75)

**Status:** draft of 2026-12-14 by @PHILIPPEEwan, for the team to check before Suivi 2 on Monday
2026-12-21. Facts come from the repository, the issues and the
[project board](https://github.com/orgs/EpitechPGE3-2026/projects/694). Owners marked "to assign"
are decided at the next team meeting, not here.

The subject asks for "an updated plan and a written analysis of meaningful changes": for each
change, the evidence that caused it and the cost of the decision (p.2, p.12).

| Milestone | Date | Issues open / closed on 2026-12-14 |
| --- | --- | --- |
| M1 Plan | Mon 2026-11-30 | 7 / 16 |
| M2 MVP | Mon 2026-12-21 | 25 / 21 |
| M3 Final | Sun 2027-01-17, 23:42 | 61 / 0 |

## Where the MVP stands

| Deliverable (subject p.12) | Issue | State on 2026-12-14 |
| --- | --- | --- |
| Reproducibly deployable product | #56, #39, #40 | Done: `podman compose up` serves the server and the web client and builds the APK |
| Workflow running end to end | #57 | **Not yet.** See [below](#the-mvp-workflow-is-the-main-risk) |
| First technical documentation | #58 | Done: [ADR-004](adr/004-area-server-architecture.md), [data model](data-model.md) |
| Updated plan and analysis of changes | #59, #75 | This document |
| Progress on a third of the catalogue points | #60 | 2 of the 6 planned points have started, see [features](#catalogue-progress-60) |
| Tests on important behaviours | #73 | In progress: engine, contract layer, connectors, Android client |
| Lint, tests and build on every contribution | #42, #132 | Done, on a mirror ([CI](ci.md)) |
| OpenAPI served, covering the MVP endpoints | #61 | Served at `/openapi.json`, covers `/health` only |
| Android client with a server address | #36 | Done (#152), tested on a phone |

## What changed since M1

| Date | Change | Kind |
| --- | --- | --- |
| 2026-12-09 | PostgreSQL 18 → 19 | Version bump, re-checked |
| 2026-12-12 | Android client: Expo → Flutter | Reversed decision |
| 2026-12-12 | CI runs on a mirror repository | Forced by access rights |
| 2026-12-12 | ENG-ADMIN added: 14 → 16 points | Selection change |
| 2026-12-08 | M2 limited to the services of one workflow | Scope decision |
| 2026-12-12 to 13 | Decisions the M1 documents left open | Additions, no reversal |

### Android client: Expo → Flutter

- **Before:** [ADR 0002](adr/0002-react-and-expo-for-clients.md) chose React Native + Expo for
  Android so both clients would share one component model.
- **Evidence:** building the Compose stack (#39, #40) on Expo. Same laptop, release APK, from
  `mobile/Dockerfile` ([ADR 0003](adr/0003-flutter-for-android.md)):

  | | Expo SDK 58 | Flutter 3.50 |
  | --- | --- | --- |
  | Rebuild after a one-line change | 404 s | 82 s |
  | APK size | 37 MB | 30 MB |
  | JavaScript production packages in the workspace | 455 | 94 |

  The decision matrix had already scored Flutter higher on both Android criteria. It lost only
  on web criteria, and the web client stays React.
- **Decision:** Flutter for Android, React 19 + Vite for the web.
- **Cost:**
  - Two languages on the front end (TypeScript and Dart). Nothing is shared between the clients.
    API types and translations are kept twice.
  - The mobile image installs Flutter, the Android SDK and the NDK itself, pinned and checked,
    because no published image ships Flutter 3.50.
  - The Expo skeleton and its part of the Compose stack, added on 2026-12-09, were replaced three
    days later. The hours were not tracked, see
    [what did not happen](#what-did-not-happen-as-planned).

### CI on a mirror repository

- **Before:** the plan (#42) assumed GitHub Actions on the Epitech repository.
- **Evidence:** the team has no admin rights on the Epitech repository ([CI](ci.md)).
- **Decision:** a mirror the team owns ([Epi-AREA-51/area](https://github.com/Epi-AREA-51/area))
  copies the repository every 5 minutes, runs the checks and posts their status back on each
  commit ([CI](ci.md)).
- **Cost:**
  - A result can come up to 5 minutes after a push.
  - A second repository to maintain.
  - A personal access token with write access to commit statuses, stored as a secret on the mirror.

### ENG-ADMIN added to the catalogue selection

- **Before:** 7 features, 14 points ([features](features.md)).
- **Evidence:** when owners were set on 2026-12-12, 7 features could not give each of the 4
  members two features (fair distribution, subject p.10, #69).
- **Decision:** ENG-ADMIN (2 points) added, owned by @gankkai404. 16 points, against a minimum
  of 8.
- **Cost:** 2 more points to deliver by M3. The margin over the minimum grows from 6 to 8 points,
  so one feature can still fail without dropping below it.

### M2 limited to the services of one workflow

- **Decision (meeting of 2026-12-08):** at M2, only GitHub, Discord and Gmail, one component
  each: exactly what the MVP workflow needs ([catalogue](catalogue.md)).
- **Evidence:** M2 asks for one workflow running end to end. The counts of 5 services and 10
  components apply to the final product. A component counts only once both clients offer it.
- **Cost:** M3 must add 2 services (Google Calendar and one still to choose) and at least 7
  components, in 4 weeks that include the holidays.

### PostgreSQL 18 → 19

- **Evidence:** 19.0 came out after the comparison. On 2026-12-09 the same checks gave the same
  results on it ([ADR 0001](adr/0001-postgresql-for-persistence.md)).
- **Cost:** running the persistence checks again.

### Decisions the M1 documents left open

None of these reverses a decision. They are listed so that the plan matches the code.

| Decision | Where |
| --- | --- |
| Two workers never handle the same event twice: event key recorded first | [ADR 0005](adr/0005-event-deduplication.md), #28 |
| Drizzle ORM on the `pg` driver, migrations generated by drizzle-kit | #151, approved, not merged |
| Discord: a channel's incoming webhook, not a bot token | #147 |
| Gmail: the connector gets a valid token, refreshing it belongs to the credential store (#14) | #149 |
| Connectors stay in `server/src/connectors/` until ENG-EXT moves them to plugins in M3 | #147 |
| The Android client asks for the server address and checks it with `GET /health` | [ADR 0006](adr/0006-server-address-in-the-android-client.md), #36 |

## What did not happen as planned

- **The task breakdown was never finished.** #10 (every task scheduled, assigned, with its
  dependencies) and #4 (method and tools) are still open. The board has 131 issues with a status
  and a MoSCoW priority, but none has a start date, target date or effort, and no M2 issue
  records what blocks it.
  - **Consequence:** the gaps in the MVP workflow below only became visible one week before the
    deadline. No time was recorded, so the cost of the changes above can be given in work done,
    not in hours.
- **Other M1 issues still open:** #9 (OpenAPI draft), #67, #68, #69, #72.
- **Branches are not protected.** Without admin rights, nothing stops a direct push. On
  2026-12-13 two documentation commits reached `dev` without a pull request.

## The MVP workflow is the main risk

The workflow (#57): GitHub "pull request opened" → condition "base is `main`" → Discord message
→ email ([catalogue](catalogue.md)).

| Piece | Issue | Owner | State on 2026-12-14 |
| --- | --- | --- | --- |
| Save a workflow, validate it, substitute values | #20, #21, #24, #26 | @Aa-D-Wlter, @gankkai404 | Engine on `dev`, in memory |
| Event recorded once, in PostgreSQL | #28, #150 | @Aa-D-Wlter | Approved, not merged (#151) |
| Discord REAction | #146 | @Aa-D-Wlter | On `dev` (#147) |
| Gmail REAction | #148 | @Aa-D-Wlter | On `dev` (#149) |
| Accounts and local login | #12 | @Ilhan-Davenne | Web pages merged (#145), no server endpoint |
| Connect a service, store its token | #14 | @Ilhan-Davenne | Not started |
| Web workflow builder | #29 | @Ilhan-Davenne | Page exists (#145) |
| Server exposes services and components | #18, #41 | to assign | Not started |
| **GitHub "pull request opened" Action** | **none** | to assign | **No issue** |
| **Condition node and the code that runs a workflow** | **none** | to assign | **No issue** |
| Hooks start workflows with no client open | #27 | to assign | Not started; webhook or polling undecided |
| Missing values at runtime, undefined cases | #23, #25 | to assign | Not started |

Both reactions are ready. The trigger, the condition and the code that runs a workflow are not:
five rows have no owner and two have no issue. Better Auth sits under #12, #14 and two features (SEC-AUTH, SEC-CRYPTO): if it slips, they all
slip.

## Updated plan to the MVP

Proposed for the meeting. Dates are targets, the owners of new issues are set there.

| By | What | Issues | Depends on |
| --- | --- | --- | --- |
| Tue 12-15 | Open the missing issues, assign every M2 "Must", add target dates on the board | #10, new | — |
| Tue 12-15 | Merge the PostgreSQL adapter, already approved | #151 | — |
| Thu 12-17 | Accounts and service connection on the server, Better Auth in place | #12, #14 | — |
| Thu 12-17 | GitHub Action, condition node, workflow runner | new | #151 |
| Fri 12-18 | Hooks detect a new pull request (polling unless a public URL is available) | #27 | GitHub Action |
| Fri 12-18 | Services exposed and documented in OpenAPI | #18, #41, #61 | Runner |
| Sat 12-19 | Workflow created from the web builder, or through the API if the builder is late | #29, #19 | #18 |
| Sat 12-19 | Catalogue progress: SYS-HEALTH database check, SEC-CRYPTO evidence started | #104, #98 | #151, #14 |
| Sun 12-20 | Full run on a clean `podman compose up`, demo rehearsed | #57, #56 | All above |
| Mon 12-21 | Suivi 2. Last chance to change the catalogue selection | #84 | — |

If the end-to-end run is not ready by Sunday, we show each piece working on its own and say so at
the review instead of hiding it (#71).

### Catalogue progress (#60)

The 6 points planned for M2 ([features](features.md)):

| Feature | Points | Owner | Observable today | Planned for 12-21 |
| --- | --- | --- | --- | --- |
| SYS-HEALTH | 1 | @PHILIPPEEwan | `/health`, Compose health checks | Database named in `/health`, `503` when it is down |
| SYS-SECRETS | 1 | @Aa-D-Wlter | Settings from the environment | To confirm with the owner |
| ENG-EXT | 2 | @gankkai404 | `NodeType` port and its contract, used by both connectors (#147) | To confirm with the owner |
| SEC-CRYPTO | 2 | @PHILIPPEEwan | Design only | Evidence note, "before" dump, Better Auth cipher checked |

## Plan to the final product

From 2026-12-22 to 2027-01-17. To be detailed on the board once M2 is delivered (#10, #63).

| Weeks | What |
| --- | --- |
| 12-22 → 01-03 | Google Calendar and the fifth service, a second component per service (#16, #17, #82). Build the 8 features; ENG-TEMPLATES has not started |
| 01-04 → 01-10 | Every feature's acceptance criteria observable ([features](features.md)), security evidence notes (#47), demo workflow with 4 reactions |
| 01-11 → 01-17 | Accessibility audit of both clients, post-mortem, final planning artifacts (#63), presentation |

Holidays fall in the first two weeks. Each member's availability is not known yet and must be
asked at the next meeting.

## Risks

| Risk | Effect | What we do |
| --- | --- | --- |
| The MVP workflow pieces without an owner | No end-to-end run on 12-21 | Assign them on 12-15, show pieces separately if late |
| Better Auth not in place | #14, SEC-AUTH and SEC-CRYPTO all wait | Do #12 and #14 first |
| Google project in "Testing" | Gmail refresh tokens expire after 7 days, hooks stop | Reconnect before each demo, or publish the app |
| Most catalogue work left for M3 | 16 points in 4 weeks with holidays | Margin of 8 points over the minimum, ask for availability now |
| No dates or estimates on the board | Delays found late, as here | Dates on every open issue by 12-15 |
| Unprotected branches | Unreviewed commits on `dev` | Pull requests only, as in [HOWTOCONTRIBUTE](../HOWTOCONTRIBUTE.md) |
