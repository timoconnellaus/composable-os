# ADR 1190: Test files copy a migrated template database

Status: accepted, 2026-12-11 (`test/postgres-template-clone`). Amends
[ADR 0013](0013-tooling.md) (its 2026-12-10 amendment: "each test file in a schema of its own").

## Context
Since stage 67 ([ADR 1101](1101-postgres-the-only-database.md)) every Postgres test file built
its own schema from the whole baseline before it ran (`buildSchema`: about 13,000 objects, some
40 transactions) and dropped it after (`dropBuiltSchema`, in batches of tables), all in the one
shared database `cos`. That cost a few seconds a file across core (337 files), the app, the
runner, the products suite and auth, and the two-client suites built a registry and four
clients' schemas for every file, one file at a time. The builds were also the load that shaped the
throwaway server's settings (`scripts/postgres.mjs`: the lock table, shared memory) and how
many files a run could take at once.

Postgres copies a database from a template inside the server (`CREATE DATABASE … TEMPLATE`),
which is a file copy, not a build.

## Decision

### A template for the run, a database for each file
- A suite's global setup (`packages/db/testing/postgres-template-setup.ts`, in Node) makes the
  run's template once: a database `cos_t_<time>_<random>_tpl`, made ready for the handle
  (`prepareDatabase`) and the whole baseline built in its one schema, `t_file`, with
  `core_meta`'s schema version and `core_migrations` as `buildSchema` leaves them. It then takes
  no connections (`ALLOW_CONNECTIONS false`): a copy is refused while any session is in the
  template, and autovacuum leaves such a database alone.
- Each test file gets a database of its own, `<run>_f<random>`, copied from the template with
  `STRATEGY FILE_COPY` (about half a second for the baseline; the default, `WAL_LOG`, took about
  four times as long), and dropped after the file (`DROP DATABASE … WITH (FORCE)`).
  `packages/db/testing/file-database.ts` does both, in the suite's setup file.
- **Where the file's code finds it.** That module, loaded first, points `env.HYPERDRIVE` at the
  file's database: the same binding (its socket and its user), naming the other database, which
  is what a connection's startup message carries. So the file's handle (`env.DB`), a test's own
  pool, the code under test and `buildSchema` for a second schema all reach the file's database;
  the server's own database (the binding as configured) is used only to make and drop copies.
- **The isolation is the same as before:** a fresh, whole baseline for each file, nothing shared
  between files at once. No suite truncates between tests or files; none did before.
- Core's `secondDatabase` and a test that rebuilds the file's schema still use `buildSchema`,
  now inside the file's database; they go with it.

### What a template does not copy
- **Query readers.** A schema's reader is a role (ADR 0020, stage 67 step 8), and roles are the
  server's, not a database's; its name is a hash of the database's name and the schema's. So the
  template's schema is built without one (`buildSchema(…, { reader: false })`), and each file's
  copy is given its own (`addQueryReader`, the statements `createClientSchema` runs). Before a
  file's database is dropped, the owners of every schema's query function in it are read, and
  those roles are dropped after it: its own reader and any a test made with a client's schema.
- **The connecting role's default path** is the role's (`ALTER ROLE … SET search_path`), set once
  for every database. The extensions schema and the empty schema are in the template.

### The two-client suites
The run's own database (`cos_two_<pid>_<random>`, which the suites' `HYPERDRIVE` names) is built
once: the registry and the clients' schemas (`buildTwoClients`). It is then renamed to be the
template (`…_tpl`), and each file makes the run's database again as a copy of it
(`setUpTwoClients`). The copy keeps the run's database's name, so the readers the template's
client schemas were made with are the copies' own. Files still run one at a time: the Workers under
test name that one database.

### Two runs on one server
Every name a run makes starts with the run's own (its start time and a random part): two
worktrees, two packages or two configs on one Postgres never meet. After the run its databases
are dropped, the files' first and then the template, with their readers. A run that was killed
leaves its databases: the next run drops those of any run that began more than six hours before.
`COS_POSTGRES_KEEP_SCHEMAS=1` (core) keeps a run's databases to look at; a later run drops them
once they are stale.

### Which suites
Core (its `test/postgres/schema-per-file.ts`), and every suite of `postgresSuite` whose setup
files give each file `env.DB` (`postgres-env-db.ts`): the app, the runner, the products suite
and auth. The database package's own suite makes empty schemas in the shared database, as before.
The e2e suite's schema per run and `pnpm dev`'s schema per checkout are unchanged.

## Consequences
- Locally, against a throwaway Postgres on a loaded machine (2026-12-11): core 1,151 s to 858 s,
  the app's suites 611 s to 263 s (its two-client suite 161 s to 65 s), the runner's main suite
  1,253 s to 911 s.
- A test file's database is gone when the file ends: work a Worker left running after the file
  (a `waitUntil`) fails with "database … does not exist" where it met a dropped schema before.
- A file never shares a catalogue with another file, so the catalogue reads that slowed as a shard
  went on (the reconciler's scan of `pg_class`, run 48084126052) read one baseline's.
- The tests need a role that may create databases (`CREATEDB`) and roles (`CREATEROLE`, as the
  readers always did), and Postgres 15 or later (`STRATEGY`). The local container and CI's
  throwaway one connect as the superuser.
