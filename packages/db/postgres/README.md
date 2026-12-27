# The Postgres baseline (stage 67 step 3)

The core schema, on Postgres, the only database since stage 67's switch (step 14, ADR 1101). It was
made from the SQLite migrations, which the switch deleted with D1: what this file says about
SQLite is the record of how each part was ported. A change now is a migration in `migrations/`
(`../README.md`).

| File | What it is | Made by |
| --- | --- | --- |
| `types.tsv` | The type map: every column of every core table, its Postgres type and the rule that placed it | The generator; `judgment` rows by a person |
| `baseline.sql` | Tables, columns, defaults, primary keys, unique constraints, checks, indexes (partial and expression ones too) and foreign keys | The generator, from the map |
| `search.sql` | Search by words: the functions that reduce text to words and build a query, and a generated `tsvector` column (`words`) with a GIN index on `core_search_docs` and `core_published_text`, in place of the two FTS5 tables and their six sync triggers | A person |
| `seeds.sql` | The rows the SQLite migrations leave in an empty database (the agreements' revision row, the document counters' series, the starter journeys, the note kinds, the default settings …), in the map's types | The generator (`seeds.ts`), from a migrated SQLite database; its decisions by a person |
| `views.sql` | The 36 views in their final form, in the map's types | A person |
| `triggers/<area>.sql` | The triggers, ported by hand, one file per area (records, audit, capacity, subscriptions, rostering, checklists, agreements, commerce, finance, content), each table's triggers together | A person, by the conventions below |
| `registry.sql` | The registry's own tables, checks and triggers, the `registry` schema of a fleet's database (stage 67 step 10), equal to `registry-migrations/` up to 1738 | A person, by the conventions below |

## Running the generator (retired at the switch)

The generator was deleted with the SQLite migrations at the switch; `baseline.sql` and `seeds.sql`
are not changed again. How it worked:

```sh
node packages/db/scripts/postgres-baseline/generate.ts          # rewrite the map, baseline and types
node packages/db/scripts/postgres-baseline/generate.ts --check  # fail if any of them is stale
```

(Node 24: it uses `node:sqlite`.) It applies every SQLite migration to an in-memory SQLite
database, reads the tables back, places a type for every column and writes the four files. Run
it after every merge of `main` into `postgres`. It fails, naming each one, on a column it cannot
place and on a check, default or index it has no rule to translate: add a `judgment` row or a
rule, never a guess. `packages/db/test-postgres/baseline.test.ts` applies the files in their
order (below) to a fresh schema in one batch and checks every column against the map;
`seeds.test.ts` checks that every table SQLite's migrations leave rows in holds the same rows; `triggers.test.ts` checks that every SQLite trigger and view at the schema version is there
by name (or is replaced, as the six search sync triggers are by `search.sql`), that every rule code is raised, and tests
every write guard and a sample of each area's rules.

## The order a schema is built in

One batch, in this order (`testing/postgres-baseline.ts`, `baselineStatements`; `baselineFrom` in `src/postgres-files.ts`):

