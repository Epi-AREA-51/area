# Tech selection: persistence (#3)

**Status:** proposed, 2026-11-29. ADR [0001](../adr/0001-postgresql-for-persistence.md).

**Choice: PostgreSQL 19**, one database for users, encrypted tokens, workflows, hook state, run
history and the job queue. Compared on 18; the PostgreSQL checks below give the same output on
19.0 (2026-12-09).

## Comparison

| | PostgreSQL 18 | MongoDB 8 | SQLite 3 |
| --- | --- | --- | --- |
| Atomic write across tables | yes | no on a single `mongod`, needs a replica set | yes |
| Cascade delete (GDPR) | yes, foreign keys | no, app code | only with `PRAGMA foreign_keys = ON` on every connection |
| Concurrent writers (API, hooks, workers) | yes, row locks | yes, document locks | no, one writer per file |
| Worker in its own container | yes | yes | no, same host only |
| Auth in the official image | password required, SCRAM | none unless a root user is set | none, file permissions |
| Least privilege | roles, `GRANT`, row-level security | roles | no |
| Injection | parameterised queries | parameterised, but `{"$ne": null}` operator injection | parameterised queries |

Not kept: MySQL/MariaDB (no gain over PostgreSQL for us), Redis (not a system of record). OAuth
tokens are encrypted by the server (AES-256-GCM, key from the environment), so the database only
stores ciphertext.

## Measurements

Run by hand on 2026-11-29 on PostgreSQL 18, commands in [`poc/persistence`](../../poc/persistence/README.md). The
PostgreSQL rows were run again on 19.0 on 2026-12-09, with the same results.

| Check | Result |
| --- | --- |
| PG: workflow with 5 reactions | saved, no maximum of 4 |
| PG: node pointing to a missing node | whole save rolled back |
| PG: same event inserted twice (`ON CONFLICT DO NOTHING`) | 1 run started |
| PG: two workers on a queue (`FOR UPDATE SKIP LOCKED`) | each got a different job |
| PG: delete a user | 0 rows left in 4 tables |
| Mongo: multi-document transaction on a single `mongod` | refused |
| SQLite: delete a user, default settings | 1 orphan workflow left |

### PostgreSQL

`podman exec -i pg psql -U postgres < postgres.sql`, table creation lines cut:

```text
INSERT 0 6
 nodes_saved
-------------
           6

BEGIN
INSERT 0 1
ERROR:  insert or update on table "nodes" violates foreign key constraint "nodes_workflow_id_next_node_fkey"
DETAIL:  Key (workflow_id, next_node)=(2, does-not-exist) is not present in table "nodes".
ROLLBACK
 workflows_after_broken_save
-----------------------------
                           1

 ?column?
----------
 new run
(1 row)
INSERT 0 1
 ?column?
----------
(0 rows)
INSERT 0 0

DELETE 1
 tokens | workflows | nodes | events
--------+-----------+-------+--------
      0 |         0 |     0 |      0
```

Job queue: two terminals on a `jobs` table holding 1 and 2. Terminal 1 keeps its transaction
open while terminal 2 runs.

```text
$ psql -c "BEGIN;" -c "SELECT id AS terminal_1_got FROM jobs LIMIT 1 FOR UPDATE SKIP LOCKED;" ...
 terminal_1_got
----------------
              1

$ psql -c "BEGIN;" -c "SELECT id AS terminal_2_got FROM jobs LIMIT 1 FOR UPDATE SKIP LOCKED;" -c "COMMIT;"
 terminal_2_got
----------------
              2
```

### MongoDB

```text
$ podman exec mongo mongosh --quiet --file /tmp/mongo.js
transaction refused: This MongoDB deployment does not support retryable writes. Please add retryWrites=false to your connection string.
```

### SQLite

```text
$ python3 sqlite_check.py
workflows left after deleting the user: 1
same with PRAGMA foreign_keys = ON: 0
```

The PRAGMA is ignored inside an open transaction. It only worked after a `commit()`.

## Spike

**Timebox:** 3 h for the category, one afternoon of the Plan week.

**Where we stopped:** every PostgreSQL check passed. MongoDB and SQLite stopped at their first
blocking result, so their other checks were not run.

**What took the most time:** a first version that was much too big (a test suite and a store
layer), replaced by the SQL file. Then two traps: the SQLite PRAGMA inside a transaction, and
`mongosh` hanging when the script comes from stdin (`--file` fixes it).

**Next:** retry MongoDB transactions on a replica set, pick a migration tool with the back-end
(#2), load-test the queue.

**Distance travelled:** how many of the 5 deciding checks (atomic save, rollback of a broken
workflow, no duplicate run, no job taken twice, cascade delete) were answered in the timebox.

| | Answered | Passed |
| --- | --- | --- |
| PostgreSQL 18 | 5 / 5 | 5 |
| MongoDB 8 | 1 / 5 | 0 |
| SQLite 3 | 1 / 5 | 0 by default, 1 with the PRAGMA |

## Trade-offs

- One more container to run and back up (`pg_dump`, `pg_isready`).
- Schema migrations need a tool, chosen with the back-end (#2).
- The job queue lives in PostgreSQL. Enough for retries; revisit if ENG-ASYNC is selected.
