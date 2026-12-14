# Persistence PoC

Commands behind the measurements in
[docs/tech-selection/persistence.md](../../docs/tech-selection/persistence.md). Run them from this
folder.

## PostgreSQL

```sh
podman run -d --rm --name pg -e POSTGRES_PASSWORD=pw postgres:18
podman exec -i pg psql -U postgres < postgres.sql
```

Row locking with `SKIP LOCKED`, in two terminals:

```sh
# terminal 1
podman exec -it pg psql -U postgres
```

```sql
CREATE TABLE jobs (id int PRIMARY KEY); INSERT INTO jobs VALUES (1), (2);
BEGIN; SELECT id FROM jobs LIMIT 1 FOR UPDATE SKIP LOCKED;
```

```sh
# terminal 2
podman exec -it pg psql -U postgres
```

```sql
BEGIN; SELECT id FROM jobs LIMIT 1 FOR UPDATE SKIP LOCKED;
```

```sh
podman rm -f pg
```

## MongoDB

```sh
podman run -d --rm --name mongo mongo:8
podman cp mongo.js mongo:/tmp/mongo.js
podman exec mongo mongosh --quiet --file /tmp/mongo.js
podman rm -f mongo
```

## SQLite

```sh
python3 sqlite_check.py
```