1. `baseline.sql`: the tables, indexes and foreign keys.
2. `seeds.sql`: the seed rows, before any trigger exists, so no ported rule refuses one (some
   refuse exactly such an insert: a second `core_agreement_rev` row, a counter's series).
3. `search.sql`.
4. `views.sql`.
5. `triggers/<area>.sql`, in name order.

## A fleet: the registry and a schema per client (stage 67 step 10)

One database holds a fleet: the registry as the schema `registry` (`registry.sql`) and each
client as the schema `c_<client id>`, its hyphens as underscores (`clientSchemaName` in
`src/postgres-fleet.ts`; a name comes only from a client id `validateClientId` accepts).

- `prepareFleetDatabase(connection, registrySql)` runs before the database takes traffic:
  `prepareDatabase` (the extensions schema, the role's empty default path), then the registry's
  schema in one batch if it is not there.
- `createClientSchema(connection, client, baseline)` makes the schema, applies the baseline in the
  order above and writes `core_meta`'s `schema_version`, all in one batch holding the client's
  lock: a failure anywhere leaves no schema, and a schema that is there is refused.
  `baselineFrom(files)` (`src/postgres-files.ts`) gives the baseline from these files.
- `dropClientSchema` drops it whole. `clientDatabase` is the client's handle.
- A host reaches the fleet through one Hyperdrive binding (`hyperdriveConnection`: a pg client per
  unit, nothing held between units). With `COS_REGISTRY = "postgres"` the directory
  (`client-environment.ts`) reads the registry here and gives each client's environment its
  schema's handle as `DB`.

The registry's port keeps every SQLite trigger's name and order where it raises (the `nn`
prefix), except: one statement-level `<table>_stamp` trigger for SQLite's three row triggers a
table, and `registry_clients_90_filled`/`_90_first_served`, which write the new row's generation
and first service in a `BEFORE` trigger where SQLite's `AFTER` triggers updated the row again.
`test-postgres/registry-schema.test.ts` holds the list.

## The seed rows

`seeds.ts` copies every row a freshly migrated SQLite database holds, table by table in primary
key order, in the map's types (a flag `true`/`false`, JSON as compact `jsonb` text). It
migrates SQLite twice to find what cannot be copied:

- **A value from the clock.** An instant the migration took from `now` (later than the run's
  start) is `now()`; an instant held in JSON (`finance_installed_at`) is `now()` in the
  migrations' text form. An instant from the clock anywhere else fails the run.
- **A value that differs between the two databases** fails the run unless it has a decision in
  `DECISIONS`, with its reason. The one there: `core_settings`'s `text_number_salt`, 32 random
  hex digits per database (0911's `randomblob`), made from two `gen_random_uuid()` hashed.
- **Not seeded** (`NOT_SEEDED`): `sqlite_sequence` (an identity has its own sequence) and
  `core_meta`, whose one row is `schema_version`, which the migration runner writes after
  applying (`migrate.ts`). The Postgres runner must insert that row, not update it.
- An identity column's sequence is set past the seeded ids.

None of the rows is test or demo data: they are what every host starts with.

## How a column's type is placed

SQLite says `INTEGER` for a flag and a count and `TEXT` for a name, an instant, a date and JSON
(spec decision 9). The generator reads, strongest first:

1. **The declaration:** `INTEGER PRIMARY KEY` is a `bigint` identity, `REAL` `double precision`,
   `BLOB` `bytea`.
2. **Its checks:** `IN (0, 1)` is a `boolean`, `json_valid` `jsonb`, a `GLOB` of a date or a
   time shape `date` or `time`.
3. **The Kysely type** in `src/schema.ts`: `BoolColumn` boolean, `JsonText` jsonb,
   `Timestamp`/`DateColumn` timestamptz, `number` bigint, a union of words text.
4. **The comment** on it in the migrations (JSON, an ISO instant, `YYYY-MM-DD`, `HH:MM`).
5. **A JSON default** (`'[]'`, `'{}'`).
6. **Its name:** `…_at` and `…_since` an instant, `…_date`, `…ed_on`, `…_day` a date,
   `…_time` a time, `…_json` JSON.

The declaration, checks and Kysely type must agree, or the column is not placed. A plain
`string` in Kysely with nothing else said is text, except for a name that suggests a time or a
document (`…_until`, `…_from`, `value`, `result` …), which is not placed. A `judgment` row
overrides every rule and must give its reason.

The weakest rule is the last: a `TEXT` column whose Kysely type is a plain `string` is placed as
`text`. JSON kept in such a column without a `json_valid` check, and flags kept as `INTEGER`
without an `IN (0, 1)` check, are found only by a person or by the suite; the ones found so far
are judgments. Where a column is found to hold two kinds of value (`core_task.due_at`: a date or
an instant), it stays `text` by judgment, marked TWO KINDS, until core splits or settles it.

## How the generator translates checks, defaults and indexes

- A named check keeps its name (`CONSTRAINT core_capacity_within_places CHECK …`): the error
  normal form (`src/database-error.ts`, step 2) names a failed check by it, and core reads two.
- A check the type now holds is dropped: `x IN (0, 1)` of a boolean, `json_valid(x)`, a
  `GLOB` or `length()` of a date or time shape.
- A flag compared with `0` or `1` becomes `x` or `NOT x`; a flag's default `0`/`1`
  `false`/`true`; a JSON default `'…'::jsonb`.
- `GLOB` becomes an anchored regular expression (`~`); `LIKE` (blind to ASCII case on SQLite)
  becomes `ILIKE`; `a IS b` becomes `a IS NOT DISTINCT FROM b`; `ifnull` `coalesce`;
  `instr` `strpos`; `json_type` `jsonb_typeof`; `length()` of JSON is the length of its text.
- `COLLATE NOCASE`: Postgres has none. The column compares by bytes; a unique one gets a unique
  index on `lower(column)`, and an index column with it is indexed as `lower(column)`.
- Every `text` column is `COLLATE "C"` (compared by bytes, as SQLite does).
- Any other SQLite function in a check, default or index fails the run.

## Porting a trigger (the conventions)

Every SQLite trigger becomes a PL/pgSQL function and a trigger, both with the trigger's SQLite
name, in its area's file in `triggers/`, after a comment naming the migration that made its
final form.

- **The rule code is the whole message.** `RAISE(ABORT, 'core_x')` is
  `RAISE EXCEPTION 'core_x'` (SQLSTATE P0001, raise_exception), so the error decoder (step 2)
  reads the same code SQLite's message carried: the first word of the message is the code, the
  rest its detail. A message SQLite builds with data
  (`'core_allowance_refused ' || json_object(…)`) keeps that shape with `format()`.
- **`RAISE(IGNORE)` is `RETURN NULL`** from a `BEFORE … FOR EACH ROW` trigger: the row is not
  written and the statement goes on. A trigger that lets the row through ends `RETURN NEW` (`OLD`
  for `DELETE`). The guard tables (`core_*_guard`) store nothing: their function always ends
  `RETURN NULL`, but for `core_record_accept_guard`, which SQLite stores when the acceptance is
  there (its trigger has no `RAISE(IGNORE)`), and so does the port.
- **`SELECT CASE WHEN … THEN RAISE(…) END`** becomes `IF … ELSIF … END IF` in the same order,
  so the first matching branch raises, as SQLite's `CASE` does.
- **`WHEN` and `UPDATE OF`** are kept on the `CREATE TRIGGER`: Postgres has both, with the same
  meaning (`UPDATE OF` fires when the column is named in `SET`). Postgres refuses a subquery in
  `WHEN`: such a condition goes into the function as an `IF`, and its comment says so.
- **Order.** SQLite fires a table's triggers for one event newest first; Postgres fires them in
  name order. Where two triggers on one table and event can refuse the same write with different
  codes, the Postgres name gets a prefix that sorts them as SQLite fired them:
  `<table>_<nn>_<rest>`, `nn` counting from `10` in SQLite's firing order (the one created last
  is `10`). Where no write can meet two of them, the names stay as they are. In practice the
  prefix was given mechanically: to every trigger of a table, timing and event where two or more
  raise different codes (32 groups, 86 triggers), since proving that no write meets two was not
  sure in every case. The function keeps the SQLite name.
- **Recursion.** D1 runs with recursive triggers off (0811, 0815, 0851 say so): a trigger's own
  writes do not fire it again. Postgres always fires them. A ported trigger that writes to a
  table whose triggers could lead back to it is created with
  `WHEN (pg_trigger_depth() < 1)` when it must not run for a trigger's write at all, or checks
  `pg_trigger_depth()` in its body where only the re-entry must be skipped. Say in a comment which.
- **`changes()`** (`core_staff_guard`'s `actual`) is not a trigger matter: core's statement
  becomes a data-modifying `WITH … RETURNING` whose count the guard insert reads (step 5).
- **`INSERT OR REPLACE`** in a trigger body becomes an upsert on a named conflict target
  (`ON CONFLICT (…) DO UPDATE`); `INSERT OR IGNORE` `ON CONFLICT DO NOTHING`.
- **Values are typed.** A flag is `true`/`false` (`NEW.live`, not `NEW.live = 1`), JSON is read
  with `->`/`->>` and `jsonb_array_elements`, instants and dates are compared as their types. Use `IS NOT DISTINCT FROM` where SQLite said `IS`.
- **Names are not schema-qualified.** A function reads the tables of the unit's path (the
  client's schema), so one file serves every client's schema.
- **Writing the file:** one statement per `;` at a line's end; a function body is
  `$$ … $$`, with `$$` alone on the line that ends it (`splitPostgresStatements`,
  `testing/postgres.ts`, splits it so). The write guards and a sample of each area are tested
  (`triggers.test.ts`); every rule code is checked by name.

## Where the port behaves differently

- **JSON compares by value.** A `jsonb` column equals another with the same value, not the same
  text (SQLite compared JSON as text), and keeps neither key order nor spacing. Where the order
  is read (an extension's stored object and field definitions, `core_extension_objects` and
  `core_extension_fields`: the reconciler compares them as text and a document field's keys keep
  their order) the map says `json` by judgment, which keeps the text as written. A `json` column
  has no `=`: compare it `CAST(x AS text)`.
- **JSON in a message** is `json_build_object`'s text: the keys in SQLite's order, with spaces
  SQLite did not write (`{"object" : "class", …}`); it parses to the same value.
- **AFTER row triggers** run at the end of the statement, not after each row: a trigger that
  counts rows of its table (`core_user_first_admin`, `core_invoice_event_in_order`) sees every
  row of a many-row statement. Core writes those rows one at a time.
- **`now()`** is the transaction's start time for every statement of a batch.
- **`string_agg`** orders as its `ORDER BY` says; SQLite's `group_concat` had no order. Where the
  order matters it is given.
- **`core_outside_version`** stands the suppressions' newest `created_at` in for SQLite's
  `max(rowid)`, which Postgres has not.

## Search (step 6)

`search.sql` replaces SQLite's FTS5 tables (`core_search`, 0006; `core_published_text_fts`,
0970). Each content table gains `words`, a `tsvector` generated from the row (title or heading
weight A, body weight B) with a GIN index; Postgres keeps it in step with the row, so the six FTS5
sync triggers (`core_search_docs_ai/ad/au`, `core_published_text_ai/ad/au`) have nothing to do
and are not ported (`triggers.test.ts` lists them as REPLACED and checks the column), and no
reader joins on `rowid`. The triggers that rebuild a record's row in `core_search_docs` are
ported in `triggers/records.sql`. The statements readers run are `src/search.ts`
(`@composable-os/db/search`): `searchDocs` and `searchPublishedText`, tested in
`test-postgres/search.test.ts`.

- **A word** (`core_search_words`, on the text and on what is typed alike): decomposed (NFD),
  the combining accents U+0300–U+036F dropped, recomposed (NFC), and every run of what is not a
  letter or digit made one space; then the `simple` configuration lowers the case and does no
  stemming and has no stop words. Not the `unaccent` extension the spec names: it would need
  `CREATE EXTENSION` per database (in `prepareDatabase`), and it is not immutable, so a
  generated column could use it only through a wrapper that claims it is; `normalize` is built
  in and immutable, and removes accents as `remove_diacritics` did.
- **Letters and digits are the database's** (`[[:alnum:]]` under its default collation): its
  `LC_CTYPE` must be a UTF-8 locale (`C.UTF-8`, `en_US.UTF-8`), not `C`, under which only
  ASCII letters count. `search.test.ts` checks that Greek is found.
- **A query** (`core_search_query`): at most 8 distinct words of the text, each a prefix term
  (`'ada':*`), all required (`&`), as `ftsQuery` builds them; or any (`|`, hybrid search's
  second list); or whole words in titles only (`'ada':A`, the assistant's memory lookup,
  FTS5's `title : (…)`). The words hold only letters and digits by then, so nothing typed
  reaches `to_tsquery`'s syntax; NUL, which Postgres text cannot hold, is a space. No word: the
  query is `NULL`, which matches nothing.
- **Ranking**: `ts_rank_cd` with a body word weighed a tenth of a title word (`core_search_docs`)
  or a fifth of a heading word (`core_published_text`), as the `bm25` weights were; ties by id.

How it differs from SQLite's FTS5:

- **The same records match** for letters with Latin accents, case, emails and domains split at
  their punctuation, apostrophes, underscores, hyphens and decimal points, prefixes, and several
  words. Letters with no decomposition (`ø`, `ł`, `ß`, `æ`) stay as they are.
- **Other combining marks** (Hebrew points, the vowel signs of Indic scripts) are not letters to
  `[[:alnum:]]`, so they split a word on Postgres; core's `searchTerms` drops every mark, so a
  word in such a script may not be found.
- **Order can differ.** `ts_rank_cd` counts how close and how weighed the matches are; `bm25`
  weighed a word by how rare it is in the index and a short document over a long one. Title hits
  still come before body hits.
- **Snippets differ.** `ts_headline` reads the original text with Postgres's own parser, which
  keeps an email, a host or a URL whole and keeps accents. So a match on the first part of an
  email marks the whole address, a match on a later part (`example` in `ada@example.com`) or on
  an accented word typed without its accent (`zoe` for `Zoë`) is not marked, and the snippet
  is then the body's start with no mark (core then shows no snippet in `search.global` and the
  plain body in `content.search`, as when FTS5 marked nothing). It picks its own fragment, counts words its own way and adds no `…` where it cuts.
- **No `optimize`.** Erasing a person merged FTS5's segments so the erased words left its
  storage; on Postgres the words are in the row, gone with it (its dead tuple until vacuum).
- **A one- or two-letter prefix** scans more of the GIN index than FTS5's prefix indexes
  (`prefix = '2 3'`) did; `content.search` already ignores one-letter words.

## Query SQL (step 8)

Query SQL (a dashboard widget's, a saved query's, the assistant's) runs on Postgres through
`@composable-os/db/query-sql`: `runQuerySql(handle, sql, params, {maxRows, timeoutMs})`.

- **The validator** (`validateQuerySql`) reads the text with Postgres's own lexical rules (nested
  comments, `$n`, no dollar quotes, no `E''`/`U&''`/`B''`/`X''` strings) and allows one
  `SELECT` or `WITH … SELECT` over the client's `rec_*` views and its own CTEs, functions from an
  allow-list, casts to a list of types, and no name with a reserved prefix (`pg_`, `core_`, `x_`,
  `cos_`, `registry`, `information_schema`). SQLite's functions are refused with what to write
  instead (`strftime` → `to_char`/`date_trunc`, `date(x, '-14 days')` → `x - interval '14 days'`,
  `printf` → `format`/`lpad`, `json_extract` → `->>`, …). It is the first fence, not the
  boundary.
- **The reader.** `createClientSchema` makes one role per client schema, `cos_q_<24 hex>` (NOLOGIN,
  no inheritance), with `USAGE` on the schema and `SELECT` on its `rec_*` views only
  (`queryReaderGrants`; the reconciler of step 7 re-runs it after it remakes views), and a
  function `<schema>.cos_query(text)`, `SECURITY DEFINER`, owned by the reader, `EXECUTE` for the
  host's role only. `dropClientSchema` drops the role with the schema. The host's role needs
  `CREATEROLE`.
- **A unit.** The query runs in two read-only units of the handle (one Sync each): first Parse and
  Describe as the reader (`set_config('role', reader, true)`; nothing executes) to learn the
  columns and their types; then its level and `READ ONLY` (`set_config`), the path, then
  `SELECT … FROM <schema>.cos_query($1) AS q(c1 <type>, …)` with `statement_timeout` set
  transaction-local, and `RESET ALL`. The SQL is wrapped (`SELECT * FROM (…) AS q LIMIT n + 1`), its
  parameters inlined as literals.
- **Why it cannot escape.** Inside a `SECURITY DEFINER` function Postgres refuses `SET ROLE`,
  `set_config('role', …)` and `SET SESSION AUTHORIZATION`, so the SQL runs as the reader whatever
  it says; the reader has no privilege on another schema, the registry, a `core_*` table or the
  catalogue's protected tables; the transaction is `READ ONLY`; one statement only (the wrapper
  is a subquery). A statement timeout ends it with 57014, which the decoder reads as `timeout`.
  The function's handler releases advisory locks and `RESET ALL` ends the unit, so nothing
  stays on a pooled connection. Residual: `pg_notify` works in a read-only transaction (the
  validator refuses it), and the catalogue's names (schemas, which are client ids, tables,
  columns) are visible to the reader; their rows are not.

