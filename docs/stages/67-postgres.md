# Stage 67: Postgres, the only database

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md),
[`CONTEXT.md`](../../CONTEXT.md), ADRs [1101](../adr/1101-postgres-the-only-database.md),
[1100](../adr/1100-two-targets-cloudflare-and-aws.md), [0002](../adr/0002-d1-real-tables.md),
[0014](../adr/0014-kysely-for-core-schema.md),
[0020](../adr/0020-query-sql-validator-and-csv-import.md),
[0550](../adr/0550-timed-moves-and-a-cancel-that-races-a-booking.md),
[0611](../adr/0611-one-host-a-database-per-client.md),
[0613](../adr/0613-the-registry-and-the-clients-environment.md),
[0615](../adr/0615-every-entry-decides-the-client.md) and
[0623](../adr/0623-offers-and-takes-the-race-and-the-cut-off.md); stage
[66](66-one-host-many-clients.md); `packages/db/src/handle.ts`, `dialect.ts`, `migrate.ts`,
`client-environment` and `registry`, `packages/db/migrations/0006_search.sql` and
`0560_recurring.sql`, `packages/core/src/errors.ts`, `operation.ts`, `operations/query.ts` and
`operations/search.ts`, `extensions/reconciler.ts` and `extensions/schema.ts`,
`recurring/bookkeeping.ts`, `dashboards/params.ts`, `packages/sdk/src/formula/compile.ts`,
`packages/core/test/helpers.ts`, `packages/release/src/deploy.ts`, `fleet.ts` and `operator.ts`,
`packages/auth/src/better-auth.ts`.

