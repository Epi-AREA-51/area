# 0001. PostgreSQL for persistence

Date: 2026-11-29

## Status

Proposed.

## Context

The server stores users, encrypted OAuth tokens, workflows, hook state, run history and a job
queue. The API, hooks and workers write at the same time, from different containers. Saving a
workflow must be all or nothing, a hook must not start the same run twice, and deleting a user
must remove all their data. Compared: PostgreSQL 18, MongoDB 8, SQLite 3
([details](../tech-selection/persistence.md)).

## Decision

PostgreSQL 19 is the only database, job queue included (`FOR UPDATE SKIP LOCKED`). The
comparison ran on 18. On 2026-12-09 the same checks gave the same results on 19.0, the latest
release.

## Consequences

- Foreign keys reject broken workflows and cascade user deletion, `ON CONFLICT DO NOTHING` stops
  duplicate runs, and workers never take the same job.
- One more container to run, secure and back up.
- Schema changes go through migrations: the tables are described with Drizzle ORM in the
  PostgreSQL adapters, `drizzle-kit` generates numbered SQL files in `server/drizzle/`, reviewed
  and committed, and `migrate()` applies the missing ones.
- If ENG-ASYNC is selected, the queue may move to a dedicated broker.