**Core's callers** (stage 67 step 5): `query.sql`, a dashboard widget and a Today item go
through `runReadOnlySql` (`packages/core/src/operations/query.ts`), which on Postgres runs
`runQuerySql` with the `?`/`?NNN` parameters numbered `$N`, its refusals as query.sql's own and
its timeout as `QueryTimeoutError`; a dashboard's save is checked by `checkQuerySql` (Postgres's
validator there). `schemaObjectNames` reads the catalogue; `ALL_TIME` starts in year 1. The reconciler gives the
reader its grants back after it remakes the views (`queryReaderGrantsHere`, a schema with no
reader left alone), and a test file's schema (`buildSchema`) has a reader, dropped with it.

`test-postgres/query-sql.test.ts` holds the boundary with the validator bypassed;
`query-sql-validator.test.ts` the validator; `dashboards.test.ts` the dashboards below.

### The dashboards

Every widget's named parameters become `$n` (`dashboards/params.ts` numbers `?NNN` today), and
`ALL_TIME`'s `'0000-01-01…'` is not a Postgres instant (year 0): it must become `'0001-01-01…'`
where it is compared with a `timestamptz`. Ported, and run against Postgres:

- **Core's Overview** (9 widgets): `added-over-time` and `tasks-due` rewritten
  (`packages/core/src/dashboards/overview.ts`, since the switch); the other 7 run as written. Every
  widget returns the rows SQLite gave on the same records, for anyone and one owner.
