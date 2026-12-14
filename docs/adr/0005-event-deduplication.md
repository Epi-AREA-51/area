# 0005. Event deduplication

Date: 2026-12-12

## Status

Proposed. Answers "two workers on the same event" in [ADR-0004](0004-area-server-architecture.md);
details in the [data model](../data-model.md) (#8). Issue #28.

## Context

Hooks detect Actions with no client open: the worker polls third-party services (#27) and may see
the same occurrence several times, at each poll or from two workers at once. Running it twice would
send a second Discord message and a second mail. Several workflows may also listen to the same
event (two workflows watching the same repository), and each one must still run once.

## Decision

**Identified by `event_id` + `workflow_id`.** `event_id` is the id the third-party service gives to
the occurrence (e.g. the PR id at GitHub). A workflow has one trigger, so one source: two services
cannot collide inside one workflow. Each workflow listening to the same event gets its own
TriggerEvent.

**Recorded through one port, `EventStore`, with one method: `recordIfNew(event)`.** It records the
event and says whether it is new, in a single atomic operation. Two workers seeing the same event
cannot both get "new".

**Recorded after the workflows are known, before the Run.** For each event, the Engine:

1. asks `WorkflowRepository` for the active workflows listening to this Action;
2. for each one, calls `recordIfNew({ eventId, workflowId })`;
3. new: creates the Run; not new: does nothing for that workflow and goes to the next one.

The key needs `workflow_id`, hence step 1 first. Workflows are independent: a "not new" answer for
one does not stop the others.

**Only the key is stored.** `TriggerEvent` holds `eventId` and `workflowId`, nothing else. The
content of the occurrence (PR title, author…) is not needed to deduplicate; it becomes the values
published by the trigger, used for substitution (#26) and recorded in the trigger's NodeRun, inside
the Run.

**Atomicity, per adapter.** Every adapter must pass the same contract
(`server/src/engine/outbound/event-store.contract.ts`): new the first time, not new the second time, new for another
event or another workflow, and exactly one "new" for two simultaneous calls.

- In memory (tests): a set of keys, with no `await` between the check and the add. JavaScript runs
  one thing at a time, so no other call can slip in between.
- PostgreSQL: a primary key on `(event_id, workflow_id)` and `INSERT … ON CONFLICT DO NOTHING`
  ([ADR-0001](0001-postgresql-for-persistence.md)). One row inserted: new; none: already seen. The
  database decides, whatever the number of workers.

## Rejected alternatives

| Alternative | Why rejected |
| --- | --- |
| `event_id` alone as key (the POC's key) | The first workflow would "consume" the event and the others would never run |
| Check first, then write | Two workers can both read "not seen" before either writes, and both run the event |
| Re-run the existing Run when the event is not new | Sends the message and the mail a second time |
| Store the full content in `EventStore` | Not needed to deduplicate; personal data (GDPR) kept for nothing |

## Consequences

- An event is run at most once per workflow, with any number of workers.
- The PostgreSQL adapter needs no lock or transaction of its own: the primary key does the work.
- `TriggerEvent` rows grow with every event seen. How long to keep them is not decided yet.
- **Known limit, accepted for the MVP:** a worker stopping between `recordIfNew` and the creation
  of the Run leaves the event recorded as seen with no Run. At the next poll it is "not new", so
  nobody runs it: the event is lost without a trace. Rare; to fix later.

## Still open

From the data model, not decided here:

- Should the content of an event be stored in full, and for how long? (`TriggerEvent`, NodeRun, GDPR)
- Does the worker poll a service once when several workflows watch the same repository? (#27)
- What identifies a workflow, i.e. what `workflow_id` is.