Status: **spec agreed (owner, 2026-12-08)**. It replaces the proposal of 2026-11-26 ("Postgres as
a second database"), which was never agreed.

[ADR 1101](../adr/1101-postgres-the-only-database.md) decided that Postgres is the only database,
on Cloudflare and on AWS. This stage makes that true: the host's records, rules and queries move
from SQLite to Postgres, the Cloudflare host reaches it through Hyperdrive, a client of the fleet
becomes a schema, and D1, the SQLite migrations and `ClientDb` are deleted. It is the first of the
stages (67 to 74) that put the host on AWS, and the only one that changes what runs on Cloudflare
today.

## Goal

Everything that reads or writes records does so on Postgres, with the behaviour it has on SQLite
today: `packages/db`, `packages/core`, the formula compiler, the packs' dashboards, sign-in, the
app, the runner, the registry, the operator's commands and the deploy engine. Core's, the app's
and the runner's suites and the end-to-end suite pass on Postgres. No SQLite is left in the
host's own data path. Queues, schedules and workflows are not moved in this stage (stage 68
builds them in Postgres; ADR 1101's decision 4).

## What exists today (from the code)

- **The handle.** `CrmDb` (`packages/db/src/handle.ts`) is `query` (Kysely), `batch(statements)`
  (the only atomic unit, D1's `batch()`), `size()` (from D1's `meta.size_after`) and `readOnly()`
  (a textual check, `isReadOnlySql`, because D1 has no read-only session). The dialect
  (`dialect.ts`) is Kysely's SQLite compiler over a D1 binding and throws on an interactive
  transaction.
- **How a call writes.** A handler reads through `ctx.db` at once, queues statements with
  `ctx.write()`, and the pipeline commits them as one batch (`HandlerContext`,
  `packages/core/src/operation.ts`). Reads are not in the batch's transaction.
- **D1 result fields.** `meta.changes` and `meta.last_row_id` are read only in `dialect.ts`, where
  they become Kysely's `numAffectedRows` and `insertId`. Core reads `numAffectedRows` in three
  files (`guesses.ts`, `customers/email-change.ts`, `http/idempotency.ts`) and `insertId` nowhere.
  `rows_read` is read only by tests (24 files that hold a query to a cost).
- **Migrations.** 161 SQLite files in `packages/db/migrations`, applied by `applyMigrations`
  (`migrate.ts`, which takes a `D1Database` and reads `sqlite_master`) or by
  `wrangler d1 migrations apply`, sharing the `core_migrations` table. Parallel stages take number
  ranges, so files land out of numeric order; the schema version is the highest number recorded
  (ADR 0002's amendment). They hold about 280 `CREATE TABLE`, 73 views, 360 triggers in 71 files,
  441 `RAISE(ABORT, …)` with about 140 distinct codes, 14 `RAISE(IGNORE)`, about 200 partial
  indexes, 70 `WITHOUT ROWID`, 7 `AUTOINCREMENT`, 29 `GLOB`, 118 `json_valid` and two FTS5 tables.
- **Conventions.** Booleans are `INTEGER` 0 or 1, dates and times ISO-8601 `TEXT`, money `INTEGER`
  minor units, JSON `TEXT`, ids `TEXT`.
- **Errors.** `toOperationError` (`packages/core/src/errors.ts`, 1,203 lines) decides what a failed
  batch meant by 117 `message.includes(…)` tests on SQLite's message text: rule codes, and
  `UNIQUE constraint failed: table.column`.
- **Guards.** `core_write_guard` (migration 0560, remade with more kinds in 0670, 0690 and 0851)
  stores nothing: a statement inserts what the plan read, a `BEFORE INSERT` trigger compares it
  with what is there now and either raises or drops the row with `RAISE(IGNORE)`.
  `guardStatement` is in `recurring/bookkeeping.ts`. `core_staff_guard` works the same way and
  reads SQLite's `changes()` (`staffing/time.ts`, `staffing/leaving.ts`). ADR 0623's offers rely on
  "D1 runs one batch at a time" with no guard at all.
- **SQLite in core's SQL.** Kysely's `sql` tag is in about 150 files of `packages/core/src`, and
  `CompiledQuery.raw` with `?` placeholders about 190 times in 52. SQLite-only forms, by rough
  count: `json_extract` 143, `json_each` 138, `strftime` 34, `julianday` 21, `date(` and
  `datetime(` about 45, `INSERT OR IGNORE` or `OR REPLACE` 34, `COLLATE NOCASE` 6, `GLOB` 4,
  `changes()` 2, and `sqlite_master` in four places (`records/erase-stores.ts`,
  `records/relations.ts`, `operations/query.ts`, `extensions/schema.ts`).
- **Extensions.** The reconciler (`extensions/reconciler.ts`, 1,759 lines) writes `CREATE TABLE`,
  `ALTER TABLE … ADD`, `RENAME` and `DROP COLUMN`, partial indexes and `DROP VIEW`. `schema.ts`
  (1,712 lines) generates the `rec_*` views, with `json_extract` for document fields and the
  scalar `min(a, b)`. The formula compiler (`packages/sdk/src/formula/compile.ts`) emits
  `julianday`, `strftime`, `date(x, modifier)` and `printf`.
- **Query SQL.** `operations/query.ts` (557 lines) is a tokenizer that lexes exactly as SQLite
  does and an allow-list over the tokens (ADR 0020). It reads every schema name from
  `sqlite_master`, refuses reserved prefixes, allows `json_each` and `json_tree` as tables, wraps
  the SQL in `SELECT * FROM (…) LIMIT n+1` and races it against a timer, since D1 cannot cancel.
  `dashboards/params.ts` turns named parameters (`:today`, `:now`, `:date_from`, `:me`) into
  positional ones.
- **Dashboard SQL in packs.** 71 `sql:` strings in 8 `packs/*/dashboards.ts`. The SQLite-only
  parts are few: `strftime` 9 times, `date(x, modifier)` 8, `printf` once. Core's own overview
  (`dashboards/overview.ts`) has more.
- **Search.** `core_search` (FTS5 over `core_search_docs`, `unicode61 remove_diacritics 2`, prefix
  indexes; migration 0006) and `core_published_text_fts` (0970). `MATCH`, `bm25` and `snippet` are
  in `operations/search.ts`, `operations/content.ts`, `ai/hybrid.ts` and `assistant/memory.ts`,
  joined on `rowid`.
- **Tests.** `packages/core/test` has 270 test files. They run inside workerd
  (`vitest.config.ts`), read `env.DB` from `cloudflare:workers`, and 219 of them seed or check
  with raw D1 statements (about 2,060 `.prepare(` calls).
- **Already on Node.** `packages/extension-check/src/node/local-db.ts` puts Node's SQLite behind
  the same Kysely dialect so `cos ext check` can run the reconciler outside workerd.
- **The apps** (counted 2026-12-08, outside tests). `createCrmDb(…)` is called in 64 places in
  `apps/app` and 77 in `apps/runner`; raw `.prepare(` statements: 5 and 9, 17 in
  `packages/core`, 5 in `packages/auth`, 73 in the parked control plane. `packages/auth` hands
  better-auth the D1 binding. `packages/release` names D1 in 13 files (create, migrate, bookmark
  and restore over D1's REST API; the fakes). The site and `SITE.md` say "Workers, D1 and R2".
- **Stage 66, built.** The client's environment hands every entry a `DB` behind the D1
  interface (`clientDatabaseService(CLIENT_DB_QUERIES, client)`), the registry is a D1 database
  of its own (`REGISTRY`), and the operator's Worker runs `cos client add`, `cos fleet upgrade`
  (pause, bookmark, migrate), export, import and remove against each client's Durable Object.
  The builder's preview is a second `ClientDb` per draft (ADR 1091).
- **Not anywhere:** a Postgres driver, a Hyperdrive binding, a database error that is not a SQLite
  message, a schema chosen per unit of work.

The migration count above was taken on 2026-11-26; there are 182 files on 2026-12-08, and more
land every day until the switch.

## Decided by the owner

| # | Decision | When |
| --- | --- | --- |
| 1 | **Postgres is the only database,** on Cloudflare and AWS. No spike and no timing step come first | 2026-12-08, ADR 1101 |
| 2 | **A schema per client in one Postgres database.** No table gains a client column | 2026-11-26, kept 2026-12-08 |
| 3 | **Every install needs a Postgres;** D1 is kept for none | 2026-12-08 |
| 4 | **Rules in triggers are ported** to Postgres triggers that raise the same rule codes | 2026-11-26 |
| 5 | **A client's writes run one at a time:** a unit of work is one transaction holding one lock for its client | 2026-11-26 |
| 6 | **Search by words is Postgres full-text search** behind the same search operations | 2026-11-26 |
| 7 | **One fleet for every product** | 2026-12-08 |
| 8 | **The Cloudflare fleet's Postgres is Neon** | 2026-12-08, this spec's interview |
| 9 | **Postgres's own types:** "properly move to postgres types". Booleans, dates, times and JSON stop being SQLite's integers and text. Keeping the SQLite shapes for the move was recommended and not chosen | 2026-12-08, this spec's interview |
| 10 | **The switch is one merge after a short freeze** of migrations and core SQL, the move built on one branch until then | 2026-12-08, this spec's interview |
| 11 | **No deployed host's data is carried over.** Staging and demo hosts are installed again on Postgres. The first gym's host is set up in its own Cloudflare account on D1; it is moved onto the fleet once this is built, as a fresh install. *Amended 2026-12-09 (owner):* the first gym's host is not installed in its own account on D1 first: it goes straight onto the fleet on Postgres, as a fresh install, and its staff use the gym's own domain from day one ("A client's own staff hostname", below) | 2026-12-08, this spec's interview; amended 2026-12-09 |

Withdrawn with ADR 1101: two databases behind one query layer, a twin migration set, a portable
SQL subset for dashboards, core's suite on both databases, and "the build starts after stage 66
lands".

## The design in one page

```
 operations, pipeline, reconciler, dashboards        packages/core: Postgres SQL, written once
        │  ctx.db (Kysely)   ctx.write() ─► batch
        ▼
   CrmDb: query · batch · readOnly · size            one implementation
        │
   the Postgres handle: one schema per client
   batch = BEGIN · the client's lock · search_path · statements · COMMIT
        │
   Cloudflare: Hyperdrive ─► Postgres          AWS (stage 70): a pool ─► RDS
        │
   packages/db/migrations/: one baseline, then one file per change
```

- **One interface, one implementation.** `CrmDb` stays as the handle everything above it uses.
  The D1 dialect, `ClientDb` and the D1 interface in front of it go.
- **Read, plan, one batch.** The shape core is written in does not change, and interactive
  transactions stay refused.
- **A client is a schema.** The handle is made for one schema. No query names a schema.
- **Postgres's own types** (decision 9): `boolean`, `timestamptz`, `date`, `time` and `jsonb`.
  Every query, TypeScript type, `rec_*` view, formula and dashboard that treats a boolean as 0 or
  1, a date as text or JSON as a string changes with it. This is the largest part of the stage.

## The model

### The Postgres handle

`createCrmDb({ connection, schema })` in `packages/db` returns a `CrmDb` over Kysely's Postgres
compiler and `pg` (node-postgres).

- **A unit of work goes to the server as one message group with one Sync** (built after the
  check on a real Hyperdrive, [`docs/research/postgres-through-hyperdrive.md`](../research/postgres-through-hyperdrive.md)):
  Parse, Bind, Describe and Execute for each statement, then a single Sync, with no `BEGIN` or
  `COMMIT`. Postgres runs the group as one implicit transaction: it commits at the Sync, and a
  failed statement anywhere in it rolls the whole group back. The first statement is always
  `SET TRANSACTION ISOLATION LEVEL READ COMMITTED` (with `READ ONLY` for a read), since it must
  come before anything takes a snapshot. A unit costs one round trip whatever its size, and
  Hyperdrive forwards it as one group (pg's pipeline mode, which ends every statement with a Sync
  of its own, cost one forwarded trip per statement). The connection is idle after every unit; one
  that is not (a statement's own `BEGIN`), or that the server ended, is discarded.
  *Amended 2026-12-08 (step 9):* the first statement is `SELECT set_config('transaction_isolation',
  'read committed', true)` (and `set_config('transaction_read_only', 'on', true)` for a read), not
  `SET TRANSACTION`, which applied but warned on every unit; a session at another level refuses
  the unit (`25001`) rather than running it at that level.

- **`batch(statements)`** is one transaction at `READ COMMITTED`: set the level, take the client's
  lock, set the schema path, run the statements in order, all as one group. Any error rolls all of
  it back.
- **A single write through `query`** runs as a batch of one, so it holds the lock too. No write
  runs outside the lock.
- **`query`** (a read) runs with the client's schema path set in the same unit as the statement.
- **`readOnly()`** runs each statement in a `READ ONLY` unit; the refusal (SQLSTATE 25006)
  becomes `ReadOnlyDatabaseError`. The textual check `isReadOnlySql` goes.
- **`size()`** is the sum of `pg_total_relation_size` over the schema's tables.

What replaces the D1 result fields:

| D1 | Postgres |
| --- | --- |
| `meta.changes` | The command's row count, as `numAffectedRows` |
| `meta.last_row_id` | Nothing. Core does not read it; a statement that needs a made id uses `RETURNING` |
| `meta.size_after` | `size()` |
| `rows_read` | Nothing. The 24 tests that hold a query to a cost are rewritten to hold it to a number of statements, or dropped with the reason |
| SQLite's `changes()` inside a batch | A data-modifying `WITH … RETURNING` whose count the guard insert reads |

What the handle gives the code, each with tests:

- **Booleans** are `true` and `false`, in and out.
- **Times and dates come back as strings, never JavaScript `Date`s:** a `timestamptz` as the
  ISO-8601 UTC string the code holds today (`2026-12-08T00:00:00.000Z`), a `date` as
  `YYYY-MM-DD`, a `time` as `HH:MM`. A `Date` would shift a calendar date by the machine's time
  zone, and the strings are what the HTTP contract (ADR 0417), the SDK and the screens already
  carry, so nothing above the database changes shape for dates.
- **`jsonb` comes back parsed** and is sent as a value; the `JSON.parse` and `JSON.stringify`
  around columns go.
- **`bigint` and `numeric` come back as JavaScript numbers,** and a value past 2^53 throws
  instead of losing digits.

Raw statements are rewritten to `$1…` placeholders where they are touched; the handle does not
translate `?`.

### A schema per client

- One Postgres database holds every client of a deployment, each in a schema (`c_<client id>`).
  A single-client deployment has one schema and is otherwise the same. The registry is a schema
  of its own (`registry`) in the same database, reached only by the code that reads it today.
- **The path is set with the work, never left on a connection.** Hyperdrive and every production
  pooler hand a connection to another caller between transactions, so a path set for a session
  would leak one client's schema to the next. Every unit, a read or a batch, sets it with
  `set_config('search_path', …, true)` (transaction-local) in its own message group, before its
  statements: one round trip, built and measured (see The Postgres handle).
- **Fail closed.** The path is the client's schema and one shared schema for Postgres extensions,
  never `public`. The role's default path names a schema with no tables, so a statement that
  missed the step finds nothing.
- **The lock is per schema:** `pg_advisory_xact_lock` on a 64-bit hash of the schema name. A hash
  collision makes two clients wait for each other and is never wrong.
- **How this meets stage 66.** The client's environment (`@composable-os/db/client-environment`)
  hands each entry a `DB` that is a `CrmDb` for the client's schema. The 141 `createCrmDb(env.DB)`
  call sites take that `DB` as they do now. Code that takes a `D1Database` (`applyMigrations`,
  `getMigrationLevel`, better-auth's adapter) takes a `CrmDb` or the connection.

### Writes, guards and the lock

The guard pattern is: read, plan, then one batch whose trigger aborts if what was read has moved.
It is correct on D1 because batches run one at a time. On Postgres without a lock it is not: two
transactions can each run the guard's trigger, neither sees the other's uncommitted change, and
both commit.

One lock per client per unit of work restores the D1 property exactly:

- The lock is the first statement after the unit sets its level. A second batch for the same client waits there.
- At `READ COMMITTED` every statement takes a fresh snapshot. So when the second batch gets the
  lock, each of its statements, and each trigger they fire, sees everything the first committed.
  The guard compares against the true counter and aborts if it moved.
- This is why the level is `READ COMMITTED` and never `REPEATABLE READ`: there the snapshot would
  be taken while waiting for the lock and the guard would compare against stale rows.
- ADR 0623's offers need nothing more: the second take runs its update after the first commits
  and the trigger refuses it.
- A batch holds only planned statements, with no application code between them, so the lock is
  held for the time the statements take. Clients do not wait for each other.
- Migrations and the reconciler's DDL run in a batch and take the same lock.

`core_write_guard` and `core_staff_guard` are ported as tables with a `BEFORE INSERT` trigger that
raises the same codes and returns `NULL` where SQLite says `RAISE(IGNORE)`, so nothing is stored.

### The migrations

- **One baseline.** `packages/db/migrations/` is replaced by one Postgres file equal to the
  SQLite set at the moment of the switch, then one file per change as today. `core_migrations`
  and the number blocks of `docs/parallel-work.md` are kept; the baseline takes the number of
  the schema version it equals.
- **How it is made.** A script reads a migrated SQLite database and writes the tables, columns,
  defaults, primary keys and indexes. Triggers, views, checks and search are ported by hand and
  reviewed once. The script is kept and run again until the switch, because other stages keep
  adding SQLite migrations until then (see The switch).
- **One runner.** `applyMigrations(db: CrmDb, migrations)`, one batch per file. Postgres runs DDL
  inside the transaction, so a failed migration leaves the schema as it was.
- **Type mapping** (decision 9):

  | SQLite | Postgres | Note |
  | --- | --- | --- |
  | `TEXT` (ids, names, codes) | `text`, compared by bytes (`COLLATE "C"`) | Ids and cursors sort as they do today. Ids stay text: they are not UUIDs |
  | `INTEGER` (numbers) | `bigint` | SQLite's integers are 64-bit |
  | `INTEGER` money in minor units | `bigint` | Whole minor units are already the right form for money; `numeric` and `money` add nothing |
  | `INTEGER` 0 or 1 | `boolean` | |
  | `TEXT` instant (ISO-8601 with a time) | `timestamptz` | |
  | `TEXT` calendar date | `date` | A date with no zone stays one |
  | `TEXT` time of day | `time` | |
  | `TEXT` JSON | `jsonb` | `json_valid` checks go; key order and spacing of a stored value are not kept |
  | `REAL` | `double precision` | |
  | `INTEGER PRIMARY KEY AUTOINCREMENT` | `bigint` identity | |
  | `WITHOUT ROWID` | A plain table | |
  | Partial and expression indexes | The same | |
  | `GLOB` checks | A regular expression check | |

- **Which column is which is not in the SQLite schema.** SQLite says `INTEGER` for a count and a
  flag alike, and `TEXT` for a name, an instant, a date and JSON. The generator works a type out
  for each of the roughly 280 tables' columns from its checks (`IN (0, 1)`, `json_valid`), its
  defaults, the Kysely table types and its name, writes the result to one checked-in map, and a
  person reviews the map once. A column the generator cannot place fails the run.
- **A column that holds two kinds of value** (a date or an instant; text or JSON) is found by the
  map's review and by the suite, and is split or settled in core.
- Postgres holds a column to its type, where SQLite stores whatever it is given, so the port will
  find places that wrote text into a number column. Those are fixed in core.
- **Postgres 16 or later.**

### Triggers and rule codes

Each SQLite trigger becomes a PL/pgSQL function and a trigger with the same name, raising the same
code as the message of `RAISE EXCEPTION`. Four differences are handled by rule, not case by case:

- **Order.** Postgres fires a table's triggers in name order. Where two triggers on one table can
  refuse the same write with different codes, the names are chosen so the order matches SQLite's.
- **Recursion.** D1 runs with recursive triggers off (the migrations say so in 0811, 0815 and
  0851). Postgres always fires triggers for a trigger's own writes. A ported trigger that writes
  to a table with triggers checks `pg_trigger_depth()` where SQLite's behaviour depended on it.
- **`INSERT OR REPLACE`.** Rewritten as an upsert on a named conflict target, in the migrations
  and in core, since Postgres has no replace and SQLite's deletes rows without firing triggers.
- **`RAISE(IGNORE)`** is `RETURN NULL` from a `BEFORE` row trigger.

`core_write_guard` and `core_staff_guard` are ported as tables with a `BEFORE INSERT` trigger that
raises the same codes and returns `NULL` where SQLite says `RAISE(IGNORE)`.

### Errors

A failed statement is decoded once into a normal form: `{ kind: "rule", code }` from a raised
exception; `{ kind: "unique", table, columns }` from SQLSTATE 23505 and the constraint's columns
(looked up once from the catalogue and cached); `check`, `not_null`, `foreign_key`, `unknown`.
`toOperationError`'s 117 tests on SQLite's message text become a table from rule code or unique
key to the operation error. The messages people see do not change.

### Core's SQL

Core's SQL is written as Postgres SQL. There is no dialect module and no second form.

| Today | Becomes |
| --- | --- |
| `json_extract`, `json_each`, `json_group_array`, `json_object` | `jsonb`'s operators and functions (`->>`, `jsonb_array_elements`, `jsonb_agg`, `jsonb_build_object`) |
| `strftime`, `julianday`, `date()`, `datetime()` | Postgres's own date arithmetic: intervals, `date_trunc`, `extract`, `at time zone` |
| `flag = 1`, `flag = 0`, `sum(flag)` | `flag`, `NOT flag`, `count(*) FILTER (WHERE flag)` |
| A date compared or cut as text (`substr(at, 1, 10)`, `at >= '2026-…'`) | A typed comparison, a cast to `date` in the business's time zone |
| `INSERT OR IGNORE`, `INSERT OR REPLACE` | `ON CONFLICT DO NOTHING`, an upsert on a named conflict target |
| `COLLATE NOCASE`, `GLOB`, case-blind `LIKE` | `lower()`, a regular expression, `ILIKE` |
| Scalar `min(a, b)`, `max(a, b)` | `least`, `greatest` |
| `sqlite_master` | The catalogue, limited to the client's schema, behind one helper |
| A bare parameter Postgres cannot type | A cast at the parameter |

`pnpm lint` refuses a SQLite-only function in `packages/core/src`, the apps and the packs once
the switch is made.

### The reconciler, the `rec_*` views and formulas

- The reconciler's column types map as in the table above: an extension's boolean, date,
  date-and-time and document fields become `boolean`, `date`, `timestamptz` and `jsonb` columns.
  It reads the schema through the catalogue helper.
- **Views are bound early on Postgres.** A column under a view cannot be dropped, and `SELECT b.*`
  does not grow when the table does. So the reconciler drops the generated views it will touch,
  changes tables, then makes the views again in dependency order, all in one batch. Whether any
  generated view has two columns of one name, which SQLite allows and Postgres refuses, is checked
  in step 7.
- The formula compiler emits Postgres's date arithmetic in place of `julianday`, `strftime`,
  `date(x, modifier)` and `printf`, and typed booleans. Each formula in the SDK's tests keeps its
  value.
- `cos ext check` and `cos ext test` run an extension against Postgres. In a client's repository
  they use an in-process Postgres (PGlite) so that a pack author needs no database server; if
  PGlite cannot carry the reconciler and the triggers, they need a local server and say so.

### Dashboard and assistant SQL

- The validator (`operations/query.ts`, ADR 0020) is rewritten to lex as Postgres does: one
  `SELECT` or `WITH` over the client's `rec_*` views and its own CTEs. Functions are an
  allow-list, where today they are a deny-list, and it includes Postgres's date functions
  (`date_trunc`, `extract`, `age`, interval arithmetic, `to_char`).
  `::` casts, dollar strings and `E'…'` strings are refused.
- **The database enforces it too.** The checked SQL runs in a read-only transaction with a
  statement timeout, which cancels the query (D1 could only stop waiting), as a role that may
  read only that client's `rec_*` views.
- The 71 `sql:` strings in `packs/*/dashboards.ts` and core's overview are rewritten, and
  `cos ext check` refuses a dashboard the validator refuses. The operation's description and the
  skill (`skills/add-automations-tools-dashboards`) teach the new functions.
- **Saved SQL.** A dashboard a person or the assistant saved with SQLite functions fails
  validation after the switch and says which function to change. No host holds saved SQL that
  must be kept (decision 11).

### Search

Behind the same operations (`search`, published content search, hybrid search, the assistant's
memory lookup):

- `core_search_docs` and `core_published_text` gain a generated `tsvector` column (title weighted
  above body) with a GIN index. The sync triggers each FTS5 table needs go, and so do the joins
  on `rowid`. The triggers that rebuild a record's row are ported.
- **Tokens.** FTS5's `unicode61` splits `ada@example.com` into `ada`, `example`, `com`; Postgres's
  parser keeps an email whole. So the indexed text and the query are first reduced to letters,
  digits and spaces, with accents removed (`unaccent`), under the `simple` configuration, which
  does no stemming, as FTS5 does none.
- **Queries** are every word as a prefix term, all required, as `ftsQuery` builds today.
- **Ranking and snippets change.** `ts_rank_cd` does not weigh a word by how rare it is, as
  `bm25` does, and `ts_headline` picks its own fragment. The same records match; their order can
  differ from today's. Tests assert which records match, title hits before body hits, and that
  the snippet holds the word.

### The Cloudflare host

- **Hyperdrive.** The app, the runner and the operator's Worker get a `HYPERDRIVE` binding and
  open `pg` connections through it. The deploy engine creates the Hyperdrive configuration from a
  connection string the installer is given, and stores the string as a secret. `DB` (D1),
  `CLIENT_DB`, `CLIENT_DB_QUERIES`, `REGISTRY` (D1) and `DRAFT_DB` go.
- **The client's environment** builds `DB` as the `CrmDb` for the client's schema. Entries,
  wrappers, the two-client suites and the lint check that refuses module-level `env` are
  unchanged (stage 66 steps 3 to 8).
- **Sign-in.** better-auth is given the Postgres connection and the client's schema in place of
  the D1 binding.
- **The operator's commands.** `cos client add` makes the schema and migrates it. `cos fleet
  upgrade` pauses and migrates each client in a transaction; a failed client is left as it was
  and reported, and the others go on. Export and import (`@composable-os/db/sql-export`) read and
  write a schema. Remove drops it after the export. Bookmark and restore per client go: before an
  upgrade the operator takes the provider's backup of the database (a snapshot or a branch), and
  the command refuses to start without being told one was taken.
- **The builder's preview copy** (ADR 1091) is a second schema per draft (`d_<draft id>`), filled
  by copying the client's schema inside Postgres.
- **The deploy engine** stops creating, migrating, bookmarking and restoring D1 databases over
  the REST API; it runs the migrations through the operator's Worker for a fleet and through the
  app for a single client, as it does for a fleet today.
- **Local development and tests.** `pnpm dev` and the suites need a Postgres on the machine: one
  container (`postgres:17`) started by a script, and a service container in CI. A test file gets
  a fresh schema made from the baseline and dropped after. Whether the suites stay in workerd and
  reach it through Hyperdrive's local connection string, or core's suite moves to a Node project,
  is settled in step 1 by doing it; core imports nothing from `cloudflare:workers`, so the second
  is known to be possible.
- **Durable Objects keep their own storage** (an assistant thread, a connection's state, the
  extension workspace). They are not the host's records and are not moved here.

### A client's own staff hostname (decided 2026-12-09; step 13 or a follow-up)

The first gym's staff use its own domain from day one (`admin.` on the gym's zone, whose DNS is on
Cloudflare in the gym's own account), so the fleet must serve a client's staff on a hostname of the
client's own. **What the fleet supports today** (stage 66 step 8, ADR 0619):

- A client's **staff, desk and preview** hostnames are on the fleet's own domain
  (`<id>-admin.<fleet domain>`), served by cos-app. Each is a Workers Custom Domain of the app, or
  covered by the wildcard route. `hostnameProblem` (`packages/create-composable-os/src/fleet/clients.ts`)
  refuses a staff hostname anywhere else ("on the fleet's domain, where cos attaches it"), and ADR
  0619's rule (a) says so: "staff and desk hostnames, our code only, must be on the fleet's domain".
- A client's **own domain** is only its **web** hostname. `cos client hostname add` makes it a
  Cloudflare for SaaS custom hostname on the fleet's zone. The client adds a DNS-only CNAME to
  `clients.<fleet domain>` and a TXT `_cos-client.<hostname>`. It is routed, once verified, to
  **cos-front**, which today answers a holding page (stage 75 serves the client's web app). This
  works for a client zone on Cloudflare in another account.
- A Workers Custom Domain cannot be used for the gym's `admin.`: it needs the zone in the fleet's
  own account.

**What step 13 or a follow-up must add**, as platform work with an amendment to ADR 0619 (rule (a))
and ADR 0616 ("Cookies"):

1. **A staff hostname on the client's own domain**, by the web hostname's path: recorded
   unverified, a Cloudflare for SaaS custom hostname on the fleet's zone, the same CNAME (DNS only;
   a proxied one is Orange-to-Orange, which carries no WebSockets, and the staff app's assistant
   uses one) and TXT, verified only once Cloudflare reports it and its certificate active and the
   TXT names the client.
   - Once verified, it is routed to **cos-app**, not cos-front: a route `<hostname>/*` on the fleet's
     zone to the app Worker. Today `attachFleetHostname` makes Custom Domains and `verify` routes
     only to cos-front.
   - `hostnameProblem` takes a staff hostname either on the fleet's domain or on a registrable
     domain the client owns. It is refused under the fleet's registrable domain, on another client's
     domain, and on the target `clients.<domain>`.
2. **It is the client's primary staff hostname**, so the first admin's setup link, sign-in mail
   and invites (`staffHostnameOf`), better-auth's trusted origin and `NATIVE_REDIRECT_URIS`' https
   addresses name it.
   - A passkey is bound to its hostname, so it is set before the first admin signs in and never
     moved after. `cos client add --staff-hostname` takes it at add, unverified, with the
     `<id>-admin.<fleet domain>` one kept as a fallback until it is verified.
3. **The cookie rule.** The client's own web app (stage 75, code the client writes) would then sit
   on the same registrable domain as its staff hostname. ADR 0619 withdrew "a registrable domain
   apart from the staff hostnames" because rule (c) means only `__Host-` cookies are read, which a
   sibling cannot set.
   - That still holds, and the amendment must say so.
   - `API_ALLOWED_ORIGINS`' refusal of the client's own staff hostname needs rewording, since that
     hostname is then not under the fleet's domain.
4. **The workflow.** `fleet-operate`'s `client-add` takes no `--staff-hostname` today: an input for
   it, checked as `hostname` is, and `hostname-add`/`hostname-verify` for a staff surface.
5. **A test on a real zone**: the staging check's step 3b (a client's own domain on a second zone)
   extended to a staff hostname that signs in.

_Built 2026-12-09 (branch `postgres-13-hostname`; Status, step 13): 1 to 4, as written above, with
a desk hostname that follows the staff one. ADR 0619 ("Amended 2026-12-09") and ADR 0616 ("Cookies")
carry the dated notes. 5 is left for a run with the owner._

### The switch

Other stages add SQLite migrations and SQLite SQL to `main` every day. The move cannot land in
pieces that leave `main` half on each database, and it cannot keep both working without building
the two-database layer ADR 1101 removed.

- Steps 1 to 13 are built on one long-lived branch, `postgres`, which merges `main` in daily.
- What can be scripted is scripted and re-run on each merge: the baseline generator, the test
  fixtures' codemod, and a report of SQLite-only SQL new on `main`.
- **The switch is one merge of `postgres` into `main`** (step 14), after a freeze of `main` for
  migrations and core SQL that lasts as long as the last re-run and the suites take. Branches in
  flight then merge `main` and port their own migrations and SQL; the lint check tells them what
  is left.
- Work that needs no database change (screens, packs' declarations, docs) is not held up at any
  point.

## Out of scope

- Queues, schedules and workflows in Postgres, on either target: stage [68](68-host-on-node.md),
  which Cloudflare then adopts (ADR 1101, decision 4). Until then they stay Cloudflare Queues,
  cron triggers and Workflows.
- The host on Node, the Lambda sandbox, RDS and the AWS deploy: stages 68 to 70.
- Vectors (pgvector): stage [71](71-models-vectors-mail-on-aws.md). Vectorize stays until then.
- Moving the state of Durable Objects into Postgres: stages 72 and 73.
- Native types beyond decision 9's: ids as `uuid`, enumerated text as `enum` types, arrays,
  ranges. Each can come later, table by table.
- Carrying data from a SQLite database to Postgres (decision 11).
- The parked control plane (`hosts/crm/apps/control`); removing it and the namespace placement
  is [stage 92](92-products-in-their-own-repositories.md) step 8, which supersedes COS-69.
- Timing pages against today's numbers, as a gate or a step (the owner, 2026-12-08).

## Acceptance criteria

1. `packages/core`'s, `packages/db`'s, `packages/auth`'s, the app's and the runner's suites and
   the end-to-end suite pass on Postgres in CI. Every test dropped in the move is listed with its
   reason in the pull request.
2. No file outside `docs/` and the historical records names D1, `sqlite_master` or a SQLite-only
   function; `pnpm lint` fails on one. `packages/db/migrations` holds the Postgres baseline and
   nothing from before it. `ClientDb`, `apps/client-db` and `apps/client-db-proof` are deleted.
3. Every rule code raised by a SQLite trigger at the switch is raised by a Postgres trigger and is
   in the error table; a check in CI holds the two lists equal from then on.
4. Twenty concurrent takes of one offer: one succeeds and nineteen get `offer_taken`. A booking
   and a class cancel committed together: one fails with the error it gives today.
5. With the lock removed in a test build, criterion 4's test fails.
6. Two schemas in one database: a handle for one cannot read or write the other's rows through
   any `CrmDb` method, and a statement with no path set finds no table. The two-client suites of
   stage 66 pass.
7. Every operation error raised from a database failure has the code and message it has today for
   the same input (the error tests pass unchanged except for their fixtures). The HTTP contract's
   and the MCP surface's tests pass with no change to what goes over the wire: an instant is the
   same ISO string, a date the same `YYYY-MM-DD`, and a boolean what it is today.
8. An extension reconciled twice (add a field, rename one, remove one, add an index) is reported
   unchanged the second time. `cos ext check` and `cos ext test` pass for every shipped pack.
9. Each formula in the SDK's tests gives the value it gives today.
10. Every dashboard in `packs/*/dashboards.ts` and core's overview validates and returns the rows
    it returns today over the same fixture. Query SQL that names a `core_*` table, another schema
    or a function off the list is refused by the validator and, with the validator bypassed in a
    test, by the database.
11. Search returns the same set of records as today for the search tests' queries, including a
    part of an email address and a word with an accent.
12. On a fleet installed on Cloudflare with a Neon database: `cos client add`,
    a sign-in, a record written by one client that fires only that client's automations,
    `cos fleet upgrade` across two clients with one migration made to fail for one of them (it is
    left as it was; the other is upgraded), export, import and remove.
13. A single-client install on Cloudflare (`cos install` with a connection string) and
    `cos uninstall` work.
14. `docs/architecture.md`, `CONTEXT.md`, `docs/deploying.md`, CONTRIBUTING.md (how to write a
    migration, how to run Postgres locally), the dashboards skill, the docs site, the site and
    `SITE.md` (which say "Workers, D1 and R2") say what is now true, and ADRs 0002, 0014, 0020,
    0612, 0614 and 1091 carry dated notes.

## Dependencies

- A Neon database that the fleet's Cloudflare account can reach (decision 8),
  for criteria 12 and 13. Everything before them runs locally and in CI.
- Stage 66's steps 3 to 8, which are built.

## Migrations and numbers

Block CS in [`docs/parallel-work.md`](../parallel-work.md) (migrations 1750–1769, ADRs 1100–1109).
ADR 1101 is written. The baseline takes the number of the schema version it equals.

## Suggested build order

On the `postgres` branch:

1. **The handle, a local server and the test run.** The Postgres handle (batch with the lock,
   single writes, `readOnly`, `size`, value conversions, the path set with the work); the
   container script and CI's service; one of core's test files running on it, in workerd or in a
   Node project, whichever works; the read path's mechanism through Hyperdrive.
2. **Errors:** the normal form, the decoder, and `errors.ts` on a table.
3. **The baseline:** the generator and its type map (reviewed), the Kysely table types
   regenerated from it, the hand-ported triggers, views, checks and guards, and the rule-code
   check.
4. **Fixtures:** one test helper (`run`, `first`, `all`) and the codemod over the 219 files that
   call `env.DB.prepare(…)`.
5. **Core's SQL and types** moved to Postgres: booleans, dates and JSON as their own types
   through every query and every type that names them; upserts, the catalogue helper, raw
   statements' placeholders; the lint check, reporting only. The largest step: split by area of
   `packages/core/src` and worked side by side.
6. **Search.**
7. **The reconciler, the `rec_*` views and the formula compiler;** `cos ext check` and
   `cos ext test`.
8. **Query SQL:** the validator, the reader role and timeout, the packs' and core's dashboards.
9. **Core's suite green.**
10. **The Cloudflare host:** Hyperdrive, the client's environment, the registry as a schema,
    sign-in, the app's and runner's raw statements; their suites green.
11. **The operator's commands and the builder's preview copy.**
12. **The deploy engine and `cos install`,** local development, the end-to-end suite.
13. **On Cloudflare:** criteria 12 and 13 on a real fleet and a real single install.
14. **The switch:** the freeze, the last re-run, the merge, the deletions, the lint check failing.
15. **Docs, skills, the docs site, the site and the ADR notes.**

Steps 2, 3 and 4 need only step 1 and can run side by side. Steps 6, 7 and 8 can run side by side
once 3 and 5 are in. Steps 10 to 12 can start once the handle and the baseline exist.

## Decided by this spec, open to override

- **`pg` and Kysely's own Postgres dialect,** through Hyperdrive on Cloudflare.
- **No interactive transactions.**
- **Every write holds the client's lock,** batched or single, at `READ COMMITTED`; an advisory
  lock keyed on the schema's name.
- **The schema path is set with each unit of work,** never left on a connection, and never
  `public`.
- **The registry is a schema in the same database.**
- **One baseline, cut by a script that is re-run until the switch.**
- **Money stays whole minor units in `bigint`,** and ids stay text.
- **The driver returns instants and dates as strings, never `Date`,** in the forms the code and
  the wire carry today.
- **One reviewed map says each column's type;** the baseline is generated from it.
- **Text compared by bytes,** as on SQLite.
- **Query SQL is also enforced by the database:** read-only, a timeout, a role limited to the
  client's views.
- **Search matches the same records as today; order and snippets may differ.**
- **The cost tests on `rows_read` are rewritten or dropped.**
- **A local Postgres in a container for development and CI;** PGlite for `cos ext check` and
  `cos ext test` in a client's repository.
- **A backup before `cos fleet upgrade` is the provider's,** and the command asks for
  confirmation that one was taken.
- **The move is built on one branch and switched in one merge.**

## Questions for the owner

None open. The four asked on 2026-12-08 are decisions 8 to 11. Until the first gym's host is moved
onto the fleet, it stays on the last release made before the switch: a release after the switch
cannot upgrade a D1 host. *Amended 2026-12-09:* there is no D1 host of the first gym to keep
(decision 11 as amended); it is first installed on the fleet on Postgres, after the switch.

## Status

Spec agreed (owner, 2026-12-08). No build step is built yet. Each build step changes its own bullet
here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — PR #808 — The handle, a local server and the test run: `createPostgresCrmDb`
  in `@composable-os/db/postgres` (one round trip per read and per batch, the
  schema's advisory lock, the path set transaction-local, the value conversions), `node
  scripts/postgres.mjs` and CI's service container; the suites stay in workerd through a
  Hyperdrive binding's local connection string, a fresh schema per test file. Core's
  `integration-events.test.ts` runs there over a throwaway fixture, its pipeline case an expected
  failure until step 5 (the pipeline's SQLite SQL). Seen on a real Hyperdrive and Neon (2026-12-08,
  [`docs/research/postgres-through-hyperdrive.md`](../research/postgres-through-hyperdrive.md),
  `apps/pg-proof`), where step 1 could not check: pipelined units pass through and keep one server
  connection for the transaction; 200 interleaved reads of two schemas saw no wrong row; Neon allows
  the role's empty default path (it reaches Hyperdrive's older connections only as they are
  replaced). Not as step 1 assumed: a unit is one round trip from the Worker to Hyperdrive, but
  Hyperdrive forwards each statement's Sync to Postgres in turn (about 2 ms each beside the
  database: a read 11 ms against a bare query's 5, a batch of 20 statements 47); one Sync per unit
  costs one round trip (7 ms) and is what the handle should send. Every closed connection emits an
  `error` event ("This socket has been closed") that needs a listener. **One Sync per unit** — PR
  #822 — built: the handle sends each unit as one message group with one Sync (a submittable on a
  plain pg client, no pipeline mode, no `BEGIN`/`COMMIT`; `SET TRANSACTION ISOLATION LEVEL READ
  COMMITTED [READ ONLY]` first, then the lock for a batch, the path, the statements), rows read by
  pg's own `Result` with the handle's type readers; a statement's own `BEGIN` and `COPY … FROM
  STDIN` fail the unit and discard the connection. `createPostgresPool` listens for `error` on the
  pool and every client (`onError`). `test-postgres/one-sync.test.ts` holds it (a failure at Parse,
  Bind and Execute at each place, one transaction per unit, every type as `client.query` reads it,
  concurrent schemas on a pool of 2); `apps/pg-proof` now measures the handle itself. Still to do:
  one run of `apps/pg-proof` through the real Hyperdrive to confirm the numbers.

- **Step 2** — built — PR #819 — Errors: the normal form, the decoder, `errors.ts` on a table
  `@composable-os/db/errors` (`database-error.ts`): `rule` (code, detail), `unique` (table, columns
  read once from the catalogue), `foreign_key`, `check` (name), `not_null`, `serialization`,
  `connection`, `unknown`; the Postgres handle throws it as a `DatabaseError`, and on the D1 run
  the decoder reads SQLite's message, the one place that does until the switch. `errors.ts` maps
  rule codes and unique keys by a table (`REFUSALS`, `MAPPED_RULE_CODES` for step 3's rule-code
  check); core's other readers and `sql-export.ts` read the normal form. The baseline generator keeps
  a named CHECK's name. Left: nothing retries a `serialization` failure yet.

- **Step 3** — built — PR #817 — The baseline: generator, ported triggers, views, checks, guards, date functions, the rule-code check
  The generator (`packages/db/scripts/postgres-baseline/generate.ts`, re-run with
  `pnpm --filter @composable-os/db postgres:baseline`, `--check` for stale files) writes the
  reviewed type map (`packages/db/postgres/types.tsv`, 2,882 columns of 286 tables, 51 by judgment),
  `baseline.sql` (tables, defaults, keys, uniques, checks, 418 indexes, foreign keys) and the
  Kysely types `src/schema-postgres.ts`. Ported by hand (conventions and differences in
  `packages/db/postgres/README.md`): 363 of 369 triggers in `triggers/<area>.sql` (all 13 write
  guards, all 174 rule codes), all 36 views in `views.sql`. `test-postgres/baseline.test.ts` and
  `triggers.test.ts` apply them to a fresh schema in one batch, hold every trigger, view and rule
  code to the SQLite migrations at 1870, and test every guard and a sample of each area. The 6
  search sync triggers and 2 full-text tables were left to step 6, which replaces them.
  **Seeds** — built — PR #820 — `packages/db/postgres/seeds.sql`, generated (`scripts/postgres-baseline/seeds.ts`,
  covered by `--check`): the 27 rows in 9 tables a freshly migrated SQLite database holds
  (`core_agreement_rev` 1, `core_document_counter` 3, `core_journey` 4, `core_location` 1,
  `core_note_kind` 4, `core_outbound_kind` 1, `core_outside_settings` 1, `core_settings` 10,
  `core_setup` 1), applied after `baseline.sql` and before the views and triggers. An instant
  the migration took from the clock is `now()`; one decision by hand: `text_number_salt` is
  random per database. Not seeded: `core_meta`'s `schema_version` (the runner's: the Postgres
  runner must insert it, as `migrate.ts` only updates it) and `sqlite_sequence`.
  `test-postgres/seeds.test.ts` holds every seeded table to D1's rows, in normal form.

- **Step 4** — built — PR #814 — Fixtures: `rawSql` (`run`, `first`, `all`, and `statement` and
  `batch` for the tests that batch) in `packages/core/test/database.ts`, over `env.DB` in the D1 run
  and swapped for `test/postgres/database.ts` (the file's schema, `?` and `?NNN` numbered `$N`) in
  the Postgres run, both checked by `raw-sql.test.ts`; `helpers.ts` takes `db` from it. The codemod,
  `node scripts/postgres-fixtures-codemod.mjs [--dry-run] [--report] [<dir> <helper>]`, kept and
  re-run on each merge of main, moved 2,314 calls in 260 files; two `.run()`s that read D1's
  `rows_read` and the cost tests' metered bindings stay on `env.DB` until the cost tests are
  rewritten. `--report` counts what step 5 has to change: 180 strings with a SQLite-only form
  (`INSERT OR REPLACE` 35, `sqlite_master`/`PRAGMA` 33, SQLite's scalar functions 27, `rowid` 12,
  `strftime` 10, `INSERT OR IGNORE` 8, triggers 7, `json_extract` 7, `json_each` 6, a 0 or 1 as a
  boolean about 42). The apps' tests are left: the same codemod would move 129 calls in 34 of the
  app's files and 564 in 102 of the runner's (7 by hand), for step 10.

- **Step 5** — built — PR #858 — Core's SQL moved to Postgres, the lint check reporting; with it search's four readers onto `@composable-os/db/search` (step 6 says which and how)
  **Foundation** (PR #823): core runs on both databases until the switch, one code path, the
  Postgres form where they differ and SQLite's beside it only where no common form exists
  (`dialectSql`; `packages/db/postgres/README.md`, "How core reads and writes a column", for the
  coordinator to confirm); `@composable-os/db`'s `overlap.ts` (`flag`, `jsonColumn`, `jsonRows`,
  `typed`, the dialect helpers) and `catalogue.ts`; the Postgres handle rewrites `jsonList`,
  `.orIgnore()` and a raw statement's `?` once, for every call; a values codemod
  (`scripts/postgres-values-codemod.mjs`, 214 `JSON.parse`, 125 flags in 167 files). Core's
  Postgres run builds the whole baseline in a schema per test file (`buildSchema`, transactions of
  40 statements, about 3 s a file under load; dropped twenty tables a transaction, about 1.5 s: one
  transaction for all ran out of Postgres's 6,400 lock slots), runs in every core shard in CI, and
  lists its files by area (`packages/core/test/postgres/areas/`, one file per area). Activity and
  tasks proven on both; 61 of 331 files pass whole on Postgres. The work list
  ([`67-step-5-worklist.md`](67-step-5-worklist.md)): every file's result and first error, the
  causes, ten areas with the source each owns, and four type-map rows corrected (`jsonb` to `text`);
  `core_task.due_at` stays `text`. Left: the areas, the lint check, the cost tests' statement meter.
  **Area `staffing`** (branch `postgres-step-5-staffing`, merged with the local `postgres` on
  2026-12-08): 34 of 35 files on Postgres (4 after the first pass, 1 before), 23 with every case
  passing; 32 known failures in 11 files. The source: a pack's time as unix seconds through
  `epochSeconds` (`staffing/sql.ts`, beside step 7's `createTrigger`/`unixSeconds`); the claim's
  SQL takes `t.pg`; `core_staff_guard`'s `changes()` is a `WITH … RETURNING` on Postgres
  (`guarded`, `staffing/time.ts`); pay and leave lines inserted from JSON rows; flags through
  `flag`; `IS NOT DISTINCT FROM` in the feed's guards and a time entry's `unchanged`
  (`operations/staffing-time.ts`); a pay period's `start_date` matched as text; tie-breaks on id.
  The cost files read `meterDatabase()` (rows read on D1 only; SQLite's `EXPLAIN QUERY PLAN`
  checks on D1 only); test SQL reads Postgres's catalogue beside `sqlite_master` and
  `pragma_table_info`, casts `jsonb` audit columns to text, writes booleans and real times,
  holds a batch on the handle and races the pay locks through a Kysely plugin, not a D1 proxy.
  Known failures wait on: step 14 (cases that write SQLite's `INSERT/UPDATE OR REPLACE`
  themselves, 13), extensions (`operations/extension-ui.ts` reads settings with `JSON.parse`, 5;
  `content/published-text.ts` `json_extract` and `content/cache.ts` `randomblob`, 8), bookings
  (`operations/location.ts` `COLLATE NOCASE`, 6). Not listed: `practitioner-principal` (its
  `beforeAll` publishes: `randomblob`, extensions). Every changed file run alone on Postgres and on
  D1; core typechecked.

  `core_task.due_at` stays `text`.
  **Foundation, part 2** (PR #830): `meterDatabase()` (`packages/core/test/database-meter.ts`,
  exported by `test/database.ts` on both runs) counts statements and round trips, the same on D1
  and Postgres (a read one in one, a batch of n in one; creating a person 16 in 9 on both), with
  catalogue scans apart and D1's `rows_read` kept on D1 only for the overlap: the cost tests hold a
  path to statements. `meterStatements()` is a view of it, so its four files load on Postgres.
  `secondDatabase(name)` (`test/second-database.ts`): `DB_OTHER_CLIENT` or `DRAFT_COPY` on D1, a
  second schema built from the baseline on Postgres, dropped with the file's (`{ empty: true }`
  for a copy's target). How a file converts: `packages/db/postgres/README.md`, "Core during the
  overlap". The lint check, reporting only (`scripts/check-postgres-forms.mjs`, in `pnpm lint`;
  `--fail` at step 14): the SQLite-only forms in core's source and the apps by form, area and
  file, a fork's SQLite half apart; at d5b3883, 518 in 131 files (13 in forks), `json_each` 168,
  `json_extract` 162, `JSON.parse` of a `jsonb` column 50, `strftime` 33, `instr` 28, a flag as
  0/1 28; the foundation's files none. CI: core's Postgres run in shards of its own (`core
  postgres 1/2`, `2/2`, `--db=postgres`; `CORE_POSTGRES_SHARDS`), the D1 thirds D1 only and
  without the Postgres service; schemas are not dropped in CI. First run: the Postgres shards 1 m
  53 s and 2 m 40 s for 63 files (vitest 69 s and 113 s); the D1 thirds 8 m 16 s, 7 m 51 s (fast
  lane) and 6 m 51 s, against 9 m 38 s, 5 m 19 s and 11 m 15 s with the Postgres files in them.
  No cross-area blocker sits in a foundation file. Left: the areas.
  **`extensions`** — built — branch `postgres-step-5-extensions` (draft PR #833, superseded by the
  local merge) — build, content, dashboards, extensions, the HTTP surface, screen versions and the
  pack roles in forms both databases run (JSON columns through `jsonColumn`, flags as booleans,
  `json_each` lists as `jsonList`/`jsonRows`, `INSERT OR IGNORE` as `ON CONFLICT`, schema reads
  through `catalogue`/`tableColumns`, `julianday` and FTS5 forked); query SQL wired to step 8's
  validator and query reader (loaded only on Postgres: it reaches `pg`), `content.search` onto
  `searchPublishedText`. 33 of the area's 38 files on Postgres (11 before), 10 of them with known
  failures: records (`operations/record.ts` passing `mineWhere` its handle; an erase search over
  an `x_*` table), bookings (`agreements/people.ts`), staffing (`staffing/rosterers.ts`), step 11's
  preview copy (still D1's), the foundation's query reader in `buildSchema`. Waiting whole:
  `dashboards`, `query`, `dashboards-rows-read`, `deals`, `deals-dashboards` on the query reader and
  a Postgres `seedDatabase` (and `rows_read` proxies). Two cases are SQLite's own and skipped on
  Postgres (`INSERT OR REPLACE` in screen-versions; migration 0500's backfill in media). On purpose:
  `ALL_TIME` starts at 0001-01-01 (Postgres has no year 0); the shipped features are compared
  parsed (as text they never matched on Postgres).
  **Foundation, part 3** (branch `postgres-foundation-3`, merged locally, no PR): the shared fixes
  the areas asked for. Read counts' `last_at` with `greatest` on Postgres (`pipeline.ts`); the
  README warns that a bare flag misses D1's partial indexes written `WHERE x = 1`.
  `core_extension_fields`/`objects`.`definition` are `json` by judgment (the generator gained the
  type: key order kept, which the reconciler's text comparison and document fields read) and
  `core_payout_sync.since` is `date` by judgment; the baseline regenerated. A multi-valued
  field's filter reads `jsonb_array_elements_text` on Postgres where the caller names the database
  (`RelatedSource.values`); `marginsOf` and `backfillStockCounters` told the database by the
  reconciler. `racingDatabase` (`test/racing-database.ts`): a write landed before a call's first
  batch or after a matching read, on both runs (accounting-settings, finance-settings-guard,
  journey-birthday, stock-moves); commerce's cost tests (stock, stock-moves, goods,
  account-orders, the cooling off) on `meterDatabase`. `seed.ts` writes `ON CONFLICT DO NOTHING`
  and `TRUE`/`FALSE` (`dialect: "postgres"` casts people's instants). Step 8's query SQL in
  core: the extensions area's wiring (`checkReadOnlySql`, `runReadOnlySqlOnPostgres`) kept at the
  merge over this branch's own; added the reader's grants given back by the reconciler after it
  remakes the views (`queryReaderGrantsHere`, in `@composable-os/db/query-reader`, which loads no
  `pg`) and a reader in a test file's schema (`buildSchema`), so query SQL runs in core's tests. The tests of SQLite's data migrations 0600 and 0351 run on D1 only. Files
  that now pass joined their areas (ai: ai-rows-read, judge-job-change, judge-outbound,
  judge-widget; commerce: account-orders, stock, stock-moves; extensions: dashboards,
  dashboards-business-day; platform: today-items; records: document-field) and stale known
  failures went (pipeline, customer-pipeline, record, client-scope, the race and meter cases,
  the payouts). Left: staffing's items wait on its branch (`periodFingerprint`'s dialect in
  staffing-pay's test, its flags and meters); flag columns written `1`/`0` through Kysely's
  SQLite types (a bound `1` works on Postgres) change with `CoreDatabase` at the switch;
  `rows-read.test.ts` (D1's rows budgets, seeds through `env.DB`), `query.test.ts` (seeds through
  `env.DB`; its SQL is SQLite's) and `today.test.ts`' D1 meters; a filter compiled without the
  database (automations, memory, routines, views) still writes `json_each` for a multi-valued
  extension field; packs' Today items are checked by SQLite's validator; `/api/health`'s schema
  version on Postgres; the runner's second shard survey; step 12's redactor and version checks.
  **`extensions`, second pass** (branch `postgres-3-extensions`, merged locally): the builder's
  preview copy on both databases: `BuildPreview.database()` is the copy's `CrmDb` (its viewers,
  installed extensions and refused sends read through Kysely; cos-app's port wraps the draft's
  binding), and `@composable-os/db/postgres-draft` copies and drops a copy by schema name
  (`copySchema`, `dropSchemaCopy`; `copyClientSchema` and `dropDraftSchema` wrap them); core's
  `secondDatabase("draft-copy")` fills itself as a copy of the run's database (`copyOfRun`:
  `fillCopy` on D1, `copySchema` on Postgres, the whole baseline copied inside Postgres, so its
  cases take up to 120 s under load) and throws itself away (`throwAway`). Wiring the copy into a
  client's environment on Postgres (`client-draft.ts`'s `PreviewCopy`, the draft scope's
  `D1Database` paths) is still step 10's. Today's pack items are checked with `checkReadOnlySql`
  (Postgres's validator there; `visiblePackItem` is async); edited field options read with
  `jsonColumn`. The rest of the first pass's list (`build/erase.ts`, `extension-ui.ts`, content,
  `rosterers.ts`, `agreements/people.ts`) had already landed with the area merges. Every file
  with a known failure (114) was run whole on Postgres: 245 of 341 known failures passed and came
  off every area's list; twelve files passing whole joined their areas (platform 4, outside 3,
  records 3, messaging 2); a seed helper over `rawSql` (`generateSeed` in the run's dialect) lets
  `query` and `deals-dashboards` run on Postgres, 56 of 81 and 19 of 32 cases passing, not listed:
  their failing cases are generated names (the known-failure list takes only literal names) that
  compare the SQLite validator's words or run the Deals pack's SQLite dashboard SQL. Left in this
  area: `http-idempotency`'s and `practitioner-principal`'s erase case (records'
  `erase-stores.ts` search of an `x_*` table), `pack-role-mine` (records: `operations/record.ts`
  and `mineWhere`), the cost files on D1's `rows_read` proxies (`deals`, `dashboards-rows-read`).
  Each changed test file run alone on Postgres and on D1; db, core, cos-app and the runner
  typechecked; the app's two-client preview test and the runner's build-extension test run.
  **The `ai` area** (PR #832): 24 of its 28 test files run on Postgres (10 before), 9 cases
  known failures: 8 waiting on other areas (records: `operations/audit.ts`, `erase-stores.ts`,
  `search.global`; commerce: `entitlements.ts`; extensions: `extensions/intent.ts`), one on
  step 10 (a test that runs SQLite's migration 0351). Settings read with `jsonColumnOf`, the area's
  JSON readers take parsed `jsonb`, embedding's `json_each`/`json_extract` onto `jsonRows` and
  `->>`, hybrid search's lexical lists and `customersNamedIn` onto `searchDocs` (FTS5 kept as
  the SQLite arm), summaries' sources through a fork; an installed manifest's automations and a
  memory condition are compared by content (`src/ai/sorted-json.ts`), as `jsonb` reorders keys.
  adjudicator-rows-read and ai-rows-read hold their paths to statements on the shared meter (D1's
  rows read kept on D1 until the switch). Left out until another area: judge-outbound and
  judge-job-change (messaging), judge-widget (`operations/query.ts` reads `sqlite_master`),
  ai-rows-read (`seedDatabase`'s SQL is SQLite's, `packages/db/src/seed.ts`).

  **Commerce** (PR #843): orders' settings and the plan row read as `jsonb` (`jsonColumnOf`,
  `jsonColumn`); stock's moves, counters, sold movements and low-stock notices without
  `json_extract`, `json_each`, `randomblob`, `json_object` or `INSERT OR IGNORE` (`jsonRows`,
  `jsonList`, `typed` times; `soldStatement` and `stockCounterInsertMany` take the handle,
  `backfillStockCounters` an optional one); the moved-lines guard compares count and latest
  change apart (`IS DISTINCT FROM`), not as text; flags as booleans; `instr` forked; a boolean's
  `sum` as `count(*) FILTER`. 3 of 23 files on Postgres (entitlements with 1 known failure; its `rows_read` case on
  `meterDatabase`).
  The rest wait on records (`transitions.ts`' `IS ?`), outside (`customers/accounts.ts`' email
  fold and sign-up setting), platform (approvals), or step 7; the cost tests of `stock`,
  `stock-moves`, `goods`, `account-orders` and the cooling off still build their D1 meter (on
  first use now), to move onto `meterDatabase` with those files.
  **Commerce, second pass** (branch `postgres-2-commerce`, merged locally): all 23 of the area's
  files on Postgres, 4 cases known failures until the foundation's race hook (`order-adjustments`
  and `stock-moves` land a write between a read and a batch through `env.DB`). Changed: an
  automatic discount's dates compared as text where a typed `date` column meets `''`
  (`discounts/deal.ts`); `guesses.ts`'s upserts name `core_wrong_guess`'s columns (ambiguous
  beside `excluded` on Postgres); `routine-mail/marks.ts` writes one mark per value (a value marked
  twice in a batch: Postgres refuses an upsert reaching a row twice; SQLite kept the last, as now).
  The cost tests of `account-orders`, `order-adjustments`, `stock`, `stock-moves`, `goods` and
  the cooling off on `meterDatabase` (a discount on 50 lines: 70 statements in 15 round trips on
  both). Tests: flags and `jsonb` read with `flag`/`jsonColumn`, `LIKE` on `jsonb` cast to text,
  the catalogue for `sqlite_master`, a test trigger in either form, ISO times for typed columns.
  Other lists: `ai-hosted`'s, `finance-payouts`' and `finance-through-orders`' commerce entries
  off; `finance-invoices` into finance's list.

  **Messaging** (PR #837): 21 of its 23 test files run on Postgres (5 before), 7 whole, 14 with known
  failures listed in `areas/messaging.ts` (the D1 meter cases until the foundation's statement
  meter; the rest until the `records`, `ai`, `outside`, `bookings` and `platform` areas, each
  naming the form); `archetype-scheduled` and `http-client` wait for step 7 (a pack's install in
  `beforeAll`). The outbound kind's `max(boolean, boolean)` that stopped other areas' files is
  `(a OR b)`. A flag compared bare misses D1's partial indexes written `WHERE x = 1`: such reads
  keep a bound `1` or `= 1` on D1 (`dialectSql`).
  **Platform** (PR #836, branch `postgres-step-5-platform`): an approval's JSON columns read on
  both (`operations/approval.ts` and `today/host.ts` parsed with a fallback, which on Postgres
  silently gave the fallback: empty previews, no dependencies, wrong statuses); Today's pack items
  as `jsonb_build_array` on Postgres and their pair read with `jsonColumn`; the retention setting
  read with `jsonColumnOf`; the pending actions' compaction forked (`jsonb_agg`,
  `jsonb_build_object`, `jsonb_array_elements`; its sizes on Postgres are of the `jsonb`'s text);
  a compacted action's `input` reads as the JSON `null` it holds; a support user's
  `email_verified` written `false`; tests' reads of `jsonb` columns with `jsonColumn`, and
  `retention.test.ts`'s fixtures in forms both run. Cost tests: `acting-user-cost` and
  `assignment` held to statements (`meterDatabase`; assignment's rows budget dropped, it counted
  only reads run with `all`); `retention`'s rows and query plans kept on D1 only.
  `test/other-client.ts` on `secondDatabase("other-client")` (`otherRawSql`; `otherDatabase`
  kept for the files that still read the D1 binding). Messaging's list updated with the
  coordinator's go-ahead (the approval fix changes its outcomes). 23 of 30 files on Postgres
  (9 before), with known failures until the records, ai and extensions areas, the
  foundation (`pipeline.ts`'s read count) and step 10 (migration 0600). Left, waiting on others:
  `approvals` (records' `search.global`), `cross-flow` (`operations/import.ts`), the three
  `today` files (`query.ts`'s `sqlite_master`; `finance/book.ts`), `setup` (`location.ts`'s
  NOCASE, `customers/accounts.ts`'s `instr`), `s35-6` (`orders/settings.ts`,
  `operations/agreement.ts`), and `rows-read` (D1's `rows_read` and seeding only).

  **finance** (PR #845): `accounting/`, `finance/`, `invoices/` and
  their operations on both databases. 16 of finance's 23 files on Postgres (2 before), with known
  failures `until` the records area (its erase's `instr`), the commerce area (the currency
  setting), the foundation (two tests that proxy `env.DB` to land a write between a read and a batch) and a type-map row
  (`core_payout_sync.since` holds a date, mapped `timestamptz`). Forms fixed: settings read with
  `jsonColumnOf` (the first month), the close's and payout lines' JSON array inserts as typed
  columns (`jsonb_to_recordset`), `IS` with a literal as `IS [NOT] DISTINCT FROM`, `char(9)`
  as a tab literal, `sum(a = b)` as `count(*) FILTER`, `printf('%04d')` as a `CASE`, the
  unary `+` planner hint on SQLite only, `granted_permissions` with `@>`, `jsonList` for
  lists; a wrong value fixed on both: the late scan's inner `core_finance_period f` shadowed the
  outer row's `f` (SQLite fell back to the outer one; Postgres refused). Waiting on others:
  `invoices`, `quotes`, `finance-invoices` (commerce's currency setting and `order-fixtures.ts`'s
  `email_verified`, `staff-discounts.ts`, `agreement.ts`, `records/transitions.ts`), the cost
  tests (to move onto `meterDatabase`), `invoice-orders` (step 7).
  **Area `bookings`** (PR #838): agreements, checklists, allowance, capacity and the waitlist,
  locations, occupies and timed moves in the form both databases run (flags bare and written as
  booleans, JSON through `jsonColumn`/`jsonRows`/`jsonList`/`->>`, `lower()` for NOCASE,
  `IS NOT DISTINCT FROM`, instants bound in a SELECT list named `timestamptz`, julianday and
  strftime forked); the allowance's `total` period starts in year 1 (Postgres has no year 0).
  All 31 files on Postgres (4 before), 14 with no failure; 60 cases known to fail, every one
  another's cause with its `until`: extensions 44 (build/erase.ts reads jsonb as text, so
  person.erase fails; query.sql), messaging 8 (automations/moments.ts, routine-mail/marks.ts),
  staffing 4 (rosterers.ts's `json_extract`), step 10's migrations 3, records 1
  (acknowledge.ts compares who must read by `JSON.stringify`). The cost
  tests count with `meterDatabase()`; occupies' tests read triggers from either catalogue and
  leave SQLite's REPLACE shapes to the D1 run.

  **Records** (PR #839): the records area's source on one path for both databases. Text filters
  and sorts are `lower()` off D1 (D1 keeps `COLLATE NOCASE` and its indexes; a LIKE is lowered
  too), a list orders NULLs as SQLite does, tags match `lower(name)`; flags, JSON, IN lists,
  `INSERT OR` forms, instants and the catalogue as the overlap helpers say; CSV import's bulk
  inserts and updates read a jsonb array of rows (`jsonb_populate_recordset`); a merge's relation
  repoint and an erase's x_* scan fork `json_each`; `search.global` reads `searchDocs` on
  Postgres; erase runs FTS5's `optimize` on D1 only. 35 of the area's 48 files are in its list
  (9 before), 56 cases known failures waiting on other areas (outside's `json_each` and folded
  address, extensions' build-change scan, messaging, ai, bookings, staffing, platform's approval
  input), the statement meter, or steps 7 and 8. Not listed: `update.test.ts` (`core_migrations`,
  step 10), `record-views.test.ts` (D1's own binding), `s89-5-parties.test.ts` (the known-failures
  plugin also matches `packs/deals/test/s89-5-parties.test.ts?raw`), and the six files that install
  a pack and the four on the statement meter.

  **Records, second pass** (branch `postgres-2-records`, merged locally): 46 of the area's 48
  files on Postgres (35 before), one case a known failure (folded-address's D1 query plan and
  `rows_written`, which have no Postgres twin). Changed: an erase reads and searches an extension
  table's text columns as text and compares its relations as text (rich text and many-relations
  are `jsonb` since step 7); a merge writes a many-relation back as `jsonb`; who must read is
  compared with `valuesEqual` (`jsonb` keeps its own key order); `record.list` gives
  `mineWhere` the handle; a location's name sorts and compares by `lower(name)`; the current
  published version is read by the bare flag. Tests in forms both run (`jsonColumn`/
  `jsonColumnOf`, booleans, quoted aliases, `databaseFailure`); `note-levels` and
  `person-codes` on `meterDatabase` and the race hook; `search`, `duplicates-rows-read` and
  `erase-rows-read` seed through `rawSql` in the run's dialect, their statement counts on both
  and D1's rows read on D1 only. No area's list waits on the records area: entries that pass are
  off in every list (the ai, bookings, commerce, extensions, finance, messaging, outside and
  platform lists), and the few still failing name what they stop on now (other areas' tests
  reading a flag or `jsonb` as D1's text). Not listed: `record-views` (D1's own binding and
  SQLite's migrations, the extensions area's `record-views.ts`) and `update`
  (`core_migrations`, step 10).

  **Area `outside`** (PR #834, branch `postgres-step-5-outside`): 33 of its 47 test files run on
  Postgres (4 before), 75 cases in them known failures (`areas/outside.ts`; nearly all the records
  area's: `list.ts` NOCASE, `records/transitions.ts`' `IS ?`, `records/erase.ts`, `records/publish.ts`,
  the merge's `sqlite_master`; the rest ai's `guesses.ts` upsert, bookings' locations, extensions'
  `content/cache.ts` `randomblob` and `query.sql`, platform's approval, the pipeline's read counts,
  three cases still on a D1 meter). Changed: `foldedSql` and `mailboxSql` take the handle
  (`strpos` on Postgres, as the baseline's indexes); the outside copy's JSON loads
  (`jsonb_populate_recordset`), erase lists, mapping edits and notices' date arithmetic; the
  customers' `json_object`/`json_group_array`/`strftime` forks; flags and settings read and written
  in both forms; `me-portal` and `account-delete`'s cost cases on `meterDatabase`. Not listed yet:
  access, audiences-isolation, me-attention, customer-calendar-feed (a `beforeAll` stops on
  `content/cache.ts` or `records/transitions.ts`); intake, publish-requests, publishable-author,
  published-text (most cases on those, and publish-requests' cases are named by a template);
  outside-erase and outside-erase-scenarios (`records/erase.ts`); outside-bounds,
  outside-file-bounds, outside-ingest-cost, visibility-staff-unchanged (D1 meters over the whole
  file, to move onto `meterDatabase`).

  **The app's last 19 files, the preview copy, the manifest, the catalogue** (branch
  `postgres-5-app`, merged locally, no PR): every one of cos-app's 99 files on its Postgres list
  (80 before), each run alone on Postgres and on D1. Core: `ai/cache-review.ts`' optional `since`
  as a Kysely condition; `record-import.ts` compares by content (`sortedJson`); an agent job's
  erase scrubs its `jsonb` records and progress parsed; `pack-roles.ts` and `operations/audit.ts`
  read the manifest with `json_typeof`/`json_each`. The tests' own SQL in forms both run
  (`CAST(x AS text) LIKE`, `jsonColumn`, `flag`, `TRUE`, `ON CONFLICT`, `rawSql` in place of
  `env.DB`); `ten-minute-cost` on `meterDatabase()` (statements on both, rows on D1 only), the
  meter moved to `@composable-os/db/testing/database-meter` (core's path re-exports it).
  **The builder's preview copy on Postgres**: `postgres-preview.ts`' `previewCopyOverSchema`
  (`copySchema`/`dropSchemaCopy`, `method: "schema"`, no bookmarks, so Undo fills anew), handed
  to a fleet client's environment by the directory (`ClientPart.copy`, schema `d_<client>`;
  `draftSchemaPrefix` for tests) and to a single-client deployment's by `singleClientEnv`
  (`singleClientDraftSchema`); refused sends are recorded through Kysely on either database.
  Kept apart from `client-draft.ts`, which cos-client-db bundles without `pg`. The app's
  two-client `preview.test.ts` and the runner's two-client `entries.test.ts` draft case pass
  on Postgres (listed; the known failure off); `fleet.test.ts` fills, writes to and drops a
  client's copy. A copy of the whole baseline takes about 15 s locally (`build.test.ts`' case at
  60 s). **Manifest**: `core_extensions.manifest` and `core_extension_versions.manifest` are
  `json` by judgment (the pack's key order kept; baseline regenerated, the staff-feed trigger on
  `json_object_keys`), so `deals-dashboards` passes whole and its known failure is off.
  **Catalogue**: `catalogue.ts` finds the schema's tables and views through `pg_depend` by the
  namespace's oid and their indexes through `pg_index.indrelid`, never a scan of `pg_class`;
  measured on 1,056 relations, 140 ms to 65 ms; `test-postgres/catalogue.test.ts` checks the
  answers equal the old form's and that no plan scans a shared catalogue table. Left: the runner's
  `test/draft-scope.test.ts` on Postgres (unlisted): its automation case fails, the draft's
  runner call answering "callAs is not one of the runner's methods", to look at with the
  runner's list.

- **Step 6** — built — PR #820 — Search, the database side; core's readers move with step 5
  `packages/db/postgres/search.sql` (applied after the seeds, before the views): `core_search_docs`
  and `core_published_text` gain a generated `tsvector` column `words` (title or heading weight
  A, body B) with a GIN index; the six FTS5 sync triggers are replaced by it (`triggers.test.ts`
  lists them as replaced and checks the column, so every SQLite trigger is accounted for). A word
  is reduced by `core_search_words` (NFD, the combining accents dropped, NFC, all but letters and
  digits a space, then `simple`), on the text and on what is typed; `normalize` in place of the
  `unaccent` extension (built in and immutable, no `CREATE EXTENSION`). `core_search_query`
  makes at most 8 words prefix terms, all or any, or whole words in titles only; nothing typed
  reaches `to_tsquery`'s syntax. The readers' statements are `src/search.ts`
  (`@composable-os/db/search`: `searchDocs`, `searchPublishedText`; `ts_rank_cd` with the
  bm25 weights, ties by id; `ts_headline` snippets), tested in `test-postgres/search.test.ts`
  against the real Postgres. Differences from FTS5 (ranking, snippets, marks other than Latin
  accents, no `optimize`, the database's `LC_CTYPE` must be UTF-8): `packages/db/postgres/README.md`,
  Search. Left to step 5, which moves core onto Postgres: `operations/search.ts` (`search.global`:
  `searchDocs` with `objects`, `limit`, a 10-word snippet), `ai/hybrid.ts` (`lexical`: the
  same, and its any-word list with `every: false`), `operations/content.ts` (`content.search`:
  `searchPublishedText` with the object, fields, `SEARCH_SCAN` and `SNIPPET_WORDS`),
  `assistant/memory.ts` (`customersNamedIn`: `searchDocs` with `titleOnly`, `prefix: false`,
  `every: false`, people and organisations, limit 50), each passing `terms.join(" ")`; `ftsQuery`
  goes; `records/erase.ts` drops the FTS5 `optimize` statement.

- **Step 7** — built — PR #858 — The reconciler, the `rec_*` views, the formula compiler, `cos ext check` and `cos ext test`
  PR #831. Built, one code path for both databases (`onPostgres(db)` where the two differ): the reconciler
  writes an `x_*` table's columns in the mapped types (`boolean`, `jsonb` for json, multi-select
  and many-relations, `timestamptz`, `date`, `double precision`, `bigint`, `text COLLATE "C"`),
  its indexes and uniques (a case-folded unique on `lower()`), names over 63 bytes cut and ended with
  a hash, and a date field turned date-and-time by `ALTER … TYPE timestamptz USING`; the reserved
  column words are SQLite's and Postgres's (`pg_get_keywords()` R and T, `sql-keywords.test.ts`
  probes both). The `rec_*` views read JSON with `#>`/`#>>` and booleans as booleans. The
  generated triggers (time claims, thing claims, pay lock, times that follow, margins, required
  accounts, `agree`, the acceptance hold) are written once (`extensions/triggers.ts`) as SQLite's
  `CREATE TRIGGER … BEGIN … END` or a PL/pgSQL function and trigger raising the same rule code;
  the capacity and allowance backfills too. A reconcile is one batch (one unit, one Sync); its
  statements count against Postgres's lock table per relation, not per statement, so a pack's
  install stays within it. Formulas compile to Postgres (`compileFormula(…, { dialect })`);
  `packages/db/test-postgres/formulas.test.ts` runs each formula of a list over the same rows on D1 and
  Postgres and compares them; the differences that remain are `POSTGRES_DIFFERENCES` (5, each
  tested). Core files now past a pack's install and green, added to their areas: `leads-install`
  (extensions), `record-tabs` (records), `sellable-finance` (commerce); about 35 more now install
  and fail later in other areas' SQL (`json_extract` in staffing/rosterers.ts, `COLLATE NOCASE`
  in list sorting, `randomblob`, `current = 0`, fixtures' `INSERT OR IGNORE`). `cos ext check
  --postgres` (and `cos ext test --postgres`, which checks the install first) builds the core
  schema from the Postgres baseline in PGlite (0.6.2, in memory, through `pglite-socket` and the
  host's own handle) and installs the extension in it; a client repository installs
  `@electric-sql/pglite` and `@electric-sql/pglite-socket`. PGlite as found (its docs are silent
  on most of it; probed): PL/pgSQL triggers, stored generated columns, `COLLATE "C"` (the database
  is UTF8 with the C locale) and ICU collations work; contrib extensions are only those built into
  PGlite (`btree_gist`, `unaccent`, `pg_trgm`, `citext`, `pgcrypto`…, loaded by option),
  pgvector and PostGIS are separate packages, no other C extension can be added; it is one
  connection (the socket server multiplexes, "not all cases" covered), so the check's pool holds
  one and nothing concurrent (the client's lock, two writers at once) is tested there.
  Left: `core_extension_fields`/`objects` `definition` as `jsonb` loses key order (a type-map
  judgment for the owner; `document-field.test.ts` reads it); the registry's `related.from` still
  reads `json_each` (records' area); `marginsOf` in staffing/index.ts still uses SQLite's scalar
  `MAX`/`MIN` at run time (staffing's area).

  **The packs' SQL, second half** (branch `postgres-7-packs-b`: deals, leads, jobs, equipment,
  offers, courses, content, dailychecks, forms, knowledge, lifecycle, rostering). One form both
  databases run where there is one: Equipment's register search is `lower(x) LIKE '%' || lower(?) ||
  '%' ESCAPE '\'` with the search's wildcards escaped (no `instr`); Jobs' unbilled amount is
  `CAST(round(round(CAST(… AS NUMERIC), 6)) AS BIGINT)` (Postgres has no `round` of a double with
  digits); Offers and Courses compare booleans to `TRUE`/`FALSE`; Courses' stats binds `?` (with the
  sweep's quoted columns), since query.sql refuses named parameters on either database (it failed
  on D1 too). Dashboards as the first half carries them:
  Leads' `converted-this-month` and `per-week` and Courses' `done-by-week` and `quiet` in
  `PACK_POSTGRES_SQL`; db's `dashboards.test.ts` validates a form over a pack's own views and runs
  those over core's. `cos ext check --postgres` loads again (the CLI's bundle gives pg, CommonJS, a
  `require`). The runner's list gains deals, equipment, jobs, jobs-acceptance, jobs-billable, leads,
  offers, s39-8 and stage-history-parity (tests read a boolean or `jsonb` column as either database
  gives it; rostering-checklists runs SQLite's REPLACE shapes on D1 only). Every one of the twelve
  packs passes `cos ext check` and `cos ext test`, plain and `--postgres`. **Left:** tool SQL with
  no form both run, three known failures until a pack has a way to carry a Postgres form of a
  tool's SQL: Deals' `stageMetrics` velocity (`julianday`) in deals and stage-history-parity, and
  Courses' `stats` weeks (`date`/`strftime`); rostering-checklists passes on D1 and its SQL is
  in both forms, but its Postgres run loses connections ("Connection terminated unexpectedly",
  client-side; the server logs nothing) in a different case each run, also on the recreated
  server (300 connections), so it is not listed yet: the handle's connections in workerd under its
  largest cases (400 shifts, 200 runs of 50 steps) are the lead.

  Packs, first half (branch `postgres-7-packs-a`, 2026-12-09): Bookings, Memberships, Programs,
  Shop and Ticketing. A dashboard widget with a form both databases run is written once in its
  pack in that form (Bookings `by-hour`: `CASE … || CAST(CAST(b.minute AS integer) / 60 AS text)`;
  `misses-by-member` orders by `count(*)`; Shop `best-sellers` groups by the expression, since
  Postgres resolves a GROUP BY name to an input column first, `v.item`); one with none is in
  `PACK_POSTGRES_SQL` (`packages/core/src/dashboards/overview-postgres.ts`, the shape Deals and
  step 8 use, read by `shippedDashboards` on Postgres only): Bookings `misses-by-month`,
  Programs `quiet-count`, `quiet`, `planned-done`, `sets-by-week` (grouped by
  `date_trunc('week', …)`, as Programs' session has a `week` column), Ticketing `by-day`. No
  contract change was needed: the packs take these forms at the switch. Ticketing's balance
  reminders read each day as two instants (`>= ?1 AND < ?2`), a form both databases compare.
  Core: `person.find` reads `lower(CAST(emails AS text))` (jsonb). Tests: flags read with
  `flag` (`bulk`, `routine`, `ordinary`; `mailFlags` in routine-mail-fixture.ts), `NOT test`
  for `test = 0`, Programs' layout compared as JSON (jsonb keeps no key order), the plan
  change's proration order awaited (it comes from the provider's own event), the drop-in race
  takes the expiry sweep's conflict as an outcome (the sweep is one batch whose version check
  refuses it whole; the next minute's sweep takes the rest), a held reminder first turns down an
  earlier test's waiting action (D1's storage is reset per test, the Postgres schema is the
  file's), and Ticketing's 500-guest rush runs at most 20 at once on Postgres (all 500 on D1).
  Bookings was not quarantined by its own SQL: the routine mail files failed on the 0/1 flags and
  `test = 0`, and the dropped connections of the shared Postgres failed runs (three in a row
  quarantine a pack). The runner's list gains 14 files (bookings-attendance, -dashboard,
  -drop-in, -messages, memberships, memberships-changes, programs, programs-coach,
  programs-dashboard, routine-mail, routine-mail-reads, routine-messages, shop, ticketing), each
  run whole on Postgres and on D1; `pnpm cos ext check` and `ext test` pass for the five packs,
  plain and `--postgres`.

- **Step 8** — built — PR #829 — Query SQL: validator, reader role, timeout, dashboards rewritten
  `@composable-os/db/query-sql` (`packages/db/postgres/README.md`, Query SQL): a validator on
  Postgres's lexical rules (one `SELECT` over the client's `rec_*` views, allow-listed functions
  and types, reserved prefixes refused, SQLite's functions refused with what to write instead);
  a reader role per client schema made by `createClientSchema` (`SELECT` on `rec_*` only) and
  dropped with it, and a `SECURITY DEFINER` `cos_query` owned by it, so the SQL runs as the reader
  and cannot set a role; each run is a read-only unit with a transaction-local
  `statement_timeout`, decoded as the new `timeout` kind (57014), `RESET ALL` at its end. The
  handle gained a Describe-only statement and `runReadOnlyUnit`. `test-postgres/query-sql.test.ts`
  proves, with the validator bypassed, that client A reads neither B's schema nor B's function,
  the registry, base tables nor the catalogue's protected rows, that the escapes are refused, the
  timeout ends a query and nothing stays on the connection; `query-sql-validator.test.ts` (123
  cases). Dashboards: core's Overview ported (`packages/core/src/dashboards/overview-postgres.ts`,
  equal to D1's rows in `dashboards.test.ts`) and the packs' 9 widgets over core's views; the 77
  widgets over extension views are listed for step 7 with what each needs. Left: core's callers
  (`query.ts`, `dashboards/run.ts`, `params.ts`'s `?NNN` → `$n` and `ALL_TIME`'s year 0) move with
  step 5 or the switch; the reconciler must re-run `queryReaderGrants` after it remakes views;
  core's per-file test schemas have no reader. Residual: `pg_notify` (refused by the validator
  only) and the catalogue's names are visible to the reader.

- **Step 9** — built — PR #858 — Core's suite green
  **First part (the unlisted files and the slow test):** of the 52 core test files in no area's list,
  45 are now listed (after `postgres`'s foundation 3, records and extensions merges): this part
  lists 35 of them (15 passed already; 20 after their cost meters moved to `meterDatabase` and their
  own SQLite forms to the common form or a fork on `dialect` in the test, D1 unchanged). The meter
  gains `largestRoundTrip`; `invoices.test.ts`'s race uses the race hook; `quote.reviseAs` writes
  `tax_by_rate` as JSON text on both. Known failures left: `update.test.ts` (6: `buildSchema`
  makes no `core_migrations`, which `createClientSchema` records and `update.*` reads),
  `today.test.ts` (2: Today's `host.takings` is left out on Postgres, cause not traced),
  `publishable-author.test.ts` (1: `record.import`'s author-only check), all three fixed in the
  second part. **The slow test**
  (`http-isolation.test.ts`, "no response holds a value from B's rows"): about 33,000 HTTP calls,
  155,000 units (4.7 a call: the schema stamp, the idempotency claim and its release, the audit),
  connections reused throughout (1.6 s waiting for the pool in all); a unit about 1.2 ms on the local
  Postgres in workerd against about 0.3 ms a statement on D1. The handle wrote every protocol message
  of a unit as its own socket write (pg-cloudflare has no cork); it now writes the group as one
  buffer: a read unit 0.75-0.93 ms to 0.42 ms, a write 0.86-1.1 ms to 0.37-0.44 ms, the case 184 s to
  119 s at the same load (D1: 46 s). Under a load of 20 to 30 the invoke twin
  (`audiences-isolation.test.ts`) and four 20-second cases still time out. **Left:** `query` and
  `deals-dashboards` (`seedDatabase(env.DB)`), the rows-read files `dashboards-rows-read`,
  `deals`, `rows-read` and `visibility-staff-unchanged` (D1 proxies and rows budgets to rewrite as
  statement budgets, the last a D1 golden of rows read), and `record-views` (`rebuildRecordViews`
  takes a D1 binding: a Postgres import carries no views, step 7).
  **Second part (branch `postgres-4-files`):** those 7 files are listed and pass on both runs.
  `query`: SQL in the common form or forked on `dialect` where the validators word a refusal
  differently; a Postgres refusal naming an old view name says its new name, as on D1. The Deals
  dashboards' SQLite forms are rewritten for Postgres (`DEALS_POSTGRES_SQL`, beside
  `PACK_POSTGRES_SQL`). The rows-read files count statements on both (the query reader's own
  `set_config`/`RESET ALL` and catalogue reads left out) and rows on D1 only;
  `rows-read-meter.ts` is gone. `visibility-staff-unchanged` compares values whatever their key
  order (a hash of sorted keys, recorded beside D1's exact rows) and statement counts; a boolean
  exports as `1`/`0` on both; search snippets (`ts_headline`) are left out on Postgres.
  `rebuildRecordViews` and `importedStateProblems` take the handle (views dropped with CASCADE,
  the reader's grants re-run on Postgres). `buildSchema` records the baseline in
  `core_migrations`, so `update.test.ts`'s 6 pass; `today.test.ts`'s 2 were the query reader's
  statements in its count and a jsonb audit read in the test (Today was right); `restoreVersion`
  builds values in the content's field order (jsonb had put `about` first), which fixes
  `publishable-author`. `update.apply` takes `backupTaken` and `update.rollback`
  `databaseRestored`, passed to the updater (its Postgres path, step 12, refuses without them);
  `update.status` offers a rollback on Postgres, where a run keeps no bookmark. Known failure
  left: `deals-dashboards` "lists them read-only…" (`core_extensions.manifest` is jsonb and
  loses the order views are declared in; making it `json` is a type-map decision, and
  `pack-roles.ts` reads it with jsonb functions).
  **The full run's timeouts:** the full local run (`pnpm --filter @composable-os/core test:postgres`,
  326 files) ran 9 files at once (vitest's default on 10 cores), each building a whole schema
  (about 13,000 objects) on one container, which ran at nearly all its 10 cores; cases that take
  0.3-2 s alone took 5-20 times as long (`subscription-sweep-hourly` 1.9 s alone, 20 s in the run;
  `occupies-cost`'s reconcile 0.4 s, 12.8 s). Before: 1,672 s, 50 failed, every one a timeout or
  a timed race (load 30, beside a second full core run). `vitest.postgres.config.ts` now runs 4
  files at once (`COS_POSTGRES_WORKERS` changes it): 705 s, 7,629 passed, none failed (load 5-11).
  `occupies-cost`'s reconcile case counts statements (two clash passes, six statements) in place of
  a 1.5 s wall clock; `inbox.test.ts`'s stale known failure is gone. `http-isolation`'s slow case
  still took 223 s in the run (72 s alone) against its 300 s limit. A schema copied from a template
  was not built: Postgres has no schema copy (only `CREATE DATABASE … TEMPLATE`, a database a file),
  and the build is a few seconds of a file's time, not what timed out.
  **The handle's two problems (2026-12-08):** "Connection terminated unexpectedly" at connect, with
  nothing in the server's log, is Docker Desktop's port forwarder running out of ports: it opens
  each forwarded connection from the VM's ports 55000-65535 (10,536), and a connection the client
  closes first leaves that port in TIME_WAIT for 60 s, so past about 175 new connections a second
  across the machine every new one is dropped. Since step 10, `env.DB` in the apps' and packs'
  suites opens a connection a unit (`hyperdriveConnection`), and pg ends a client by closing its
  side straight after Terminate. Measured from one file, 38,400 units over 32 connections: the VM's
  TIME_WAIT rose from 871 to 7,962 in 10 s, and 9,491 units failed; with `hyperdriveConnection`
  now sending Terminate and letting the server close first (`endServerFirst`), the VM's count
  stayed at 6,293 (the TIME_WAIT is the server's, on port 5432) and none failed. The sweep merge
  changed nothing in packages/db (`git diff c272ae78 a7168013 -- packages/db` is empty). Through
  Hyperdrive the Worker's connections end at Cloudflare and the server's stay pooled, so the order
  changes nothing there. The core run after it: 641 s, 7,731 passed, 8 failed in 4 files (and 4
  files at suite level), every one "Connection terminated unexpectedly" at connect, while other
  sessions' runs without the change (47,088 SET TRANSACTION warnings from them in those 11
  minutes) kept the forwarder's ports full; core's own pool opens few connections. **SET
  TRANSACTION** applied (a session at REPEATABLE READ still ran units at READ COMMITTED, and a
  write in a read was refused, 25006) but the server warned on every unit; the first statement is
  now `set_config` of `transaction_isolation` (and `transaction_read_only` for a read), silent,
  and a session at another level refuses the unit (25001). Tests in `one-sync.test.ts` (the
  refusal, the level, no notice) and `fleet.test.ts` (the server closes first); round trips and
  statements unchanged, a unit 0.32-0.41 ms before and after. **The assistant's restart hang
  (2026-12-08):** the server's close ended only the runtime socket's readable side, and with
  nothing closing it after, a Durable Object holding such sockets could not be evicted: the app's
  `assistant.test.ts` "keeps one thread per user that survives the object restarting" hung at
  `evictDurableObject`. `endServerFirst` now closes the socket once the server has (a passive
  close, still no TIME_WAIT on the client's side); `fleet.test.ts` checks it. The app's Postgres
  config: 826 passed, 1 failed (`build.test.ts`'s monthly-limit case at its 60 s limit under
  load 10-14; the file passes alone, 9/9 in 17 s); packages/db's Postgres tests 410 passed.
  **The known failures (branch `postgres-4-known`):** the area lists' known failures went from 59
  to 8, every one of those the other step-9 session's (`update.test.ts` 6, `today.test.ts` 2);
  bookings, ai, commerce, messaging, outside and staffing list none. **Source:**
  `automations/moments.ts` binds its minutes as `CAST(? AS double precision)` (Postgres could
  not type a bare `$4 IS NOT NULL`); `agreements/people.ts` quotes the `"paidUnsettled"` alias
  (Postgres folds an unquoted one to lower case, so erase never marked a paid, unsettled
  purchase's acceptance erased); `record.restoreVersion` copies a version's fields in the
  object's order, not `jsonb`'s key order, so the first field refused names the refusal on both.
  **Tests:** the cost tests still on D1's own meter (`daily-digest`, `inbox-cost`,
  `inbox-saved-replies`, `journeys`, `notification-delivery`, `notifications`, `sync`,
  `customer-email-change`) are on `meterDatabase()` and hold a number of statements on both runs
  (measured equal on both), D1's rows_read and `EXPLAIN QUERY PLAN` kept on D1 only
  (`notifications`' plans read on Postgres too, after `ANALYZE`); the meter keeps each
  statement's bound values (`MeteredStatement.params`) so a D1 check can explain a read again.
  The races over `env.DB` (`outside-file-review`, `order-adjustments`) use the race hook,
  whose `afterRead.matches` now sees the bound values. Staffing's statement-shape cases run on
  both through `test/replace-shapes.ts`: SQLite's `INSERT OR REPLACE`/`UPDATE OR REPLACE` on
  D1, and on Postgres the upsert of every column on the key and a plain `UPDATE` (fillers
  `'x'` in `timestamptz` columns became an ISO time; `core_staff_offer`'s REPLACE is refused as
  `replaced` on D1, `closed` on Postgres). The tests' own `rowid` (agreement-erase: `ORDER BY
  at DESC, id DESC`), `LIKE` on `jsonb` (`CAST(… AS text)`), `String()` of a `jsonb` input and
  flags compared to `1` (`flag()`) moved to the common forms. **D1 only, with the reason in
  the file** (`it.skipIf(dialect === "postgres")`): `locations`' three re-runs of migration 1390
  (a Postgres schema starts from the baseline, with no migration to run again) and
  `folded-address`'s query plan and rows_written. Every changed file passes alone on Postgres
  and on D1; core's `tsc` passes. Not run: the full Postgres suite (it needs the machine to
  itself).
  **CI's Postgres shards (branch `postgres-4-ci`):** core's Postgres shards failed on GitHub's
  runners (run 48075291265: about 100 timeouts, "Connection terminated unexpectedly", "the
  database system is in recovery mode"). Two causes, neither the tests' limits. The service
  container had Docker's 64 MB of `/dev/shm`: a parallel query in `buildSchema` failed to grow
  its shared memory ("No space left on device"), a backend died and the server restarted in
  recovery, failing every file then running. And CI kept every file's schema (no drop, to save
  1.5 s a file), so the catalogue grew by about 13,000 rows a file, and the reads that scan
  `pg_class` whole (`catalogue()`, the reconciler's) went from milliseconds to seconds a call by
  a shard's end: `leads-install` 0.23 s alone, 21 s late in a shard; `staffed-cost`'s
  wall-clock check 11.7 s against 1.5 s. Now: the unit job starts its Postgres with `node
  scripts/postgres.mjs --throwaway` (the same image and port; 1 GB of shared memory, and
  `THROWAWAY`'s settings: fsync, synchronous commit and full-page writes off, minimal WAL, 1 GB
  shared buffers, 300 connections, no JIT), for every shard that runs Postgres (core's, the app's,
  the runner's, the rest); the e2e-on-Postgres service gets the shared memory. Files drop their
  schemas in CI too (`COS_POSTGRES_KEEP_SCHEMAS` is a knob, off unless set). Core's Postgres run
  is in four shards (`CORE_POSTGRES_SHARDS`) of three files at once (`COS_POSTGRES_WORKERS=3` in
  the workflow, passed through turbo) on the standard lane (GitHub's 4 vCPU, 16 GB; the fast lane
  is Namespace's 8 vCPU, 16 GB). Run 48089357780: the four shards 4 m 49 s, 4 m 54 s, 9 m 2 s
  and 7 m 43 s (vitest 242 s, 248 s, about 6 min and 415 s), every file passing, no stale known
  failure printed; with the schemas kept (run 48084126052) the same shards took 7-11 min, 3 cases
  failing. Seen on the way, for step 13: `catalogue()` scans `pg_class` for `current_schema()`
  (no index on the namespace alone), so its cost grows with every client's schema in a fleet's
  database.
  **Main merged in (branch `postgres-5-main`):** #825, #828 and #844; the CLI's and the release
  build's conflicts keep both sides (the Postgres flags and `manifest.postgres` beside #825's
  `--images-pushed`, `--checksums-only`, `manifest.platform` and `manifest.host`). The baseline's
  `--check` is clean and the fixtures codemod moves nothing. Run 48089357780's two failures were not
  Postgres's: CI's "npm packages" built the default build host's release (the fixture, since stage
  92 Part D) while `check-npm-packages.ts` asked `cos create` for `DEFAULT_HOST`'s (crm), which went
  to GitHub for it; it now defaults to `BUILD_HOST`. The two desk cases in `bookings.spec.ts` waited
  for a "Front desk" tab the fixture product (#821) labels "Book someone in" (the run's page
  snapshot shows it); the full e2e suite had not run on main since #821. Not yet confirmed by a CI run.
  **"npm packages" after #844 (branch `postgres-6-npm`):** full run 48101364398 failed the fresh
  client repo's `apps/mobile` type-check: native-base's new icon parts import
  `lucide-react-native` (with `react-native-svg`), which its `block.json` declares, but
  `cos create --with-mobile` copied the Account tab's blocks and dropped the packages they import
  (in this repository the template type-checks against `blocks/node_modules`, so nothing showed
  it). `cos create` now adds the copied blocks' packages to the mobile app's `package.json`
  (`cos add`, in a repo that is the client's, still prints the install command);
  `client-repo.test.ts` checks every copied block's packages are there. The release check
  (`build-release.ts`, `npm-packages.ts`, `check-npm-packages.ts`) passes locally.

- **Step 10** — built — PR #858 — The Cloudflare host: Hyperdrive, the client's environment, the registry, sign-in, the apps' statements
  **Part 1, built (PR #827):** the registry as a schema and a schema per client, beside the D1
  path and chosen by `COS_REGISTRY = "postgres"` with a `HYPERDRIVE` binding (`hostMode` fails
  closed on one without the other, or with `REGISTRY` bound too). `packages/db/postgres/registry.sql`:
  the registry's tables in Postgres types (flags `boolean`, instants `timestamptz`, sealed bytes
  `bytea`, the operator's state `jsonb`), every SQLite trigger of `registry-migrations/` to 1738
  ported or replaced (one statement-level stamp trigger a table; the generation and first service
  written in a `BEFORE INSERT`/`UPDATE` trigger). `@composable-os/db/postgres-fleet`:
  `clientSchemaName` (`c_<id>`, from a valid client id only), `prepareFleetDatabase`
  (`prepareDatabase`, then the registry in one batch if absent), `createClientSchema` (schema,
  baseline, seeds, search, views, triggers and `core_meta.schema_version` in one batch under the
  client's lock: all or nothing, refused if there), `dropClientSchema`, `clientDatabase`,
  `hyperdriveConnection` (a pg client per unit over the binding: nothing held between units, so
  one handle serves every request of a client in an isolate), and the registry's readers (the
  snapshot as one statement, so one snapshot). `@composable-os/db/postgres-files`:
  `splitPostgresStatements` and `baselineFrom` (the order, now in one place). The directory reads
  the registry through a reader (D1 or Postgres; `registrySnapshotOf` and `openClientSecrets` are
  shared) and on Postgres builds `DB` as the client's schema's handle; `createCrmDb` returns a
  CrmDb it is given, so the entries' `createCrmDb(env.DB)` stand. Tests against the local Postgres
  in workerd: `test-postgres/registry-schema.test.ts` (made once, every trigger accounted for, the
  stamp, the rules, the checks, sealed bytes, the snapshot as D1's) and `fleet.test.ts` (24
  interleaved concurrent requests of two clients by id and by hostname each see only their own
  rows; an unknown, malformed, paused, moving or behind client gets no environment; an active
  client with no schema finds no table; create fails whole at its last statement, refuses a second
  time, and drop leaves the other client). Deviations: the stamp moves once a statement, not once
  a row (a host compares stamps, never counts them); until the switch the baseline's version
  (1870) is not `CORE_SCHEMA_VERSION` (from the SQLite files), so the operator's step 11 must
  record a Postgres client's version from the baseline it was made with; schemas are kept apart by
  the path, not by privilege (one role reaches every schema by a qualified name; step 8's reader
  role limits query SQL); a client on Postgres has no builder's preview copy until step 11.
  **Part 2, built (PR #835):** sign-in: `packages/auth` takes the client's handle (`AuthDatabase`, a
  CrmDb or the D1 binding it wraps) and its five raw statements are Kysely on it; on D1 better-auth
  is still given the binding, on Postgres its Kysely adapter as `"postgres"` over the handle's
  `query` with `transaction: false` and a plugin that reads its date columns as `Date`s (with dates
  supported the adapter converts nothing back, and the handle returns instants as strings);
  `test-postgres/sign-in.test.ts` (the first admin, sign-in, the session, sign-out, an expired
  session, a deactivated person, an invite's staff code with its grants, a customer's code). The
  app's 5 and the runner's 9 raw statements through `createCrmDb(env.DB)` in the overlap form;
  `getMigrationLevel` takes a handle. The other readers of the registry on a request's path
  (`front.ts`, `workspace-transfer.ts`, the app's health) read D1 or the Postgres registry by
  `registryKind` (`postgresRegistryOf` and four readers in `postgres-fleet.ts`;
  `test-postgres/registry-readers.test.ts`). `HostBindings.DB` is `D1Database | CrmDb`, as are the
  app's support, operations and updater environments. The fixtures codemod over the app's tests (129
  calls in 34 files) and the runner's (564 in 102, 7 by hand), each with a `test/database.ts`; a
  Postgres run for each app (`vitest.postgres.config.ts`, `COS_TEST_DB=postgres`: a `HYPERDRIVE`
  binding, `env.DB` the handle for a schema of the test file's own built from the baseline;
  `@composable-os/db/testing/postgres-suite`), run by each app's test script in every shard, CI's
  app and runner shards given the Postgres service. The lists (`apps/*/test/postgres/list.ts`) are
  from CI's survey of every file: 47 of the app's 98 pass whole, 8 of the 86 runner files surveyed
  (its second shard's 43 were not: that shard's D1 run failed first, since fixed); most listed files
  read little SQL, the rest wait on core's SQL (step 5's areas). Deviations: better-auth's
  `validateSchema` is off on Postgres (it reads every schema's tables, on each request's instance);
  on Postgres `/api/health` reports the schema behind until the switch (the baseline's 1870 against
  `CORE_SCHEMA_VERSION`, as part 1 found for the directory).
  **Part 3, built (branch `postgres-3-step10`):** the two-client suites on a fleet on Postgres:
  `vitest.two-client.postgres.config.ts` in each app (`twoClientRegistry`: `COS_REGISTRY = "postgres"`
  and `HYPERDRIVE` in place of `REGISTRY`), its files in `test-two-clients/postgres-list.ts`, run by
  each app's test script; `setUpTwoClients` on Postgres builds the registry from `registry.sql` and
  each client by `createClientSchema`; `@composable-os/db/testing/two-clients-db` gives the suites
  either database (`asD1`, `twoClientRegistryDb`, `makeTwoClientDatabase`). The app's 6 of 7 files
  pass (60 cases), the runner's 6 of 7 (76, 2 known failures). The runner's automation runs append a
  step with jsonb concatenation on Postgres, read manifests, triggers, steps and specs with
  `jsonColumn`, and the shipped stamp's rows with `jsonb_agg`. The in-app updater on Postgres
  (`apps/app/src/server/updater.ts`): over the `HYPERDRIVE` binding's `postgresDeployment` (one
  client's schema, never a fleet), an upgrade refused until the backup is confirmed (`BACKUP_NEEDED`,
  a failed run at step "backup"), migrations by `migrateClientSchema` with no bookmark, a rollback
  only with `databaseRestored` and the run's applied migrations (`appliedMigrationsOfRun`, moved to
  `@composable-os/release`). The version checks: `expectedSchemaVersion("postgres")` is the baseline's
  (`POSTGRES_SCHEMA_VERSION`, generated from the baseline's header and `postgres/migrations/`), used by
  `getMigrationLevel` on Postgres and by the directory (`ClientDirectory.codeSchemaVersion`), so
  `/api/health` and a client on the baseline are up to date. `scripts/dev-postgres.mjs` records the
  baseline's `core_migrations` row (as `buildSchema` now does for the tests' schemas).
  The apps' `env.DB` on Postgres takes a connection per unit (`hyperdriveConnection`), not a pool: a
  pooled socket opened in a test was refused in a Durable Object under test, which hung most of the
  runner's files. Every file not listed was then run alone: the lists grow to 80 of the app's 99
  files and 48 of the runner's 129; the D1-only `email_verified` 1/0 and `INSERT OR IGNORE` in the
  tests' own SQL are in forms both run. Deviations: the two-client suites keep the fleet's fixed
  schema names and give each run a database of its own (`cos_two_<pid>_<n>`, made and dropped with
  its query readers' roles by `two-clients-postgres-setup.ts`), one file at a time, instead of a
  schema prefix, which the Workers under test could only be given by a setting a deployment could
  be given too.
  Core's `update.apply` and `update.rollback` pass it `backupTaken` and `databaseRestored` (step 9).
  The runner's remaining files (2026-12-09): the list grows to 97 of its 129 files, every one also
  run on D1. The tests' own SQL is in the form both run (`jsonColumn`, `flag`, `CAST(x AS text) LIKE`
  on a `jsonb` column, `->>`, `catalogue` and `tableColumns` in place of `sqlite_master` and
  `PRAGMA`, the seed by `generateSeed` with the run's dialect). Their cost meters are the shared
  meter: core's `database-meter.ts` is `@composable-os/db/testing/database-meter` (core re-exports
  it); the apps' Postgres `test/database.ts` gives `meterDatabase`, `dialect` and
  `statementsDuring` (every statement through the file's handle, which is metered from the start,
  as the D1 run counts what `env.DB` prepares); the runner's `meterStatements` and `queriesOf` are
  over them, with rows read and written and the query plans checked on D1 only. Sources: the runner
  read an automation's `enabled` as `=== 1` (a manual run was skipped on Postgres) and parsed the
  executor's storage values, a `jsonb` that may hold a bare string, with `JSON.parse`; core's
  `refundSpend` used SQLite's scalar `MAX` (now a `CASE`) and `refund-due.ts` a `LIKE` on
  `jsonb` (now on its text, by the value's opening quote). `shipped-stamp`'s product setup case
  passes once `postgres` is merged in (its `it.fails` turned CI red): no known failure is left in
  the two-client list, and `draft-scope` passes whole.
  **The runner's remaining files** (branch `postgres-7-runner2`): 113 of the runner's 129 files run
  on Postgres (97 before; all 129 once merged with the packs sessions' branches, which fixed the
  packs' SQL), and the two-client `products.test.ts`. The connection drops CI and the
  shared local Postgres showed ("Connection terminated unexpectedly", "too many clients") came from
  each unit of work opening its own connection, which Hyperdrive pools and queues but a test run
  takes from Postgres directly: the test harness takes a refused or dropped connect again, backing
  off (`packages/db/testing/postgres-connect-retry.ts`; only the connect, so no statement runs
  twice). Source: `person.find` matched `lower(emails)` on `jsonb` (now on its text). The rest
  were the tests' own reads: flags compared with `0`/`1` (now through `flag`), `jsonb` compared
  as a string or concatenated (`toEqual`, `CAST(… AS text)`), Postgres's DDL (`text COLLATE "C"`),
  `json_each` over 200 ids (two parts of 100), SQLite's `OR REPLACE` shapes (D1 only); a payment
  meeting the expiry sweep (`order_stale`, a refusal Postgres's concurrency makes real), an earlier
  case's held email ahead on the gatekeeper (decided first), and the preview copy's fill (a schema
  copy: the build tests' timeout is 90 s). `today.get`'s count is on a handle of its own (the
  file's handle also carried the background runs of the records made before it; CI counted 32 for
  28), core's `agreement-copy` index check reads the index's definition on Postgres (the planner
  scans a table of a handful of rows), and `products.test.ts` counts each client's statements by
  the schema each unit runs in (`meterSchemas`, through a binding whose connection is the meter's:
  `useHyperdriveConnection`, tests only). Offers' code batch passes with the packs sessions'
  `c.active = TRUE`.
  **Left of step 10:** every runner file is listed; the known failures left (Courses' stats and
  Deals' stage metrics, by the week and `julianday`) wait on a pack's Postgres form of its tool SQL
  (step 7); `HostBindings.DB`'s `D1Database` half and the apps'
  `Env.DB` from `wrangler types` (the switch).
  Not this step's: the operator's readers and writers and bundling `registry.sql` and the baseline
  (step 11); the Workers' `HYPERDRIVE` binding and `COS_REGISTRY` in wrangler, the deploy engine, a
  single-client deployment on Postgres and local development (step 12).
  **The sweep for silent differences (branch `postgres-7-sweep`):** code that runs on both
  databases and answers differently with nothing thrown, searched class by class over
  `packages/*/src`, `apps/*/src`, `packs/`, `products/` and `hosts/` (tests left out).
  (1) A flag compared with `0`/`1` in code: every `=== 0/1` (1,239) narrowed to property names
  the type map makes boolean and to the aliases of boolean expressions (`EXISTS`, `IS NULL`):
  none left (`flag`, or both forms, where they are read). (2) `JSON.parse`/`String`/`typeof`
  on a `json`/`jsonb` column (237 `JSON.parse`, 37 on a JSON column's name): each one guards
  with `typeof value === "string"` or reads a `text` column or a Durable Object's SQLite; none left.
  (3) An unquoted camelCase alias: 2, both in the Courses stats tool (`AS courseId`,
  `AS lessonsDone`, read back by name: undefined on Postgres), now quoted; the tool also bound
  its course as `:course` in an object, which query.sql refuses on both databases, now `?` in an
  array. `apps/runner/test/courses.test.ts` reads the stats (a known failure on Postgres until the
  packs' query SQL has a week (`WEEK` is SQLite's `date()`/`strftime`)). (4) Key order and the
  text of `jsonb`: 59 `JSON.stringify` equalities, 4 SQL text tests; real: every comparison of
  a record's values (a document field reads back with jsonb's key order), so an unchanged
  document sent back while its state locks it was refused (`record.ts`'s locked fields, its
  default-from-setting, timeline and moved-from checks, `transitions`, stock moves, allowance,
  recurring, staffing's three, automations' `fieldChanged`, embedding, record versions'
  compare, journey settings' diff, discount terms, the approval preview's check): `sortedJson`
  (`document-field.test.ts`, failing on Postgres without it). The rest compare values built in
  code, `json` columns (kept text) or arrays. (5) Timestamps and numbers: the handle gives
  `timestamptz` as `…T….mmmZ` and `bigint`/`numeric` as numbers, and core writes
  `toISOString()`; 43 hand-built instants are parsed, never compared as text; equality of a
  stored instant with an input (`sync/ingest.ts`) has its input normalised by zod; date columns
  are not compared with instants; none left. Trigger-made instants (`now()`) carry microseconds
  that the handle cuts to milliseconds; none is compared for equality. (6) Order: NULLs sort
  first ascending on SQLite and last on Postgres: `affiliation.list` (start date, newest first),
  `task.listMine`, `device.list` and the assistant's memory now say SQLite's order (SQLite's
  default, so D1's plans are the same; `affiliation.test.ts` fails on Postgres without it); 21
  staff lists ordered by a time only now break a tie by id (time-sortable, so the order written).
  `LIKE` (37): every one is on a constant prefix or lowers both sides. (7) `CAST(… AS integer)`
  rounds on Postgres and truncates on SQLite: the 68 casts are of whole numbers, forked, or
  rounded first; `/` is integer division on both; `''` and NULL are the same on both. **Left:**
  the packs' query SQL orders by a field that can be empty in 9 places (`packs/*/dashboards.ts`,
  `ticketing`, `deals` and `jobs` tools): the packs' sessions' SQL; `lower()` folds only ASCII
  on SQLite (a name with `É` matches on Postgres only). `scripts/check-postgres-forms.mjs`
  reports three silent forms apart, packs included, never counted as left nor failing
  (`--fail`): an unquoted camelCase alias, `LIKE` without `lower(`, and `JSON.stringify`
  equality (34 to look at today, none a fault).

- **Step 11** — built — PR #841 — The operator's commands and the builder's preview copy, beside the
  D1 path and switched as step 10's host is (`COS_REGISTRY = "postgres"` with `HYPERDRIVE`; `cos`
  reaches the registry with `COS_FLEET_DATABASE_URL`). **The registry's writers** are D1's
  (`registry-writes.ts`, `registry-senders.ts`, `registry-sealing.ts`), their SQL made to read the same
  on both (`TRUE`/`FALSE`, the operator's state read as text or `jsonb`), handed the registry's schema
  by `registryAsD1` (`@composable-os/db/postgres-operator`; a batch is one transaction holding the
  registry's lock). **Create:** the operator's `migrate` makes a missing schema from the bundled
  baseline (`createClientSchema`: schema, baseline, seeds, `core_migrations` with
  `<version>_baseline.sql`, `core_meta.schema_version`, one batch), then applies the files after
  it; `cos client add` records the version the schema reports, so a client's version is the
  baseline's it was made with (1870), not `CORE_SCHEMA_VERSION`. **Pause** is the registry's status, as
  on D1. **Remove:** `erase-db` leaves the schema; the last step, `remove-client`
  (`removePostgresClient`), drops the schema and deletes the registry rows in one transaction holding
  the client's and the registry's locks. **Migrations after the baseline** (`migrateClientSchema`):
  every file the schema has not recorded in `core_migrations`, by name, never by number (a number
  block below the baseline's is still after it), all in one transaction: a failure leaves the schema
  as it was and names its file; the version is the highest number recorded. **Where they live
  (proposed, for the coordinator):** until the switch, `packages/db/postgres/migrations/NNNN_name.sql`,
  numbered from the stage's block of `docs/parallel-work.md`, none yet (the baseline is re-cut
  instead, and no Postgres fleet is live, decision 11); at the switch they become
  `packages/db/migrations/` after `NNNN_baseline.sql`. A release does not carry them yet (step 12),
  so `cos` sends none. **`cos fleet upgrade`** on Postgres refuses to start without
  `--backup-taken` (the provider's backup, no bookmark per client), migrates each client in one
  transaction, leaves a failed client as it was and paused and goes on; a later rollback of the
  Workers says to restore from the backup. **Export and import** (`@composable-os/db/postgres-transfer`,
  format `cos-pg-export/1`, the same operator actions and folder as D1's): parts of a table's rows as
  one `jsonb` array kept as text end to end (bigints past 2^53, doubles, bytes and JSON as Postgres
  wrote them), a page at a time in `ctid` order, the schema's fingerprint checked each part; the
  first part says the version, every migration recorded and the extension (`x_*`) tables'
  definitions; an import makes the schema from this code's baseline and those migrations (refused
  for another baseline or a missing file), makes the extension tables from definitions checked
  against a short grammar, drops the foreign keys and user triggers while rows go in, and its last
  part puts them back, moves the identities and checks every count in one transaction; between two
  schemas of one database or two databases alike. Not carried: the `rec_*` views and an extension
  table's checks (the reconciler's, step 7; `cos client import` skips `rebuild-views` on Postgres).
  **Bundled:** `apps/operator/src/postgres-files.ts` imports the baseline's files and
  `registry.sql` as text (wrangler's `Text` rule; 2.5 MB upload, 439 KB gzipped); a new trigger file
  must be added there; action `prepare-database` runs `prepareFleetDatabase` (for step 12's deploy).
  **The builder's preview copy** (`@composable-os/db/postgres-draft`): `copyClientSchema` reads the
  client's catalogue, then in one batch holding the client's lock (writes wait, reads do not; the
  catalogue's fingerprint checked again under it, re-read up to 3 times) builds `d_<client id>`
  (one copy per client, as today): functions, tables from the catalogue (not `LIKE`, which would tie
  a generated column to the client's function), rows by `INSERT … SELECT`, keys and checks, indexes,
  sequences at the client's values, foreign keys, views in dependency order, triggers last, and
  the copy's own query reader (step 8's `queryReaderStatements` and grants; the client's `cos_query`,
  whose path names the client's schema, is never copied); an old copy is replaced in the same batch.
  A removal and an import make or drop the client's query reader with its schema, as
  `createClientSchema` and `dropClientSchema` do. Measured on this loaded machine (load about 60): the baseline
  with 71,000 rows (148 MB with indexes), 2,990 statements: the client's lock held 3.2 s (a write
  waited 2.9 s), 15.6 s in all with the catalogue read; replacing a copy 3.4 s held, 14.5 s.
  Tests: `test-postgres/operator.test.ts`, `draft-copy.test.ts` (the measurement is skipped unless
  `measure` is set in the file). **Left:** wiring the copy into the client's environment on Postgres
  (`client-draft.ts`'s `PreviewCopy` over `copyClientSchema`/`dropDraftSchema`, `ClientPart.copy` in
  `client-environment-build.ts`, and the preview's `D1Database`-typed paths), with step 10's later
  parts; a release carrying the Postgres migrations and `cos` choosing the fleet's database from its
  state rather than `COS_FLEET_DATABASE_URL` (step 12); the `rec_*` views after an import (step 7).
  No change to `packages/core`.

- **Step 12** — built — PR #842 — The deploy engine, `cos install`, local development, the end-to-end suite
  **The engine** (`packages/release`): a deployment is on Postgres when its state has `postgres`
  (`PostgresState`: the Hyperdrive configuration's id and name, a single client's schema `host`,
  the Workers' placement), beside the D1 path until the switch. `installRelease` makes or adopts
  the Hyperdrive configuration by the deployment's database name (`provisionHyperdrive`, caching
  off, its origin set again on every run so a new password is taken up), makes no D1 database and
  binds none (`postgresBindings`: `HYPERDRIVE` on the app and runner, and on a fleet the operator's
  Worker and cos-front; `COS_DATABASE = "postgres"` and `COS_SCHEMA` for one client,
  `COS_REGISTRY = "postgres"` and no `REGISTRY` for a fleet), places those Workers in the
  database's region (Neon and RDS hosts, `placement.region`) or by its host (`placement.host`),
  uploaded whole at the switch since a version does not carry placement, and runs
  `DeploymentDatabase.prepare` (one client: `prepareDatabase`, then its schema from the release's
  baseline with `core_meta.schema_version` and `core_migrations`, one batch, as step 11's
  `createClientSchema` makes a client's, the baseline recorded as `<version>_baseline.sql`; not
  that function, whose names are `c_<client id>` and refuse `host`, a reserved id; the migrations
  after it by step 11's `migrateClientSchema`; a fleet:
  `prepareFleetDatabase` and a `deployment` schema for its state) and the migrations before the
  state and any Worker. **The connection string** is a secret input: `cos` reads
  `COS_DATABASE_URL` or asks hidden, never a flag, hands the string and its password to the
  redactor, and the engine sends its parts only to Hyperdrive, whose API never answers the
  password (a fleet's: `COS_FLEET_DATABASE_URL`, step 11's name, the one every fleet command and
  `cos client` read, kept apart from a single install's since one person may hold both; a live
  upgrade reads staging's from `COS_FLEET_STAGING_DATABASE_URL`); a password shorter than 8
  characters is refused, since the redactor ignores short values; the state, the logs and every upload hold no part of it (`describeOrigin` names the
  database and region only); `test/postgres.test.ts` holds that against the fake Cloudflare.
  The release carries `packages/db/postgres` as `postgres/<path>` (`manifest.postgres`); a
  release without it is refused on Postgres. **Upgrade and rollback without bookmarks:**
  `runUpdate` refuses on Postgres unless told the provider's backup was taken (`backupTaken`,
  `cos upgrade --backup-taken` or the question), runs every pending migration in one
  transaction (a failure leaves the schema as it was), and on a failed switch or smoke check
  redeploys the previous release's Workers and says the database keeps the update's migrations;
  `runRollback` redeploys the previous release and restores no data, and refuses after an update
  that applied migrations until told the database was restored from that backup. The deployment
  database (`@composable-os/release/postgres-database`, Node; `memoryDeployment` in tests) keeps
  a single client's state, runs and kill switch in its schema's `core_install`,
  `core_update_runs` and `core_settings`, tested on the local Postgres. **A single client's
  `DB`:** `singleClientEnv` (`@composable-os/db/client-environment`) gives the real env with `DB`
  the schema's handle through HYPERDRIVE when `COS_DATABASE` is `postgres`, failing closed
  without HYPERDRIVE or `COS_SCHEMA` or with a D1 `DB` bound. **Local development and the e2e
  set-up:** behind `COS_DEV_DATABASE=postgres` (`scripts/dev-postgres.mjs`): a schema per
  checkout built from the baseline in the shared container, and Vite's Worker configuration given
  the Hyperdrive binding (`localConnectionString`) and the vars in place of `DB`; the committed
  `wrangler.jsonc` files (and so the release manifest) are unchanged. The e2e server rebuilds a
  schema per run; CI's `e2e-postgres-shard` job runs the suite on Postgres when asked (the
  `e2e_postgres` dispatch input or the `e2e-postgres` label), `continue-on-error` until the switch.
  The CLI's commands: see PR #842. **`cos fleet upgrade` on Postgres** is step 11's `fleetUpdate`:
  after the backup is confirmed, each client paused and migrated by the operator's `migrate`
  (`migrateClientSchema`, the release's `postgres/migrations/` files, one transaction per
  client, a failed one left as it was and paused), the fleet database made ready
  (`prepareFleetDatabase`, idempotent) and the Workers uploaded once, the state written in the
  `deployment` schema; `cos client` commands find the fleet's database from its state. **The app on Postgres** (the lane `gh workflow run ci.yml -f e2e_postgres=true`): every entry of
  the app and the runner (fetch, cron, queue, workflows, Durable Objects, the OAuth provider's
  props, the draft's preview copy, `requestEnv`'s fallback) takes its env from
  `singleClientEnv` once, at the seam, so `DB` is the schema's handle everywhere and never a
  per-call fallback; the env is an extensible copy (the OAuth provider adds `OAUTH_PROVIDER`) whose
  `DB` cannot be replaced. A dev or e2e schema gets the query reader (`cos_query`, step 8) as a
  release's single-client `prepare` does, so dashboards, widgets and the assistant's SQL run there.
  The e2e specs write the run's database through `e2e/local-database.ts` (`localSql`, `seedLocal`:
  the run's schema, or local D1), and `pnpm db:seed` seeds Postgres under
  `COS_DEV_DATABASE=postgres`. Run 48185568384 (2026-12-08): shards 1 and 3 pass; shard 2 fails
  `build.spec.ts`'s "adds a new kind of record" (a test fault, fixed: a label ending in s was read
  as a plural) and "builds, publishes and goes back" (fixed: the copy's sample viewers were made twice
  by the preview's requests arriving together, the later failing on the sample's unique email; on
  Postgres the window between the read and the insert is wide enough to hit, and
  `makePreviewViewers` now returns the earlier call's viewers, held by `build-preview.test.ts`
  on both databases; it still fails now and then on its first attempt and passes on the retry, as
  run 48185568384's "No dashboard with id …" did: the go-back draft checked on a copy that did not
  yet hold what Publish had just made); shard 4 fails three phone tests from one cause (known):
  `sample.remove` erases each sample record in turn, and an erase is about 230 sequential units
  on Postgres (about 1 s locally), so removing 12 records outruns the setup wizard spec's wait and
  leaves the wizard open for `views-dashboards.spec.ts`'s calendar and Overview tests (it passed in
  the next two runs); batching the erase's reads is the fix. Run 48196057363 (2026-12-09): all four
  shards pass (74, 58, 68 and 66 tests; the go-back test flaky, passed on retry). **Left:** the app's in-app updater (`apps/app/src/server/updater.ts`,
  D1 REST) on Postgres, and the app's and runner's reads of `env.DB` outside the client
  environment (step 10); a
  single install on Postgres has no Postgres migration after the baseline until the switch.

- **Step 13** — built — PRs #860, #862, #863, #864, #865, #869, #871 — On Cloudflare: a real fleet and a real single install
  **Run on Cloudflare and Neon, 2026-12-10:**
  - **The staging check** passed every step on Postgres except 3b, which ran before Cloudflare for
    SaaS was on for the zone. Fixed on the way: a Worker's global scope no longer reads
    `HYPERDRIVE.connectionString` (#860); container applications send
    `scheduling_policy: "durable_object"` and no instance counts (#862, #865); dropping a query
    reader or the check's roles first takes the membership `WITH INHERIT` (Neon's owner role is
    NOINHERIT; #862 to #864).
  - **The single install**: v0.1.0-beta.31, the first release on Postgres, was published after its
    install test passed on a real account (its own Neon database, `CF_TEST_DATABASE_URL`, emptied
    before each run, #869). Release fixes: #866 to #868 and #870.
  - **The live fleet** is installed on Postgres at composableos.app. `fleet-operate` finds a fleet
    on Postgres by its Hyperdrive configuration and its database (#871). The first gym was added to it,
    with its own staff hostname verified through Cloudflare for SaaS: criterion 3b's own-domain
    path, on live.
  **Prepared, 2026-12-09** (nothing run on Cloudflare):
  **Prepared, 2026-12-09** (nothing run on Cloudflare):
  - **Main merged** (stage 83 steps 4 and 6, PRs #849 and #850; no conflicts), with migration
    1630 ported. Its columns and tables are in the map and the regenerated baseline:
    `core_device.showing_view` text and `core_screen_pair_lock.locked_until` timestamptz, by
    judgment. Its trigger changes are in `triggers/records.sql` (`core_device_no_update`'s screen
    clause, `core_screen_pairing_once`), with a sample test.
  - The screen code reads `showing_args` and a pack's manifest with `jsonColumn`.
    `screen.test.ts` is on `rawSql` and in the bookings area; the two-client `screens.test.ts` is
    in the app's Postgres list.
  - **The fleet's Neon connection string** (decision 8: `cos-fleet-staging`, `cos-fleet-live`,
    the secret `FLEET_DATABASE_URL` in `fleet` and `fleet-live`) goes through
    `fleet-operate.yml` to cos as `COS_FLEET_DATABASE_URL`. Staging's goes as
    `COS_FLEET_STAGING_DATABASE_URL`, for a live upgrade only, from a `fleet-live` secret the owner
    adds. Both are taken out of the script's environment before any import, masked and cut out of
    everything written; no step that installs dependencies sees them.
  - A `backup_taken` input passes `--backup-taken`.
  - cos now goes to Postgres for a fleet's client commands only when its state says so, so the
    variable never moves a fleet on D1.
  - **The runbook**: docs/deploying.md, "A fleet on Postgres: stage 67 step 13's runbook".
  - **Decision 11 amended** (the first gym straight onto the fleet on Postgres).
  - **A client's own staff hostname**: what exists and what must be added, in the section of that
    name above.
  **The staging check on Postgres, 2026-12-09** (branch `postgres-13-check`; nothing run on
  Cloudflare or Neon):
  - `scripts/fleet-staging-check.mjs` and its workflow: the fleet installed with the check's own
    database (`FLEET_DATABASE_URL` in `fleet-check`, taken out of the environment first, masked,
    given to cos alone; the jobs install with `--ignore-scripts` and empty `NODE_OPTIONS` beside
    it). Step 0 claims the database (schema `cos_staging_check`) and refuses one another run left;
    the teardown deletes the run's Hyperdrive configuration and drops the run's schemas and query
    readers, the claim last, and fails unless the database is clean. An interrupted teardown
    leaves the claim, so the next run refuses, naming it, and `mode=remove` finishes it.
  - The 0.1.1 release carries `postgres/migrations/9000_staging_check_marker.sql`. Step 5 is one
    upgrade with bravo's migration and the smoke check made to fail at once (cos's switch now takes
    `migration:<client>,smoke`), checked in the database, then a real upgrade that brings bravo
    across and `cos client resume bravo`. New step 3c: a won deal's automation at alpha, nothing
    of it at bravo. A Postgres export (`cos-pg-export/1`) is read and compared as a D1 one.
  - `prepare` wrote the throwaway product as `export const product`, which the build no longer
    imports since hosts were renamed (ADR 1002: `host`), so the check failed before step 0 on
    `main` too; it writes `host` now.
  - Checked locally: `scripts/fleet-staging-check.test.mjs` (45 pass; its real-Postgres test,
    on the local container, passes), `fleet-staging-masking.test.mjs` (the connection string's
    parts masked first), `fleet-operate.test.mjs`, cos's `test/fleet.test.ts` and its tsc, and
    `prepare` run: both releases build, only 0.1.1 carries the migration, the checkout left clean.
  - **Left for step 13**:
    - The check's database: `FLEET_DATABASE_URL` in `fleet-check` (the owner), an empty Neon
      database of its own, never staging's.
    - A left-behind client cannot be brought forward at the version already installed (an upgrade
      to it says nothing is newer): it waits for the next release, then `cos client resume`.
    - A run without a zone fails at step 6 on Postgres (alpha's schema ahead of the release).
    - Then the check run on a pushed commit, and a single install. `fleet-operate` installs only
      a release tagged on `main`, so a real fleet on Postgres through it comes after the switch.
    - A D1 staging fleet, if one exists, stands in a Postgres one's way (the same name; no
      `cos fleet uninstall`).
    - `fleet-operate`'s install plan (`recorded`) reads only D1, so it says "no fleet" for a fleet
      on Postgres.
  - **A client's own staff hostname** (branch `postgres-13-hostname`, 2026-12-09; the owner's
    decision of that day; ADR 0619 "Amended 2026-12-09", ADR 0616 "Cookies" amended): `cos client
    add --staff-hostname admin.<its domain>` (and `cos client hostname add … --surface staff|desk`)
    makes it a Cloudflare for SaaS custom hostname, unverified, printing the DNS-only CNAME and the
    `_cos-client` TXT for the client to add; `verify` routes it to cos-app (`routeToApp`), makes it
    the staff address (`promoteHostname`) and removes the `<id>-admin.<domain>` fallback; no first
    admin until then. `--desk` gives `desk.<its domain>` the same way. Refused under the fleet's
    registrable domain, bare, on another client's domain; never an allowed origin (registry and
    environment). `fleet-operate`: `staff_hostname` (client-add), `hostname_surface`
    (hostname-add). Tests: packages/create-composable-os `fleet.test.ts` (three), packages/db
    `registry-writes.test.ts` and `front.test.ts` (D1), `test-postgres/operator.test.ts` and
    `registry-readers.test.ts` (Postgres), `scripts/fleet-operate.test.mjs`. **Left:** a run on a
    real zone with the owner (the staging check's step 3b with a staff hostname that signs in).

- **Step 14** — built — PR #858 — The switch
  - **D1 gone from the code:** the D1 bindings and paths, `ClientDb`, `apps/client-db`,
    `apps/client-db-proof` and the SQLite migrations before the baseline are deleted; the baseline
    and any later migration are in `packages/db/postgres` (the release ships them there; its
    manifest's `migrations` is empty). cos runs on Postgres only (no `--postgres` for an install,
    no D1 registry, bookmark or `--import`); `pnpm run deploy` is a dry run only.
  - **Lint:** `check-postgres-forms --fail` (none left; SQLite's `julianday`, `unixepoch`,
    `randomblob`, `json_valid`, `json_group_*` added; Postgres's own `json_each` and a form a
    `// postgres-forms:` comment keeps, a Durable Object's own SQLite, are not counted) and the new
    `check-d1-names.mjs`: no file outside the docs and the records names D1, its commands, its API
    path or `sqlite_master`.
  - **Dashboards:** the Overview and the packs carry their Postgres SQL; `overview-postgres.ts` is
    deleted. The query validator's reserved names are Postgres's.
  - **CI:** every suite on Postgres, no lane continue-on-error. The install test takes a new
    secret, `CF_TEST_DATABASE_URL`, and its forced failure is a Postgres migration.
  - Every dropped test, with its reason, and the deviations are in the PR.

- **Step 15** — built — PR #861 — Docs, skills, the docs site, the site and the ADR notes: architecture,
  CONTEXT, CONTRIBUTING, README, deploying and first-deploy say Postgres through Hyperdrive; a
  dated note on 124 ADRs that name D1; the skills, the `query.sql` description, `cos` help and the
  package READMEs; roadmap row 67; the docs site regenerated; the site's developer section and
  SITE.md row 9. Left: the handle still compiles against `src/schema.ts` (SQLite's shapes), and
  nothing applies `postgres/migrations/` to a schema built from the baseline yet.