- **The packs' widgets over core's views only**: courses `revenue`, memberships `trials-ended`,
  `trials-paid`, `revenue`, `uses` run as written; courses `revenue-by-month`, memberships
  `revenue-by-month`, `cancellations-by-month`, `uses-by-week` rewritten
  in their packs at the switch (step 14); each validates and runs as the reader.

The packs over their extension views (`rec_x_*`, step 7), ported in step 7 or 9 and moved into
each pack's `dashboards.ts` at the switch (step 14):

- bookings: `by-hour` (`printf` → `lpad`/`to_char`), `misses-by-month` (`substr` of an
  instant → `to_char(x, 'YYYY-MM')`); `full` (`round` of a `double precision` with digits would
  need `::numeric`; as written it rounds to an integer and is fine); 8 others as written.
- courses: ported in step 7: `done-by-week` (`date_trunc('week', x)`),
  `quiet` (`CAST(:today AS date) - 14`, grouped by every column it reads, nulls first as SQLite
  orders them); `completed` compares to `TRUE` in the pack, which both run; 3 others as written.
- deals: ported in step 9: `win-rate`
  (`count(*) FILTER (WHERE …)`), `average-deal` (`round(CAST(… AS numeric), 2)`),
  `weighted-forecast` and `won-by-month` (`date_trunc('month', x)`, `+ interval '1 month'`),
  `stalled` (`CAST(:now AS timestamptz) - interval '14 days'`); 8 others as written.
