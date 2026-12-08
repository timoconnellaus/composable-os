# The Postgres baseline (stage 67 step 3)

The Postgres form of the SQLite migrations in `packages/db/migrations`, built beside them until the
switch (stage 67 step 14, ADR 1101). Nothing on SQLite or D1 reads these files.

| File | What it is | Made by |
| --- | --- | --- |
| `types.tsv` | The type map: every column of every core table, its Postgres type and the rule that placed it | The generator; `judgment` rows by a person |
| `baseline.sql` | Tables, columns, defaults, primary keys, unique constraints, checks, indexes (partial and expression ones too) and foreign keys | The generator, from the map |
| `views.sql` | The 36 views in their final form, in the map's types | A person |
| `triggers/<area>.sql` | The triggers, ported by hand, one file per area (records, audit, capacity, subscriptions, rostering, checklists, agreements, commerce, finance, content), each table's triggers together | A person, by the conventions below |
| `../src/schema-postgres.ts` | The Kysely table types for Postgres, beside the SQLite ones in `schema.ts` | The generator, from the map |

## Running the generator

```sh
node packages/db/scripts/postgres-baseline/generate.ts          # rewrite the map, baseline and types
node packages/db/scripts/postgres-baseline/generate.ts --check  # fail if any of them is stale
```

(Node 24: it uses `node:sqlite`.) It applies every SQLite migration to an in-memory SQLite
database, reads the tables back, places a type for every column and writes the three files. Run
it after every merge of `main` into `postgres`. It fails, naming each one, on a column it cannot
place and on a check, default or index it has no rule to translate: add a `judgment` row or a
rule, never a guess. `packages/db/test-postgres/baseline.test.ts` applies `baseline.sql`,
`views.sql` and `triggers/` to a fresh schema in one batch and checks every column against the
map; `triggers.test.ts` checks that every SQLite trigger and view at the schema version is there
by name (or is a listed exception, with its reason), that every rule code is raised, and tests
every write guard and a sample of each area's rules.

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
  text (SQLite compared JSON as text).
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

## Ported, and left (schema version 1870)

| Part | At the SQLite schema | Ported | Left |
| --- | --- | --- | --- |
| Tables, columns, defaults, keys, uniques, checks, foreign keys | 286 tables, 2,882 columns | All, generated | Re-run on each merge |
| Indexes | 418 (168 partial) | All, generated | Re-run on each merge |
| Triggers | 369 on 117 tables | 363 | 6 search sync triggers (step 6) |
| Of those, write guards (`core_*_guard_check`) | 13 | 13 | 0 |
| Of those, search sync triggers | 6 | 0 | 6 (step 6: they go) |
| Rule codes | 174 distinct, in 445 `RAISE(ABORT)` and 13 `RAISE(IGNORE)` | 174, held equal by `triggers.test.ts` | 0 |
| Views | 36 | 36 | 0 |
| Seed rows the migrations insert (such as `core_agreement_rev`'s row 1 and `core_document_counter`'s series, which their triggers then refuse to insert) | Among 43 top-level `INSERT`s, some of which only copy rows across a table rebuild | 0 | All: the baseline is the schema; where the seeds go is not decided here |
| Full-text tables | 2 (`core_search`, `core_published_text_fts`) | 0 | 2 (step 6) |