- leads: ported in step 7: `converted-this-month` (`date_trunc('month',
  CAST(:today AS date))`), `per-week` (`date_trunc('week', x)`); 5 others as written.
- memberships: `active`, `trialing`, `paused`, `failing`, `failing-members` as written (they read
  `rec_x_memberships_*`).
- offers: all 6 as written.
- programs: `quiet-count`, `quiet` (`date(:today, '-14 days')`), `planned-done`, `sets-by-week`
  (`strftime`, `date(x, …)`); 4 others as written.
- shop: all 6 as written.
- ticketing: `by-day` (`substr` of an instant → `to_char(x, 'YYYY-MM-DD')`); 5 others as written.

## How core reads and writes a column

Kysely's table types are still SQLite's (`../src/schema.ts`), so a value goes through a helper
(`../src/postgres-forms.ts`):

- a flag is read with `flag(row.live)`, and written `true` or `false` in SQL;
- a JSON column is read with `jsonColumn(row.x)`, or `jsonColumnOf(db, row.value)` where it can hold
  a bare string (`core_settings.value`), and written with `JSON.stringify(value)`;
- a list is one parameter: `IN ${jsonList(ids)}`;
- text is matched whatever its case with `lower(x) LIKE lower(?)`: a plain `LIKE` heeds case, and
  nothing fails;
- a value whose type Postgres cannot work out is given one: `typed(db, value, "timestamptz")`, or a
  `CAST` in SQL;
- a raw statement's `?` is a parameter, so jsonb's own `?` is written `jsonb_exists(…)`, and one
  statement has `?` or `$N`, never both.

`pnpm lint` refuses the forms only SQLite has (`scripts/check-postgres-forms.mjs`; `--files` lists
them by file).

In core's tests (`packages/core/test/`):

- `meterDatabase()` counts what a call costs: `statements`, `roundTrips` (a read is one, a `batch`
  of n is n statements in one), `largestRoundTrip`, `log`, `bound` and `schemaScans` (reads of the
  catalogue; a cold call may make one). A test asserts `toBe(n)` for a fixed path,
  `toBeLessThanOrEqual(n)` for a ceiling, or the same count at two sizes of input for a path that
  must not grow with it.
- `secondDatabase(name)` is a second client's schema beside the file's own, built by `ready()`.
- `racingDatabase(db, race)` runs a write of the test's just before a call's first batch, or just
  after a read that matches, so a guard is shown to refuse a batch planned from a stale read.

How core ran on both databases until the switch is in this file's history before 2026-12-26.

## Ported, and left (schema version 1870)

| Part | At the SQLite schema | Ported | Left |
| --- | --- | --- | --- |
| Tables, columns, defaults, keys, uniques, checks, foreign keys | 286 tables, 2,882 columns | All, generated | Re-run on each merge |
| Indexes | 418 (168 partial) | All, generated | Re-run on each merge |
| Triggers | 369 on 117 tables | 363 | 0: the other 6 are replaced (search sync, below) |
| Of those, write guards (`core_*_guard_check`) | 13 | 13 | 0 |
| Of those, search sync triggers | 6 | Replaced by the generated `words` columns (`search.sql`) | 0 |
| Rule codes | 174 distinct, in 445 `RAISE(ABORT)` and 13 `RAISE(IGNORE)` | 174, held equal by `triggers.test.ts` | 0 |
| Views | 36 | 36 | 0 |
| Seed rows the migrations insert | 27 rows in 9 tables (and `core_meta`'s `schema_version`, the runner's) | All 27, generated in `seeds.sql` | 0 |
| Full-text tables | 2 (`core_search`, `core_published_text_fts`) | Both, as `tsvector` columns with GIN indexes (`search.sql`) | Core's readers (step 5) |
