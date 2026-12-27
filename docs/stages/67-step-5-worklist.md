# Stage 67 step 5: the work list

Core's SQL moved to Postgres is split into ten areas worked side by side. This list is what the
foundation (PR #823) found: every test file of `packages/core` run on Postgres, why each failing
one fails, the areas and the files each owns, and the type-map rows the run showed wrong. How core
runs on both databases until the switch is in
[`packages/db/postgres/README.md`](../../packages/db/postgres/README.md),
"How core reads and writes a column"; how a file joins its area's list is in
[`packages/core/test/postgres/areas/README.md`](../../packages/core/test/postgres/areas/README.md).

## The run

All 331 test files, run locally on Postgres 17 (the `cos-postgres` container) at commit cd9874b, ten
files at a time, three workers, with `COS_POSTGRES_REASONS=1` (an internal error's message carries
the database's message, the statement and three frames). The 43 files whose first error was a raw
statement's `?` were run again at d430b6b, after the handle numbered them, and show their next
cause. Re-run it: `COS_POSTGRES_FILES=all COS_POSTGRES_REASONS=1 pnpm --filter
@composable-os/core exec vitest run -c vitest.postgres.config.ts` (or a comma-separated list);
on this shared machine, ten files at a time.

- **Files:** 61 pass whole (the foundation's 5 and 56 more, now in their areas' lists), 270 fail.
- **Cases** (the first run): 4426 passed, 963 failed, 1893 did not run (a file that does not
  load, or a hook that failed before them).
- The D1 run is unchanged and stays green; CI runs both in every core shard.

## Causes

By each failing file's first error now (a file usually has more than one cause), and by every
failing case's own first error in the first run ("cases"; the raw `?` count is from before the
handle numbered them). Largest first.

| Cause | Files | Cases | What to do |
| --- | ---: | ---: | --- |
| The reconciler and the `rec_*` views (step 7) | 69 | 8 | A test that installs a pack builds the pack's tables, views and triggers in SQLite's SQL (`CREATE TRIGGER … BEGIN`, `boolean = integer` in a generated `rec_x_*` view, `strftime`). |
| D1's own bindings in the test (cost meters, a second client's D1) | 56 | 25 | The file reads `env.DB` (a `new Proxy(env.DB, …)` metering `rows_read`, or `meterRowsRead`/`meterStatements`), or builds a second client's database on a D1 binding; the Postgres run has none, so the file does not load and none of its cases run. |
| A wrong value with no database error | 30 | 135 | A read gives another value on Postgres (a flag compared to 1 in TypeScript, an order without a tie-break, a JSON value read twice, a date compared as text). |
| SQLite's functions (`json_extract`, `json_each`, `instr`, `strftime`, `typeof`, `rowid`) | 27 | 165 | Write the form both run where one exists (`->>` for `json_extract`, `coalesce` for `ifnull`, `string_agg` has none: fork); where none does (`instr`/`strpos`, `strftime`, `julianday`, `group_concat`), `dialectSql(db, { postgres, sqlite })`; `jsonRows(db, …)` for `json_each` as a row source; `jsonList` for an `IN` list. |
| Booleans written or compared as 0 and 1 | 21 | 139 | A flag column is `boolean` on Postgres: write `true`/`false` (a JavaScript boolean), compare with the bare column (`AND enabled`, `NOT trashed`), read with `flag(x)`; `max(a, b)` of two flags is `(a OR b)`. |
| JSON written or read as text | 17 | 103 | A `jsonb` column comes back parsed: read it with `jsonColumn(x)`; write `JSON.stringify(…)`; `LIKE` on a `jsonb` column needs `CAST(x AS text)`. |
| `COLLATE NOCASE` and the unique keys it made | 14 | 31 | Postgres has no NOCASE: order by `lower(x), x`, compare `lower(x) = lower(?)`; a unique NOCASE key is a unique index on `lower(x)` in the baseline, so `ON CONFLICT ("name")` must name `(lower(name))` on Postgres (`dialectSql`). |
| The catalogue (`sqlite_master`, `PRAGMA`, `core_migrations`) | 11 | 75 | Read it through `catalogue(db, kinds)` / `tableColumns(db, table)` (`@composable-os/db`); the migration runner's table is the Postgres runner's (step 10). |
| SQL that SQLite allows and Postgres does not | 8 | 48 | `SELECT DISTINCT … ORDER BY` a column not selected; an ambiguous column in `ON CONFLICT … DO UPDATE` (name it `excluded.x` or the table's); a CTE named `current` (a keyword); a string in double quotes (`"honoured"` is a name on Postgres). |
| `INSERT OR REPLACE` / `INSERT OR IGNORE` written as text | 5 | 61 | `ON CONFLICT (key) DO UPDATE SET … = excluded.…` runs on both; Kysely's `.orIgnore()` is rewritten by the overlap plugin, but a raw string is not. |
| Dates and instants | 5 | 25 | `timestamptz` and `date` columns take ISO text and return it (the handle's readers); a value with no column to infer from needs `typed(db, v, "timestamptz")`; comparisons across text and `timestamptz` need a cast; the month arithmetic on text (`substr`) is the area's to rewrite. |
| Other type mismatches | 3 | 21 | Cast where the two databases infer differently (`CAST(x AS text)`, `CAST(? AS bigint)`). |
| A test that expects SQLite's message or list | 2 | 2 | The test is the area's to change: compare the normal form (`DatabaseError.failure`, `OperationError.code`), not SQLite's text. |
| Other SQLite syntax | 1 | 14 | `INDEXED BY`, and the like: write the form both run, or drop the hint. |
| A hook failed with no message | 1 | 0 | The file failed outside its cases (a `beforeAll`); run it alone with `COS_POSTGRES_REASONS=1` to see why. |
| Raw statements with `?` placeholders | 0 | 110 | A raw statement (`CompiledQuery.raw`, an `x_*` table's insert built as text) kept SQLite's `?`. |

Each, with one worked example:

- **The reconciler and the `rec_*` views (step 7)** (69 files now). A test that installs a pack
  builds the pack's tables, views and triggers in SQLite's SQL (`CREATE TRIGGER … BEGIN`, `boolean =
  integer` in a generated `rec_x_*` view, `strftime`). Not step 5's: these files wait for step 7, or
  list their cases as known failures until it. Example: `CREATE VIEW rec_x_<pack>_post AS SELECT …
  CASE WHEN pub.version IS NOT NULL …` fails `operator does not exist: boolean = integer`
  (public-when-all, and every file installing a publishable pack).
- **D1's own bindings in the test (cost meters, a second client's D1)** (56 files now). The file
  reads `env.DB` (a `new Proxy(env.DB, …)` metering `rows_read`, or
  `meterRowsRead`/`meterStatements`), or builds a second client's database on a D1 binding; the
  Postgres run has none, so the file does not load and none of its cases run. The spec (The model,
  "`rows_read`"; Decided, "The cost tests on `rows_read` are rewritten or dropped") says: hold the
  path to a number of statements, or drop the case with the reason. Example:
  `notifications.test.ts:350` `const metered = new Proxy(env.DB, …)`: "Cannot create proxy with a
  non-object as target or handler"; `client-scope.test.ts`: `applyMigrations` on an undefined second
  database.
- **A wrong value with no database error** (30 files now). A read gives another value on Postgres (a
  flag compared to 1 in TypeScript, an order without a tie-break, a JSON value read twice, a date
  compared as text). Each needs its own look. Example: `customer-accounts.test.ts:107` expected
  'invite_only' to be 'open' (a setting read wrongly); `finance-periods.test.ts:239` expected
  '2026-04' to be '2026-03'.
- **SQLite's functions (`json_extract`, `json_each`, `instr`, `strftime`, `typeof`, `rowid`)** (27
  files now). Write the form both run where one exists (`->>` for `json_extract`, `coalesce` for
  `ifnull`, `string_agg` has none: fork); where none does (`instr`/`strpos`, `strftime`,
  `julianday`, `group_concat`), `dialectSql(db, { postgres, sqlite })`; `jsonRows(db, …)` for
  `json_each` as a row source; `jsonList` for an `IN` list. Example: `INSERT INTO core_finance_entry
  (…) SELECT json_extract(value, '$.p'), … FROM json_each(?)` (finance-close-batch); a Kysely query
  over a `json_each(…)` source reaches Postgres's own `json_each` and fails "cannot deconstruct an
  array as an object" (erase-assistant).
- **Booleans written or compared as 0 and 1** (21 files now). A flag column is `boolean` on
  Postgres: write `true`/`false` (a JavaScript boolean), compare with the bare column (`AND
  enabled`, `NOT trashed`), read with `flag(x)`; `max(a, b)` of two flags is `(a OR b)`. Example:
  `insert into core_outbound_kind (…, auto_approvable, …) select …, max(…)` fails `function
  max(boolean, boolean) does not exist`; a fixture's `INSERT INTO core_customer (…, email_verified,
  …) VALUES (?, ?, ?, 1, …)` fails `column "email_verified" is of type boolean but expression is of
  type integer`.
- **JSON written or read as text** (17 files now). A `jsonb` column comes back parsed: read it with
  `jsonColumn(x)`; write `JSON.stringify(…)`; `LIKE` on a `jsonb` column needs `CAST(x AS text)`.
  `core_settings.value` (which can hold a bare string) is read with `jsonColumnOf(db, row.value)`:
  the values codemod left every `JSON.parse(row.value)`, about 35 in 29 files across the areas
  (`orders/settings.ts`'s `load` is why every order and invoice test says "No currency is set" or
  "Set the currency first"). Example: `"[object Object]" is not valid JSON` (a `JSON.parse` left on
  a `jsonb` read: the agreement files); `Set the currency first` (`orders/settings.ts`
  `JSON.parse(row.value)` of the setting `"AUD"`, which Postgres returns as `AUD`).
- **`COLLATE NOCASE` and the unique keys it made** (14 files now). Postgres has no NOCASE: order by
  `lower(x), x`, compare `lower(x) = lower(?)`; a unique NOCASE key is a unique index on `lower(x)`
  in the baseline, so `ON CONFLICT ("name")` must name `(lower(name))` on Postgres (`dialectSql`).
  Example: `insert into core_tags (…) on conflict ("name") do nothing`: "there is no unique or
  exclusion constraint matching the ON CONFLICT specification" (7 files that tag a record, through
  `records/tags.ts`).
- **The catalogue (`sqlite_master`, `PRAGMA`, `core_migrations`)** (11 files now). Read it through
  `catalogue(db, kinds)` / `tableColumns(db, table)` (`@composable-os/db`); the migration runner's
  table is the Postgres runner's (step 10). Example: `SELECT name FROM sqlite_master`: relation
  "sqlite_master" does not exist; `SELECT name FROM pragma_table_info($1)`.
- **SQL that SQLite allows and Postgres does not** (8 files now). `SELECT DISTINCT … ORDER BY` a
  column not selected; an ambiguous column in `ON CONFLICT … DO UPDATE` (name it `excluded.x` or the
  table's); a CTE named `current` (a keyword); a string in double quotes (`"honoured"` is a name on
  Postgres). Example: `SELECT DISTINCT t.id, t.title, t.due_at FROM rec_task_link l … ORDER BY …`:
  "for SELECT DISTINCT, ORDER BY expressions must appear in select list" (ai-registry, ai-summaries,
  judge-summary).
- **`INSERT OR REPLACE` / `INSERT OR IGNORE` written as text** (5 files now). `ON CONFLICT (key) DO
  UPDATE SET … = excluded.…` runs on both; Kysely's `.orIgnore()` is rewritten by the overlap
  plugin, but a raw string is not. Example: `INSERT OR REPLACE INTO core_settings (key, value,
  updated_at) VALUES ('adjudicator…', …)`.
- **Dates and instants** (5 files now). `timestamptz` and `date` columns take ISO text and return it
  (the handle's readers); a value with no column to infer from needs `typed(db, v, "timestamptz")`;
  comparisons across text and `timestamptz` need a cast; the month arithmetic on text (`substr`) is
  the area's to rewrite. Example: `insert into core_suggested_contact (…) select …` fails `column
  "last_seen_at" is of type timestamp with time zone but expression is of type text`; finance's
  first month read from a timestamp gives `Finance counts from 2030-04`.
- **Other type mismatches** (3 files now). Cast where the two databases infer differently (`CAST(x
  AS text)`, `CAST(? AS bigint)`). Example: `SELECT … FROM core_audit WHERE … AND result LIKE $1`:
  "operator does not exist: jsonb ~~ unknown"; `+ text` in an inbox list.
- **A test that expects SQLite's message or list** (2 files now). The test is the area's to change:
  compare the normal form (`DatabaseError.failure`, `OperationError.code`), not SQLite's text.
  Example: `journey-birthday.test.ts`: expects an error matching `/CHECK/`; Postgres says `new row
  for relation "core_person" violates check constraint`.
- **Other SQLite syntax** (1 files now). `INDEXED BY`, and the like: write the form both run, or
  drop the hint. Example: `SELECT … FROM core_notifications INDEXED BY core_notifications_unread_idx
  …` (today).
- **A hook failed with no message** (1 files now). The file failed outside its cases (a
  `beforeAll`); run it alone with `COS_POSTGRES_REASONS=1` to see why. Example:
  `holds-and-relocate.test.ts`.
- **Raw statements with `?` placeholders** (0 files now). A raw statement (`CompiledQuery.raw`, an
  `x_*` table's insert built as text) kept SQLite's `?`. The handle now numbers them
  (`overlapStatement`): nothing left to do. Example: `INSERT INTO x_<pack>_pass (id, created_at, …)
  VALUES (?, ?, …)` from `operations/record.ts` stopped 37 files; `INSERT INTO core_staff_guard …
  WHERE account_id = ?` (`staffing/feed.ts`) 6.

## Areas

Ten areas, each a set of `packages/core/src` files no other area edits, with its test files.
"Forms" counts SQLite-only forms in the area's source (`json_extract`, `json_each`, `INSERT OR`,
`= 0/1`, `JSON.parse`, `sqlite_master`, `strftime`, `instr`, `NOCASE`, `CompiledQuery.raw` and the
like; a size, not a count of fixes). A test file belongs to the area of what it tests; its first
error
can be in another area's source (below, Across areas).

| Area | What | Source files | Lines | Forms | Test files | Pass now | Main causes of the rest |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| `foundation` | The harness, the shared plumbing, the proven area | 13 | 8419 | 42 | 5 | 5 | — |
| `records` | Records: people, organisations, tasks, notes, fields, views, lists, search, duplicates, trash, import and export, erase | 98 | 34524 | 326 | 48 | 9 | COLLATE NOCASE and the unique keys it made 8; SQLite's functions 7; The reconciler and the rec_* views 6; D1's own bindings in the test 5 |
| `staffing` | Staffing and time: rosters, time, leave, pay, practitioners | 35 | 18518 | 176 | 35 | 1 | The reconciler and the rec_* views 20; D1's own bindings in the test 11; SQLite's functions 2; INSERT OR REPLACE / INSERT OR IGNORE written as text 1 |
| `commerce` | Orders, stock, discounts, subscriptions, sellables | 53 | 20952 | 180 | 23 | 1 | The reconciler and the rec_* views 7; Booleans written or compared as 0 and 1 5; D1's own bindings in the test 4; A wrong value with no database error 4 |
| `finance` | Finance, invoices, quotes, accounting | 28 | 13759 | 133 | 23 | 2 | A wrong value with no database error 7; D1's own bindings in the test 3; SQL that SQLite allows and Postgres does not 3; Dates and instants 3 |
| `outside` | Customers and the outside: visibility, the customer pipeline, intake, contact, the portal | 78 | 20716 | 233 | 47 | 4 | The reconciler and the rec_* views 13; D1's own bindings in the test 9; A wrong value with no database error 7; SQLite's functions 5 |
| `bookings` | Agreements, checklists, capacity, places and bookings | 55 | 22907 | 275 | 31 | 4 | The reconciler and the rec_* views 9; JSON written or read as text 7; SQLite's functions 3; D1's own bindings in the test 3 |
| `ai` | AI, the assistant, judge and adjudicator | 74 | 21091 | 168 | 28 | 10 | SQLite's functions 3; SQL that SQLite allows and Postgres does not 3; INSERT OR REPLACE / INSERT OR IGNORE written as text 2; D1's own bindings in the test 2 |
| `messaging` | Automations, journeys, routine mail, notifications, the inbox, integrations, sync | 75 | 24385 | 199 | 23 | 5 | D1's own bindings in the test 7; Booleans written or compared as 0 and 1 4; The reconciler and the rec_* views 2; A wrong value with no database error 2 |
| `extensions` | Extensions, content, build, screens, the HTTP surface, dashboards and packs | 64 | 23082 | 211 | 38 | 11 | The reconciler and the rec_* views 9; D1's own bindings in the test 7; The catalogue 4; SQLite's functions 3 |
| `platform` | The platform: the pipeline, approvals, today, permissions, settings, setup and the rest | 28 | 10107 | 83 | 30 | 9 | D1's own bindings in the test 5; Booleans written or compared as 0 and 1 3; A wrong value with no database error 3; The reconciler and the rec_* views 2 |

What each area owns in `packages/core/src` (directories whole; the operations by file,
`src/operations/<name>.ts`):

- **`records`**: `duplicates/`, `fields/`, `people-codes/`, `records/`, `views/`; `csv.ts`,
  `diff.ts`, `filter.ts`, `list.ts`, `purge.ts`, `relative.ts`, `updates.ts`; operations `activity`,
  `affiliation`, `audit`, `code`, `count`, `duplicate`, `erase-request`, `erasure`, `export`,
  `field-options`, `file`, `import`, `import-records`, `note`, `note-kind`, `organisation`, `party`,
  `person`, `person-basics`, `person-code`, `person-link`, `person-with-record`, `record`,
  `record-import`, `record-versions`, `restricted`, `search`, `state-resolve`, `suggestions`,
  `summary`, `task`, `trash`, `update`, `view`. Also: `operations/search.ts` (`search.global`) onto
  `searchDocs` (`@composable-os/db/search`, step 6's Status), and `records/erase.ts` drops the FTS5
  `optimize`.
- **`staffing`**: `occupancy/`, `practitioners/`, `staffing/`, `time/`; `carried-clock.ts`,
  `principals.ts`; operations `carer`, `practitioner`, `staffing`, `staffing-feed`, `staffing-free`,
  `staffing-hours`, `staffing-leave`, `staffing-pay`, `staffing-screens`, `staffing-time`,
  `staffing-time-approve`.
- **`commerce`**: `discounts/`, `orders/`, `stock/`, `subscriptions/`; `currencies.ts`,
  `entitlements.ts`; operations `discount`, `order`, `plan`, `stock`, `subscription`,
  `subscription-offer`.
- **`finance`**: `accounting/`, `finance/`, `invoices/`; operations `accounting`, `finance`,
  `invoice`, `invoice-orders`, `quote`.
- **`outside`**: `contact/`, `customers/`, `intake/`, `outside/`, `visibility/`; `audiences.ts`,
  `client.ts`, `invites.ts`, `public-limits.ts`, `users.ts`; operations `access`, `access-mine`,
  `connected-app`, `contact`, `customer`, `customer-settings`, `device`, `device-session`, `intake`,
  `invite`, `me`, `me-attention`, `me-calendar-feed`, `me-phone`, `me-portal`, `my`, `my-write`,
  `outside`, `public-read`, `user`, `user-email`.
- **`bookings`**: `agreements/`, `allowance/`, `capacity/`, `checklists/`, `locations/`,
  `occupies/`, `recurring/`; `places.ts`; operations `ack`, `agreement`, `agreement-acceptance`,
  `agreement-copy`, `agreement-desk`, `agreement-record`, `agreement-retention`, `allowance`,
  `capacity`, `checklist`, `checklist-days`, `location`, `places`, `recurring`, `rooms`,
  `timed-moves`, `waitlist`.
- **`ai`**: `adjudicator/`, `ai/`, `assistant/`, `judge/`; `guesses.ts`, `models.ts`; operations
  `a2ui`, `adjudicator`, `agent`, `ai`, `ai-cache`, `assistant`, `enrichment`, `judge`, `memory`,
  `voice`. Also: `ai/hybrid.ts` (`lexical`) and `assistant/memory.ts` (`customersNamedIn`) onto
  `searchDocs`.
- **`messaging`**: `automations/`, `devices/`, `feeds/`, `inbox/`, `integrations/`, `journeys/`,
  `live/`, `notifications/`, `routine-mail/`, `sync/`; `digest.ts`; operations `automation`,
  `automation-binding`, `inbox`, `inbox-settings`, `integration`, `journey`, `notification`,
  `notification-delivery`, `routine`, `routine-mail`, `saved-reply`.
- **`extensions`**: `build/`, `content/`, `dashboards/`, `extensions/`, `http/`, `screen-versions/`;
  `pack-role-looks-after.ts`, `pack-role-mine.ts`, `pack-role-today.ts`, `pack-role-writes.ts`,
  `product.ts`; operations `build`, `build-extension`, `build-preview`, `build-usage`, `content`,
  `dashboard`, `extension`, `extension-authoring`, `extension-ui`, `media`, `media-video`, `query`,
  `screen-versions`, `screens`. Also: `operations/content.ts` (`content.search`) onto
  `searchPublishedText`.
- **`platform`**: `approvals/`, `assignment/`, `today/`; `gate.ts`, `rate-limit.ts`, `retention.ts`,
  `support.ts`; operations `approval`, `assignment`, `demo`, `policy`, `retention`, `settings`,
  `setup`, `support`, `today`.

The foundation's files, which no area edits (a change an area needs there is asked of the
coordinator, and made once): `src/pipeline.ts`, `src/errors.ts`, `src/operation.ts`,
`src/invoke.ts`, `src/index.ts`, `src/registry.ts`, `src/settings.ts`, `src/pack-roles.ts`,
`src/records/common.ts`, `src/client-scope.ts`, `src/log.ts`, `src/ids.ts`,
`src/operations/index.ts`;
`test/helpers.ts`, `test/database.ts`, `test/fixtures.ts`, `test/postgres/**` but each area's own
`areas/<area>.ts`; `vitest.postgres.config.ts`; and in `packages/db`: `src/overlap.ts`,
`src/catalogue.ts`, `src/postgres.ts`, `testing/postgres-baseline.ts`, `postgres/**` (the type map
and
the baseline: a wrong row is reported, and changed as a judgment by one session at a time).
Shared test fixtures (`test/*-fixtures.ts`, `test/*-helpers.ts`, `test/*-suite.ts`) belong to the
area named first in them: `customer-fixtures.ts`, `access-fixtures.ts` to `outside`;
`order-fixtures.ts`,
`sellable-fixtures.ts`, `payments-double.ts` to `commerce`; `payouts-double.ts` to `finance`;
`agreement-fixtures.ts` to `bookings`; `ai-helpers.ts` to `ai`; `extension-helpers.ts`,
`release-packs.ts`,
`http-helpers.ts` to `extensions`; `approval-suite.ts`, `isolation-suite.ts`,
`two-clients-turns.ts`,
`other-client.ts` to `platform`; `staffing-time-jobs-fixture.ts` to `staffing`;
`rows-read-meter.ts`,
`statement-meter.ts` to the foundation.

### Across areas

- A failure whose source is in another area is that area's: the file waits (or lists the case as
  a known failure `until: "the <area> area"`) and the owner is told. Seen in the run:
  `integrations/outbound.ts` (`messaging`: `max(boolean, boolean)` on the outbound kind) stops
  three `platform` and `ai` files; `records/tags.ts` (`records`: `ON CONFLICT ("name")`) every file
  that tags a record; `orders/settings.ts` (`commerce`: the currency setting) every `finance` file
that makes an order or invoice; `extensions/reconciler.ts` (step 7) every file that installs a pack.
  Fix these first: each unblocks files in other areas.
- An area edits only its own `areas/<area>.ts`; the index lists every area once and is the
  foundation's.

## The type map

Rows the run showed wrong, corrected as judgments in `packages/db/postgres/types.tsv` and
regenerated (`baseline.sql`, `src/schema-postgres.ts`) in commit cd9874b:

| Column | Was | Now | Why |
| --- | --- | --- | --- |
| `core_activity.external_key` | `jsonb` (comment-json) | `text` | A dedupe key (`'email:<Message-ID>'`, migration 0111); the rule read 0111's comment. Every inbox and sync insert failed "invalid input syntax for type json". |
| `core_notifications.link` | `jsonb` (comment-json) | `text` | An in-app path or URL (0131). Every notification insert failed the same way. |
| `core_routine_mail.form_link` | `jsonb` (comment-json) | `text` | The intake form's link (1010), a URL. |
| `core_checklist_run.name` | `jsonb` (comment-json) | `text` | The template's name when the run was made (0815); the JSON array the comment names is the next column, `steps`. |

**`core_task.due_at`** (`text`, a judgment: a date `YYYY-MM-DD` or an instant, which
`digest-content.ts` tells apart by length). Recommendation: **keep it `text` through the switch.**
The task tests pass on Postgres with it; both forms are ISO and sort correctly as text; a column of
two kinds cannot be `date` or `timestamptz` without losing one. Splitting it (`due_on date` and
`due_at timestamptz`) is a change to core's task model, its operations, views and the app, and
is a decision for the owner after the switch, not step 5's.

No other row was shown wrong. One related finding: `core_entitlements.value` is `jsonb` (right),
so `entitlements.test.ts`'s case for an unparseable plan row cannot be written on Postgres; the
`commerce` area changes the case (a row Postgres would refuse cannot occur there).

## For the coordinator to decide

1. **The overlap approach** (not settled by the spec): one code path for both databases, Postgres's
form wherever the two differ, SQLite's kept beside it only where no common form exists
   (`dialectSql`,
   deleted at the switch); Kysely's types stay SQLite's until every area is done, then one swap to
   `schema-postgres.ts`; three things done once in the handle instead of at every call (`jsonList`,
`.orIgnore()`, a raw statement's `?`). `packages/db/postgres/README.md`, "How core reads and writes a column".
2. **Step 7 first, or beside the areas.** 69 files fail first on a pack's install (the reconciler's
SQLite DDL and the generated `rec_x_*` views); `staffing` (20 of its 35), `outside`, `bookings` and
   `extensions` can bring few files green without it. Recommended: start step 7 now, beside the
   areas; until it lands, an area lists those cases as known failures `until: "stage 67 step 7"`.
3. **The cost tests.** 56 files do not load on Postgres because they read `env.DB` (most at module
   level, metering `rows_read`), or make a second client's D1. The spec says each is rewritten to
   a number of statements or dropped with the reason; a shared statement meter over the handle
   (both databases) belongs to the foundation, built once before the areas rewrite their own.
   Until then an area moves the meter into its `describe` and skips that `describe` on Postgres.
4. **The second client's database** (`client-scope`, `stream-creator`, `build-preview`'s copy,
   `sql-export`): a helper that gives a test a second schema, in the foundation, or with step 11
   (the builder's preview copy).
5. **CI time.** Each Postgres file builds its own schema (about 3 s) and drops it (about 1.5 s);
   all 331 files add some 25 minutes spread over the three core shards. A shard of its own for
   the Postgres run may be needed as the lists grow.
6. **Step 5's lint check** (reporting the SQLite-only forms) is not built by the foundation; it
   could reuse the forms counted here.

## Every file

The result now (the 43 files re-run after the handle numbered `?` are marked †), its cause and
its first error, by area. "Pass" files are in their area's list.

### `foundation` (5 of 5 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| activity.test.ts | pass | | |
| database-errors.test.ts | pass | | |
| integration-events.test.ts | pass | | |
| raw-sql.test.ts | pass | | |
| task.test.ts | pass | | |

### `records` (9 of 48 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| affiliation.test.ts | 1 of 7 fail | Booleans written or compared as 0 and 1 | DatabaseError: operator does not exist: boolean = integer IN SELECT id FROM core_affiliation WHERE person_id = $1 AND is_primary = 1 |
| cascades-widened.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_evpmxeaufsl1_crewshift__staffed_ins AFTER INSERT ON x_evpmxeaufsl1_crewshift BEGIN SELECT RAISE(ABORT, 'core_staff_ti… |
| count.test.ts | 1 of 4 fail | `COLLATE NOCASE` and the unique keys it made | collation "nocase" for encoding "UTF8" does not exist IN select * from "rec_person" as "rec_person" where "rec_person"."family_name" = $1 COLLATE NOCASE order by "rec_pe… |
| create-many.test.ts † | pass | | |
| document-field.test.ts | none ran | The reconciler and the `rec_*` views | function json_extract(text, unknown) does not exist IN CREATE VIEW rec_x_docmxeavwg32_plan AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.ow… |
| duplicates-normalise.test.ts | pass | | |
| duplicates-relations.test.ts | none ran | The reconciler and the `rec_*` views | function round(double precision, integer) does not exist IN CREATE VIEW rec_x_deals_deal AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.valu… |
| duplicates-rows-read.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| duplicates.test.ts | 14 of 21 fail | A wrong value with no database error | AssertionError: expected [] to have a length of 3 but got +0 |
| erase-assistant.test.ts | 3 of 7 fail | SQLite's functions | cannot deconstruct an array as an object IN insert into "core_assistant_thread_refs" ("thread_id", "ref") select $1 as "thread_id", "j"."value" as "ref" from json_each($… |
| erase-rows-read.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| erase-stores.test.ts | 8 of 11 fail | Dates and instants | function max(timestamp with time zone, timestamp with time zone) does not exist IN insert into "core_suggested_contact" ("email", "domain", "name", "message_count", "fir… |
| erase.test.ts | 6 of 6 fail | `COLLATE NOCASE` and the unique keys it made | there is no unique or exclusion constraint matching the ON CONFLICT specification IN insert into "core_tags" ("id", "name", "created_at", "created_by") values ($1, $2, $… |
| filter.test.ts | none ran | `COLLATE NOCASE` and the unique keys it made | there is no unique or exclusion constraint matching the ON CONFLICT specification IN insert into "core_tags" ("id", "name", "created_at", "created_by") values ($1, $2, $… |
| folded-address.test.ts | 3 of 3 fail | SQLite's functions | DatabaseError: function instr(text, unknown) does not exist IN select (CASE WHEN instr("e"."email", '+') > 1 AND instr("e"."email", '+') < instr("e"."email", '@') THEN s… |
| formatted-cells.test.ts | pass | | |
| formula-sql.test.ts | none ran | The reconciler and the `rec_*` views | function round(real, integer) does not exist IN CREATE VIEW rec_x_fxmxeax19k1_deal AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.budget AS … |
| import-export.test.ts | 8 of 11 fail | SQLite's functions | function json_extract(json, unknown) does not exist IN INSERT INTO core_organisation (id, name, name_key, owner_id, created_at, created_by, updated_at) SELECT json_extra… |
| merge.test.ts | 5 of 6 fail | `COLLATE NOCASE` and the unique keys it made | there is no unique or exclusion constraint matching the ON CONFLICT specification IN insert into "core_tags" ("id", "name", "created_at", "created_by") values ($1, $2, $… |
| note-kinds.test.ts † | 4 of 19 fail | SQLite's functions | DatabaseError: invalid input syntax for type json IN SELECT COUNT(*) AS n FROM core_audit WHERE instr(coalesce(input, ''), $1) > 0 OR instr(coalesce(result, ''), $1) > 0 |
| note-levels.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| number-bounds.test.ts † | pass | | |
| organisation.test.ts | 4 of 12 fail | `COLLATE NOCASE` and the unique keys it made | there is no unique or exclusion constraint matching the ON CONFLICT specification IN insert into "core_tags" ("id", "name", "created_at", "created_by") values ($1, $2, $… |
| parties.test.ts † | 3 of 7 fail | SQLite's functions | function json_each(jsonb) does not exist IN select "m"."ref", "m"."why", "m"."candidates", "o"."person_id", "o"."link_how" from "core_outside_match" as "m" inner join "c… |
| person-codes.test.ts | 21 of 24 fail | Booleans written or compared as 0 and 1 | DatabaseError: column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, created_a… |
| person-links.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeazweg1_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| person.test.ts | 3 of 23 fail | `COLLATE NOCASE` and the unique keys it made | there is no unique or exclusion constraint matching the ON CONFLICT specification IN insert into "core_tags" ("id", "name", "created_at", "created_by") values ($1, $2, $… |
| place-fields.test.ts † | pass | | |
| record-files.test.ts † | 8 of 34 fail | A wrong value with no database error | Error: expected a refusal at refusal (packages/core/test/helpers.ts:96:9) at packages/core/test/record-files.test.ts:387:14 |
| record-tabs.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_content_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug AS slug, … |
| record-views.test.ts | 8 of 8 fail | D1's own bindings in the test | TypeError: Cannot read properties of undefined (reading 'prepare') at tableCount (packages/core/test/record-views.test.ts:21:10) at packages/core/test/record-views.test.… |
| record.test.ts † | 3 of 6 fail | `COLLATE NOCASE` and the unique keys it made | function json_each(text) does not exist IN select * from "rec_x_recmxebgkly1_ticket" as "rec_x_recmxebgkly1_ticket" where EXISTS (SELECT 1 FROM rec_x_recmxebgkly1_ticket… |
| relative-week.test.ts | pass | | |
| restricted-fields.test.ts | 11 of 15 fail | The catalogue | DatabaseError: function pragma_table_info(unknown) does not exist IN SELECT name FROM pragma_table_info($1) |
| restricted-permissions.test.ts | 3 of 10 fail | SQLite's functions | DatabaseError: function json_extract(jsonb, unknown) does not exist IN SELECT id, json_extract(manifest, '$.staffing') AS staffing, json_extract(manifest, '$.grantable')… |
| rich-text.test.ts † | pass | | |
| s89-5-parties.test.ts | 15 of 15 fail | The catalogue | DatabaseError: function pragma_table_info(unknown) does not exist IN SELECT name FROM pragma_table_info('core_party') |
| sdk-core-fields.test.ts | pass | | |
| search.test.ts | none ran | D1's own bindings in the test | Cannot read properties of undefined (reading 'batch') |
| states-customer.test.ts † | 3 of 3 fail | A wrong value with no database error | AssertionError: expected { ok: false, error: { …(2) } } to match object { ok: true, …(1) } (3 matching properties omitted from actual) |
| states.test.ts † | 12 of 23 fail | A wrong value with no database error | AssertionError: expected [ { state: 'pending', …(3) } ] to deeply equal [ { state: 'pending', …(3) } ] at packages/core/test/states.test.ts:362:21 at Users/tim/orca/work… |
| text-numbers.test.ts | pass | | |
| transition-race.test.ts † | 5 of 6 fail | A wrong value with no database error | AssertionError: expected [] to have a length of 1 but got +0 |
| trash-states-and-fold.test.ts † | 1 of 7 fail | SQLite's functions | DatabaseError: function group_concat(text, unknown) does not exist IN select group_concat(id, ', ') as "ids" from "rec_x_foldmxebgvo21_thing" as "rec_x_foldmxebgvo21_thi… |
| trash.test.ts | 3 of 7 fail | `COLLATE NOCASE` and the unique keys it made | there is no unique or exclusion constraint matching the ON CONFLICT specification IN insert into "core_tags" ("id", "name", "created_at", "created_by") values ($1, $2, $… |
| update.test.ts | none ran | The catalogue | relation "core_migrations" does not exist IN SELECT name FROM core_migrations ORDER BY id |
| view-audit.test.ts | 2 of 5 fail | JSON written or read as text | "[object Object]" is not valid JSON IN |
| views.test.ts | 5 of 17 fail | JSON written or read as text | "[object Object]" is not valid JSON IN |

### `staffing` (1 of 35 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| carried-clock.test.ts | 2 of 6 fail | SQLite's functions | DatabaseError: column "rowid" does not exist IN SELECT at, origin FROM core_audit WHERE operation = 'testclock.now' AND user_id = $1 ORDER BY rowid DESC LIMIT 1 |
| practitioner-principal.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeb08l11_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| roster-approvals.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_rsapmxeb132q1_shift__staffed_ins AFTER INSERT ON x_rsapmxeb132q1_shift BEGIN SELECT RAISE(ABORT, 'core_staff_time_bac… |
| s58-3.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_stprecmxeb1cps1_duty__staffed_ins AFTER INSERT ON x_stprecmxeb1cps1_duty BEGIN SELECT RAISE(ABORT, 'core_staff_time_b… |
| s58-5.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_sumrymxeb1cv11_duty__staffed_ins AFTER INSERT ON x_sumrymxeb1cv11_duty BEGIN SELECT RAISE(ABORT, 'core_staff_time_bac… |
| s58-7-with-rostering.test.ts | 4 of 4 fail | The reconciler and the `rec_*` views | AssertionError: the test pack installs: workedOn on stages, a path: expected DatabaseError: syntax error at or near "B… { …(2) } to be undefined // Object.is equality at… |
| s58-7-without-rostering.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staff-invites.test.ts | none ran | `INSERT OR REPLACE` / `INSERT OR IGNORE` written as text | syntax error at or near "OR" IN INSERT OR IGNORE INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES ('inv… |
| staff-names.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_snmxeb21fc1_page AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.chapter AS… |
| staff-read.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_srmxeb21s02_procedure AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug … |
| staffed-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffed-margins.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "user" IN CREATE TABLE x_stmmxeb1z141_coach (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, u… |
| staffed-times-follow-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffed-times-follow.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_stfmxeb1z141_assignment__staffed_ins AFTER INSERT ON x_stfmxeb1z141_assignment BEGIN SELECT RAISE(ABORT, 'core_staff_… |
| staffed.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "user" IN CREATE TABLE x_stfmxeb1z141_coach (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, u… |
| staffing-feed-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffing-feed.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "user" IN CREATE TABLE x_stfeedmxeb23r91_coach (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT… |
| staffing-free.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffing-hours.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_sthrmxeb29rf1_shift__staffed_ins AFTER INSERT ON x_sthrmxeb29rf1_shift BEGIN SELECT RAISE(ABORT, 'core_staff_time_bac… |
| staffing-leave-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffing-leave.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "user" IN CREATE TABLE x_stlvmxeb2bzx1_coach (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, … |
| staffing-offers.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "user" IN CREATE TABLE x_stfomxeb2c1i1_coach (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, … |
| staffing-pay-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffing-pay-recorded-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffing-pay-recorded.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "user" IN CREATE TABLE x_strecmxeb29rf1_coach (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT,… |
| staffing-pay.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "user" IN CREATE TABLE x_stpaymxeb29rj1_coach (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT,… |
| staffing-time-approve-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffing-time-approve.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_stapprmxeb2jee1_duty__staffed_ins AFTER INSERT ON x_stapprmxeb2jee1_duty BEGIN SELECT RAISE(ABORT, 'core_staff_time_b… |
| staffing-time-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffing-time-jobs-rostering.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_strjobmxeb2lyo1_crew__staffed_ins AFTER INSERT ON x_strjobmxeb2lyo1_crew BEGIN SELECT RAISE(ABORT, 'core_staff_time_b… |
| staffing-time-jobs.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| staffing-time-summary.test.ts | 2 of 2 fail | SQLite's functions | function json_extract(jsonb, unknown) does not exist IN SELECT id, json_extract(manifest, '$.staffing') AS staffing, json_extract(manifest, '$.grantable') AS grantable F… |
| staffing-time.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_sttimemxeb2jef1_duty__staffed_ins AFTER INSERT ON x_sttimemxeb2jef1_duty BEGIN SELECT RAISE(ABORT, 'core_staff_time_b… |
| time-local.test.ts | pass | | |
| whole-day-windows.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_wdaymxeb3mzc2_event AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.starts_… |

### `commerce` (1 of 23 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| account-orders.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| customer-buyers.test.ts | 3 of 6 fail | A wrong value with no database error | AssertionError: paid: expected false to be true // Object.is equality at packages/core/test/customer-buyers.test.ts:50:64 |
| customer-starting-subscription.test.ts † | 11 of 16 fail | A wrong value with no database error | AssertionError: expected false to be true // Object.is equality at packages/core/test/customer-starting-subscription.test.ts:161:43 at Users/tim/orca/workspaces/composab… |
| discounts.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_dshopmxeavwhm3_session AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.pric… |
| entitlements.test.ts | 8 of 13 fail | JSON written or read as text | DatabaseError: invalid input syntax for type json IN INSERT INTO core_entitlements (key, value, updated_at) VALUES ('plan', $1, $2) |
| goods.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_gdsmxeaxcq42_variant AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.item A… |
| order-adjustments.test.ts † | 24 of 25 fail | A wrong value with no database error | ConfigError: No currency is set for orders yet, so nothing can be sold at createOrder (packages/core/src/orders/orders.ts:588:11) |
| order-other-payment.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_paidwaymxeaz6m32_event AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.star… |
| order-payments.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_shopmxeaz6ma3_event AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.places … |
| order-tax.test.ts † | 10 of 12 fail | A wrong value with no database error | ConfigError: No currency is set for orders yet, so nothing can be sold at createOrder (packages/core/src/orders/orders.ts:588:11) |
| orders.test.ts | none ran | Booleans written or compared as 0 and 1 | column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) … |
| sellable-finance.test.ts | 2 of 2 fail | The reconciler and the `rec_*` views | DatabaseError: function max(bigint, integer) does not exist IN CREATE VIEW rec_x_finmxeb1s901_event AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS n… |
| sellable.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_boxmxeb1pmh2_event AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.starts_a… |
| shipped.test.ts | pass | | |
| stock-moves.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| stock.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| subscription-access.test.ts † | 24 of 25 fail | Booleans written or compared as 0 and 1 | DatabaseError: column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, created_a… |
| subscription-changes.test.ts | none ran | SQLite's functions | syntax error at or near ")" IN INSERT INTO core_allowance (object_type, record_id, person_id, uses, per, zone, valid_from, valid_until, from_date, until_date, live, tras… |
| subscription-cooling-off.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_gymcoolmxeb2ura2_klass AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.star… |
| subscription-erase.test.ts † | 13 of 13 fail | Booleans written or compared as 0 and 1 | DatabaseError: column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, created_a… |
| subscription-offers.test.ts † | 19 of 22 fail | Booleans written or compared as 0 and 1 | DatabaseError: column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, created_a… |
| subscription-sweep-hourly.test.ts | 2 of 2 fail | D1's own bindings in the test | TypeError: Cannot read properties of undefined (reading 'prepare') at D1Connection.executeQuery (packages/db/src/dialect.ts:22:8) at node_modules/kysely/dist/query-execu… |
| subscriptions.test.ts † | 27 of 27 fail | Booleans written or compared as 0 and 1 | DatabaseError: column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, created_a… |

### `finance` (2 of 23 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| accounting-settings.test.ts † | 12 of 17 fail | A wrong value with no database error | ValidationError: Those books are not bound on that connection at requireBooks (packages/core/src/accounting/settings.ts:155:11) |
| finance-close-batch.test.ts | none ran | SQLite's functions | DatabaseError: syntax error at or near ")" IN INSERT INTO core_finance_entry (period_id, entry_key, n, kind, date, belongs_to, fingerprint) SELECT json_extract(value, '$… |
| finance-close-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| finance-day-summaries.test.ts | 13 of 14 fail | SQL that SQLite allows and Postgres does not | syntax error at or near "'honoured'" IN SELECT 'payment' AS k, p.provider \\|\\| ':' \\|\\| p.event_id AS id, p.order_id, p.amount, p.currency, p.received_at AS at, p.tax_am… |
| finance-first-month.test.ts | 2 of 3 fail | Dates and instants | ConflictError: Finance counts from 2030-04, so 2030-03 cannot be closed. |
| finance-invoices.test.ts | 7 of 7 fail | JSON written or read as text | ValidationError: Set the currency first (Settings → Orders): every quote and invoice is in it at currencyOrRefuse (packages/core/src/operations/invoice.ts:203:11) at cre… |
| finance-order.test.ts | none ran | Dates and instants | ConflictError: Finance counts from 2033-05, so 2033-04 cannot be closed. |
| finance-payouts-backlog.test.ts | 2 of 2 fail | A wrong value with no database error | AssertionError: expected 1 to be greater than 10 at packages/core/test/finance-payouts-backlog.test.ts:73:25 |
| finance-payouts-failures.test.ts | 5 of 5 fail | A wrong value with no database error | AssertionError: expected [] to deeply equal [ 'fpo_pmxeawpsk3' ] at packages/core/test/finance-payouts-failures.test.ts:100:7 |
| finance-payouts-outage.test.ts | 5 of 5 fail | A wrong value with no database error | AssertionError: expected 1 to be greater than 1 at packages/core/test/finance-payouts-outage.test.ts:84:25 |
| finance-payouts.test.ts | 12 of 12 fail | A wrong value with no database error | AssertionError: expected 'failing' to be 'ok' // Object.is equality at packages/core/test/finance-payouts.test.ts:236:22 |
| finance-periods.test.ts | 6 of 13 fail | A wrong value with no database error | AssertionError: expected '2026-04' to be '2026-03' // Object.is equality at packages/core/test/finance-periods.test.ts:239:28 |
| finance-report-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| finance-review.test.ts | 6 of 6 fail | Dates and instants | ConflictError: Finance counts from 2026-07, so 2026-03 cannot be closed. |
| finance-settings-guard.test.ts | 1 of 1 fail | SQL that SQLite allows and Postgres does not | DatabaseError: syntax error at or near "'honoured'" IN SELECT 'payment' AS k, p.provider \\|\\| ':' \\|\\| p.event_id AS id, p.order_id, p.amount, p.currency, p.received_at … |
| finance-settings-race.test.ts | 1 of 1 fail | SQL that SQLite allows and Postgres does not | DatabaseError: syntax error at or near "'honoured'" IN SELECT 'payment' AS k, p.provider \\|\\| ':' \\|\\| p.event_id AS id, p.order_id, p.amount, p.currency, p.received_at … |
| finance-through-orders.test.ts † | 1 of 1 fail | A wrong value with no database error | ConfigError: No currency is set for orders yet, so nothing can be sold at createOrder (packages/core/src/orders/orders.ts:588:11) |
| invoice-orders.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_invboxmxeaxs3r2_event AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.start… |
| invoice-statements.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| invoice-tax.test.ts | pass | | |
| invoices.test.ts † | 23 of 26 fail | JSON written or read as text | ValidationError: Set the currency first (Settings → Orders): every quote and invoice is in it at currencyOrRefuse (packages/core/src/operations/invoice.ts:203:11) at cre… |
| proposal.test.ts | pass | | |
| quotes.test.ts | 1 of 20 fail | JSON written or read as text | ValidationError: Set the currency first (Settings → Orders): every quote and invoice is in it at currencyOrRefuse (packages/core/src/operations/invoice.ts:203:11) at cre… |

### `outside` (4 of 47 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| access.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_crsmxearmq91_course AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug AS… |
| account-delete.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| audiences-isolation.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeatduk1_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| audiences.test.ts | 1 of 22 fail | `COLLATE NOCASE` and the unique keys it made | collation "nocase" for encoding "UTF8" does not exist IN select * from "rec_person" as "rec_person" order by "rec_person"."display_name" COLLATE NOCASE ASC, "rec_person"… |
| claimants.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_clmmxeauisl2_klass AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.starts_a… |
| contact-senders.test.ts | 10 of 14 fail | SQLite's functions | DatabaseError: function instr(text, unknown) does not exist IN SELECT (CASE WHEN substr("e"."email", instr("e"."email", '@') + 1) |
| contact.test.ts | 19 of 19 fail | Booleans written or compared as 0 and 1 | DatabaseError: column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, created_a… |
| customer-accounts.test.ts | 3 of 9 fail | A wrong value with no database error | AssertionError: expected 'invite_only' to be 'open' // Object.is equality at packages/core/test/customer-accounts.test.ts:107:48 |
| customer-calendar-feed.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| customer-email-change.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| customer-erase.test.ts | 17 of 19 fail | Booleans written or compared as 0 and 1 | DatabaseError: column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, status, c… |
| customer-fields.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeav1eo1_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| customer-pipeline.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeav47o1_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| customer-sdk.test.ts † | 1 of 13 fail | A wrong value with no database error | AssertionError: expected { ok: false, error: { …(2) } } to match object { ok: true, …(1) } (3 matching properties omitted from actual) |
| customer-staff.test.ts | 8 of 10 fail | Booleans written or compared as 0 and 1 | DatabaseError: column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, created_a… |
| customer-tool-fields.test.ts | 2 of 6 fail | A wrong value with no database error | Internal error at internal (packages/core/src/pipeline.ts:2334:26) at outsideError (packages/core/src/pipeline.ts:2438:10) |
| customer-via.test.ts † | 3 of 4 fail | A wrong value with no database error | AssertionError: expected undefined to deeply equal { Object (name, level, ...) } at packages/core/test/customer-via.test.ts:102:24 at Users/tim/orca/workspaces/composabl… |
| device-caller.test.ts | 1 of 12 fail | A wrong value with no database error | AssertionError: expected { actor: 'device', …(2) } to deeply equal { actor: 'device', …(2) } at packages/core/test/device-caller.test.ts:260:19 |
| form-questions.test.ts † | pass | | |
| intake-forms-pack.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_forms_form AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug AS slug, t.… |
| intake-links.test.ts | 2 of 8 fail | `INSERT OR REPLACE` / `INSERT OR IGNORE` written as text | Error: expected [Function] to throw error matching /core_intake_link_exists/ but got 'syntax error at or near "OR" IN INSER…' |
| intake.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_frmmxeaxpbu2_form AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.questions… |
| me-attention.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| me-my.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeayjvy1_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| me-portal.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| native-redirects.test.ts | pass | | |
| outside-bounds.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| outside-erase-scenarios.test.ts | 17 of 17 fail | SQLite's functions | DatabaseError: function instr(text, unknown) does not exist IN select (CASE WHEN instr("e"."email", '+') > 1 AND instr("e"."email", '+') < instr("e"."email", '@') THEN s… |
| outside-erase.test.ts | 27 of 27 fail | SQLite's functions | DatabaseError: function instr(text, unknown) does not exist IN select (CASE WHEN instr("e"."email", '+') > 1 AND instr("e"."email", '+') < instr("e"."email", '@') THEN s… |
| outside-file-bounds.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| outside-file-review.test.ts | 8 of 10 fail | SQLite's functions | function instr(text, unknown) does not exist IN select (CASE WHEN instr("e"."email", '+') > 1 AND instr("e"."email", '+') < instr("e"."email", '@') THEN substr("e"."emai… |
| outside-file.test.ts | 11 of 14 fail | SQLite's functions | function instr(text, unknown) does not exist IN select (CASE WHEN instr("e"."email", '+') > 1 AND instr("e"."email", '+') < instr("e"."email", '@') THEN substr("e"."emai… |
| outside-ingest-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| outside.test.ts | 19 of 22 fail | SQL that SQLite allows and Postgres does not | syntax error at or near "current" IN WITH current AS ( SELECT id FROM core_outside_list WHERE state = 'current' ) SELECT (SELECT count(*) FROM core_outside_person WHERE … |
| owner-client-approval.test.ts | 1 of 3 fail | A wrong value with no database error | AssertionError: expected 'failed' to be 'applied' // Object.is equality at packages/core/test/owner-client-approval.test.ts:104:33 |
| public-limits.test.ts | 6 of 22 fail | SQL that SQLite allows and Postgres does not | DatabaseError: column reference "window_start" is ambiguous IN INSERT INTO core_wrong_guess (guess_key, window_start, wrong, locked_until) VALUES ($1, $2, 1, NULL) ON CO… |
| public-scope.test.ts | pass | | |
| public-when-all.test.ts | none ran | The reconciler and the `rec_*` views | DatabaseError: operator does not exist: boolean = integer IN CREATE VIEW rec_x_allmxeb68ps2_item AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name… |
| publish-requests.test.ts † | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_askmxebgddt1_doc AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.body AS bo… |
| publishable-author.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_rvmxeb0fap2_review AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.person AS person, t.rating… |
| publishable.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_pubmxeb0idm1_doc AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.body AS bo… |
| published-text.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_helpmxeb0k2m2_page AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug AS … |
| signed-in-scope.test.ts † | 3 of 5 fail | A wrong value with no database error | AssertionError: expected [] to deeply equal [ …(2) ] at packages/core/test/signed-in-scope.test.ts:190:43 at Users/tim/orca/workspaces/composable-os/pg-step-5a/node_modu… |
| user-email.test.ts | none ran | Booleans written or compared as 0 and 1 | column "email_verified" is of type boolean but expression is of type integer IN UPDATE core_user SET email_verified = 0 WHERE id = $1 |
| user.test.ts | 4 of 6 fail | `COLLATE NOCASE` and the unique keys it made | collation "nocase" for encoding "UTF8" does not exist IN select * from "rec_user" where "rec_user"."role" = $1 order by "rec_user"."name" COLLATE NOCASE ASC, "rec_user".… |
| visibility-one-seam.test.ts | pass | | |
| visibility-staff-unchanged.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |

### `bookings` (4 of 31 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| acknowledge-notices.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_aknmxearmn2_procedure AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug … |
| acknowledgements.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_ackmxearmr8_procedure AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug … |
| agreement-acceptances.test.ts | 29 of 34 fail | JSON written or read as text | "[object Object]" is not valid JSON IN |
| agreement-copy.test.ts † | none ran | JSON written or read as text | "[object Object]" is not valid JSON IN |
| agreement-desk.test.ts | 25 of 36 fail | Other type mismatches | DatabaseError: operator does not exist: jsonb ~~ unknown IN SELECT input, result FROM core_audit WHERE operation = 'device.enrol' AND result LIKE $1 |
| agreement-due-bound.test.ts | none ran | JSON written or read as text | "[object Object]" is not valid JSON IN |
| agreement-enforcement-review.test.ts † | none ran | JSON written or read as text | "[object Object]" is not valid JSON IN |
| agreement-enforcement.test.ts † | none ran | JSON written or read as text | "[object Object]" is not valid JSON IN |
| agreement-erase.test.ts † | none ran | JSON written or read as text | "[object Object]" is not valid JSON IN |
| agreement-list-bound.test.ts | pass | | |
| agreement-signature-pad.test.ts | pass | | |
| agreements.test.ts | 26 of 31 fail | JSON written or read as text | "[object Object]" is not valid JSON IN |
| allowance.test.ts | none ran | SQLite's functions | syntax error at or near ")" IN INSERT INTO core_allowance (object_type, record_id, person_id, uses, per, zone, valid_from, valid_until, from_date, until_date, live, tras… |
| attendance-platform.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_attmxeat9du1_klass AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.starts_a… |
| bookings-platform.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_bkpmxeatzof1_klass AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.kind AS … |
| capacity-behaviour.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_capmxeau05v1_event AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.places A… |
| capacity.test.ts | pass | | |
| checklist-chunks.test.ts | pass | | |
| holds-and-relocate.test.ts † | none ran | A hook failed with no message |  |
| live.test.ts † | 1 of 9 fail | `INSERT OR REPLACE` / `INSERT OR IGNORE` written as text | DatabaseError: syntax error at or near "OR" IN INSERT OR IGNORE INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_a… |
| located.test.ts | none ran | Booleans written or compared as 0 and 1 | operator does not exist: boolean = integer IN UPDATE core_location SET timezone = $1 WHERE main = 1 |
| locations.test.ts | 13 of 15 fail | `COLLATE NOCASE` and the unique keys it made | collation "nocase" for encoding "UTF8" does not exist IN select * from "rec_location" as "rec_location" order by main desc, name COLLATE NOCASE limit $1 |
| memberships-platform.test.ts | none ran | SQLite's functions | syntax error at or near ")" IN INSERT INTO core_allowance (object_type, record_id, person_id, uses, per, zone, valid_from, valid_until, from_date, until_date, live, tras… |
| moments.test.ts † | 6 of 8 fail | SQLite's functions | DatabaseError: function strftime(unknown, text) does not exist IN select "r"."id" as "id", strftime('%Y-%m-%dT%H:%M:%fZ', "r"."starts_at") as "anchor", strftime('%Y-%m-%… |
| occupies-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| occupies.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_occmxeaz6lr1_klass__occupies_ins AFTER INSERT ON x_occmxeaz6lr1_klass BEGIN SELECT RAISE(ABORT, 'core_thing_time_unre… |
| places.test.ts | 1 of 12 fail | D1's own bindings in the test | TypeError: Cannot create proxy with a non-object as target or handler at metered (packages/core/test/places.test.ts:412:19) at counted (packages/core/test/places.test.ts… |
| recurring-interval.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| recurring.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_recmxeb0p3m1_klass AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.series A… |
| rooms-calendar.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_rmcmxeb10s01_klass__occupies_ins AFTER INSERT ON x_rmcmxeb10s01_klass BEGIN SELECT RAISE(ABORT, 'core_thing_time_unre… |
| waitlist.test.ts | none ran | The reconciler and the `rec_*` views | function max(bigint, integer) does not exist IN CREATE VIEW rec_x_wlmxeb3dhj1_klass AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.starts_at… |

### `ai` (10 of 28 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| a2ui.test.ts | pass | | |
| adjudicator-jev.test.ts | 23 of 23 fail | `INSERT OR REPLACE` / `INSERT OR IGNORE` written as text | DatabaseError: syntax error at or near "OR" IN INSERT OR REPLACE INTO core_settings (key, value, updated_at) VALUES ('adjudicator', $1, $2) |
| adjudicator-reviewers.test.ts | pass | | |
| adjudicator-rows-read.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| adjudicator.test.ts | 26 of 26 fail | `INSERT OR REPLACE` / `INSERT OR IGNORE` written as text | DatabaseError: syntax error at or near "OR" IN INSERT OR REPLACE INTO core_settings (key, value, updated_at) VALUES ('adjudicator', $1, $2) |
| ai-deepseek.test.ts | pass | | |
| ai-embeddings.test.ts | 13 of 15 fail | SQLite's functions | DatabaseError: function json_extract(json, unknown) does not exist IN SELECT e.object_type, e.record_id, e.text_hash, e.vector_id FROM core_embedding e JOIN json_each($1… |
| ai-gateway.test.ts | pass | | |
| ai-hosted.test.ts | 6 of 12 fail | JSON written or read as text | SyntaxError: "[object Object]" is not valid JSON at JSON.parse (<anonymous>) |
| ai-keys.test.ts | 7 of 9 fail | The catalogue | DatabaseError: relation "sqlite_master" does not exist IN SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND … |
| ai-registry.test.ts | 1 of 12 fail | SQL that SQLite allows and Postgres does not | for SELECT DISTINCT, ORDER BY expressions must appear in select list IN SELECT DISTINCT t.id, t.title, t.due_at FROM rec_task_link l JOIN rec_task t ON t.id = l.task_id … |
| ai-relevance.test.ts | none ran | SQLite's functions | function json_extract(json, unknown) does not exist IN SELECT e.object_type, e.record_id, e.text_hash, e.vector_id FROM core_embedding e JOIN json_each($1) j ON e.object… |
| ai-roles-assistant.test.ts | 2 of 14 fail | A wrong value with no database error | TypeError: Cannot read properties of undefined (reading 'find') at packages/core/test/ai-roles-assistant.test.ts:107:43 |
| ai-rows-read.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| ai-summaries.test.ts | 4 of 6 fail | SQL that SQLite allows and Postgres does not | for SELECT DISTINCT, ORDER BY expressions must appear in select list IN SELECT DISTINCT t.id, t.title, t.due_at FROM rec_task_link l JOIN rec_task t ON t.id = l.task_id … |
| ai-workers-deepseek.test.ts | pass | | |
| ai-workers-rest.test.ts | pass | | |
| assistant.test.ts | pass | | |
| enrichment.test.ts | pass | | |
| judge-agents-approvals.test.ts | pass | | |
| judge-calibration.test.ts | pass | | |
| judge-intent.test.ts | 3 of 18 fail | A wrong value with no database error | AssertionError: expected [ { stage: 'intent', …(5) } ] to deeply equal [] at packages/core/test/judge-intent.test.ts:249:26 |
| judge-job-change.test.ts | 16 of 17 fail | Dates and instants | function max(timestamp with time zone, timestamp with time zone) does not exist IN insert into "core_suggested_contact" ("email", "domain", "name", "message_count", "fir… |
| judge-outbound.test.ts | 19 of 20 fail | Booleans written or compared as 0 and 1 | DatabaseError: function max(boolean, boolean) does not exist IN insert into "core_outbound_kind" ("tag", "vendor", "label", "auto_approvable", "auto_approve", "first_see… |
| judge-summary.test.ts | 14 of 18 fail | SQL that SQLite allows and Postgres does not | for SELECT DISTINCT, ORDER BY expressions must appear in select list IN SELECT DISTINCT t.id, t.title, t.due_at FROM rec_task_link l JOIN rec_task t ON t.id = l.task_id … |
| judge-widget.test.ts | 16 of 17 fail | The catalogue | relation "sqlite_master" does not exist IN SELECT name FROM sqlite_master |
| judge.test.ts | 1 of 31 fail | JSON written or read as text | SyntaxError: "[object Object]" is not valid JSON at JSON.parse (<anonymous>) at packages/core/test/judge.test.ts:519:17 |
| memory.test.ts | 16 of 41 fail | SQLite's functions | syntax error at or near "MATCH" IN SELECT d.object_type, d.record_id, d.title FROM core_search JOIN core_search_docs d ON d.id = core_search.rowid WHERE core_search MATC… |

### `messaging` (5 of 23 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| archetype-mark.test.ts | pass | | |
| archetype-scheduled.test.ts | none ran | The reconciler and the `rec_*` views | syntax error at or near "BEGIN" IN CREATE TRIGGER x_schmxeatf971_place__staffed_ins AFTER INSERT ON x_schmxeatf971_place BEGIN SELECT RAISE(ABORT, 'core_staff_time_backw… |
| automation-summary.test.ts | pass | | |
| automations.test.ts | pass | | |
| daily-digest.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| digest.test.ts | pass | | |
| host-mail.test.ts | 14 of 14 fail | Booleans written or compared as 0 and 1 | DatabaseError: column "auto_approve" is of type boolean but expression is of type integer IN UPDATE core_outbound_kind SET auto_approve = 0, updated_by = NULL WHERE tag … |
| http-client.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeaxju41_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| inbox-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| inbox-saved-replies.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| inbox.test.ts | 15 of 26 fail | Other type mismatches | operator does not exist: + text IN select "c".*, "p"."display_name" as "person_name", "p"."given_name" as "person_given_name", "u"."name" as "assignee_name" from "core_c… |
| journey-birthday.test.ts | 12 of 21 fail | A test that expects SQLite's message or list | Error: 31/4: expected [Function] to throw error matching /CHECK/ but got 'new row for relation "core_person" vi…' |
| journey-signals.test.ts † | 8 of 13 fail | SQLite's functions | function json_extract(json, unknown) does not exist IN INSERT INTO core_person_signal (person_id, signal, last_at, object_type, record_id, standing, bulk) SELECT json_ex… |
| journeys.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| notification-delivery.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| notifications.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| outbound.test.ts | 7 of 7 fail | Booleans written or compared as 0 and 1 | DatabaseError: function max(boolean, boolean) does not exist IN insert into "core_outbound_kind" ("tag", "vendor", "label", "auto_approvable", "auto_approve", "first_see… |
| routine-mail-review.test.ts | none ran | Booleans written or compared as 0 and 1 | column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role, kin… |
| routine-mail-standing.test.ts | pass | | |
| routine-mail.test.ts | 6 of 12 fail | Booleans written or compared as 0 and 1 | DatabaseError: function max(boolean, boolean) does not exist IN insert into "core_outbound_kind" ("tag", "vendor", "label", "auto_approvable", "auto_approve", "first_see… |
| routine-messages.test.ts | 8 of 17 fail | A wrong value with no database error | AssertionError: expected [] to deep equally contain { …(2) } at packages/core/test/routine-messages.test.ts:173:28 |
| routines.test.ts | 7 of 18 fail | A wrong value with no database error | AssertionError: expected null to be truthy at packages/core/test/routines.test.ts:213:43 |
| sync.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |

### `extensions` (11 of 38 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| build-monthly-limit.test.ts | pass | | |
| build-preview-copy.test.ts | 5 of 7 fail | D1's own bindings in the test | Cannot read properties of undefined (reading 'prepare') IN |
| build-preview.test.ts | 1 of 2 fail | D1's own bindings in the test | TypeError: Cannot read properties of undefined (reading 'prepare') at previewViewersOf (packages/core/src/build/preview.ts:170:6) at packages/core/test/build-preview.tes… |
| build.test.ts | 10 of 14 fail | The catalogue | ValidationError: dashboard.create would not apply: Internal error: relation "sqlite_master" does not exist IN SELECT name FROM sqlite_master |
| content.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_cmsmxeaumne2_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug AS s… |
| dashboards-business-day.test.ts | 3 of 10 fail | The catalogue | relation "sqlite_master" does not exist IN SELECT name FROM sqlite_master |
| dashboards-rows-read.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| dashboards.test.ts | 29 of 35 fail | The catalogue | relation "sqlite_master" does not exist IN SELECT name FROM sqlite_master |
| deals-dashboards.test.ts | none ran | The reconciler and the `rec_*` views | function round(double precision, integer) does not exist IN CREATE VIEW rec_x_deals_deal AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.valu… |
| deals.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| extension-requires.test.ts | pass | | |
| extension-ui.test.ts † | 2 of 5 fail | `COLLATE NOCASE` and the unique keys it made | collation "nocase" for encoding "UTF8" does not exist IN select * from "rec_x_uimxebfjy11_project" as "rec_x_uimxebfjy11_project" where "rec_x_uimxebfjy11_project"."orga… |
| extension-unnamed.test.ts | pass | | |
| http-idempotency.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeaxcpy1_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| http-isolation.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeaxhx61_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| http-surface.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeaxfqf1_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| http-tokens.test.ts | none ran | Booleans written or compared as 0 and 1 | column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_customer (id, person_id, email, email_verified, status, link_state, crea… |
| leads-install.test.ts | 1 of 1 fail | The reconciler and the `rec_*` views | DatabaseError: function round(double precision, integer) does not exist IN CREATE VIEW rec_x_deals_deal AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name … |
| measures.test.ts † | 9 of 13 fail | SQLite's functions | function json_extract(json, unknown) does not exist IN INSERT INTO core_person_signal (person_id, signal, last_at, object_type, record_id, standing, bulk) SELECT json_ex… |
| media.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_medmxeayv762_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug AS s… |
| pack-role-mine.test.ts † | 8 of 15 fail | SQLite's functions | function julianday(text) does not exist IN select * from "rec_x_minemxebft6h1_job" as "rec_x_minemxebft6h1_job" where "rec_x_minemxebft6h1_job"."id" |
| pack-roles-by-key.test.ts † | pass | | |
| pack-tiers.test.ts | pass | | |
| presets.test.ts | pass | | |
| product-label.test.ts | pass | | |
| query.test.ts | none ran | D1's own bindings in the test | Cannot read properties of undefined (reading 'batch') |
| reconciler.test.ts | 11 of 15 fail | The catalogue | DatabaseError: function pragma_table_info(unknown) does not exist IN SELECT name FROM pragma_table_info($1) |
| registry-unreachable.test.ts | pass | | |
| registry.test.ts | pass | | |
| s81-6.test.ts | pass | | |
| s89-4.test.ts | none ran | The reconciler and the `rec_*` views | DatabaseError: syntax error at or near "BEGIN" IN CREATE TRIGGER x_schmxeb66mf1_place__staffed_ins AFTER INSERT ON x_schmxeb66mf1_place BEGIN SELECT RAISE(ABORT, 'core_s… |
| screen-versions.test.ts | 21 of 37 fail | SQLite's functions | operator does not exist: text = json IN select "sha256", "size" from "core_screen_blob" where sha256 |
| screens.test.ts | 1 of 22 fail | D1's own bindings in the test | TypeError: Cannot create proxy with a non-object as target or handler at packages/core/test/screens.test.ts:277:21 |
| sql-keywords.test.ts | 2 of 2 fail | A test that expects SQLite's message or list | AssertionError: expected [ Array(67) ] to deeply equal [ 'add', 'all', 'alter', 'and', …(61) ] at packages/core/test/sql-keywords.test.ts:49:28 |
| stage-host-facts.test.ts † | 5 of 14 fail | Other type mismatches | DatabaseError: operator does not exist: jsonb ~~ unknown IN SELECT count(*) AS n FROM core_pending_action WHERE input LIKE $1 |
| stage-unnamed.test.ts † | pass | | |
| stream-creator.test.ts | none ran | D1's own bindings in the test | TypeError: Cannot read properties of undefined (reading 'prepare') |
| video.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_vidmxeb3fom2_talk AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, t.slug AS s… |

### `platform` (9 of 30 pass)

| File | Result | Cause | First error |
| --- | --- | --- | --- |
| acting-user-cost.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| any-staff-tools.test.ts | pass | | |
| api-contract.test.ts | pass | | |
| approval-high-risk.test.ts | 7 of 8 fail | Booleans written or compared as 0 and 1 | DatabaseError: function max(boolean, boolean) does not exist IN insert into "core_outbound_kind" ("tag", "vendor", "label", "auto_approvable", "auto_approve", "first_see… |
| approval-names-visibility.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_shopmxeatdzk1_post AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.name AS name, t.slug AS sl… |
| approval-names.test.ts † | 6 of 6 fail | A wrong value with no database error | AssertionError: expected {} to deeply equal { …(3) } at packages/core/test/approval-names.test.ts:98:19 at Users/tim/orca/workspaces/composable-os/pg-step-5a/node_module… |
| approvals.test.ts | 14 of 30 fail | A wrong value with no database error | AssertionError: expected undefined to deeply equal { before: null, after: 'Adamxeat9tk4' } at packages/core/test/approval-suite.ts:77:60 |
| assignment.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| batch.test.ts | 3 of 10 fail | `COLLATE NOCASE` and the unique keys it made | there is no unique or exclusion constraint matching the ON CONFLICT specification IN insert into "core_tags" ("id", "name", "created_at", "created_by") values ($1, $2, $… |
| by-hand.test.ts | pass | | |
| client-scope.test.ts | none ran | D1's own bindings in the test | TypeError: Cannot read properties of undefined (reading 'prepare') |
| cross-flow.test.ts | 1 of 1 fail | SQLite's functions | function json_extract(json, unknown) does not exist IN INSERT INTO core_organisation (id, name, name_key, website, industry, description, owner_id, created_at, created_b… |
| dry-run.test.ts | 10 of 15 fail | A wrong value with no database error | AssertionError: expected [ 'failed' ] to deeply equal [ 'applied' ] at packages/core/test/dry-run.test.ts:354:49 |
| gate.test.ts | pass | | |
| grants.test.ts | pass | | |
| ids.test.ts | pass | | |
| open-operations.test.ts | pass | | |
| permission-grants.test.ts | none ran | The reconciler and the `rec_*` views | operator does not exist: boolean = integer IN CREATE VIEW rec_x_grantmxeazyoi1_doc AS SELECT t.id, t.created_at, t.updated_at, t.created_by, t.title AS title, pub.versio… |
| pipeline.test.ts | 6 of 19 fail | JSON written or read as text | SyntaxError: "[object Object]" is not valid JSON at JSON.parse (<anonymous>) at packages/core/test/pipeline.test.ts:69:17 |
| reader-approval.test.ts | 2 of 2 fail | Booleans written or compared as 0 and 1 | DatabaseError: function max(boolean, boolean) does not exist IN insert into "core_outbound_kind" ("tag", "vendor", "label", "auto_approvable", "auto_approve", "first_see… |
| redact-env-names.test.ts | pass | | |
| redact.test.ts | pass | | |
| retention.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| rows-read.test.ts | none ran | D1's own bindings in the test | Cannot create proxy with a non-object as target or handler |
| s35-6.test.ts | 14 of 14 fail | JSON written or read as text | ValidationError: Set the currency first (Settings → Orders): every quote and invoice is in it at currencyOrRefuse (packages/core/src/operations/invoice.ts:203:11) at cre… |
| setup.test.ts | 2 of 4 fail | `COLLATE NOCASE` and the unique keys it made | collation "nocase" for encoding "UTF8" does not exist IN select * from "rec_location" as "rec_location" order by main desc, name COLLATE NOCASE limit $1 |
| support.test.ts | 6 of 8 fail | Booleans written or compared as 0 and 1 | column "email_verified" is of type boolean but expression is of type integer IN INSERT INTO core_user (id, name, email, email_verified, image, role, kind, support_grant_… |
| today-items.test.ts | 7 of 8 fail | The catalogue | DatabaseError: relation "sqlite_master" does not exist IN SELECT name FROM sqlite_master |
| today-reach.test.ts | none ran | The catalogue | relation "sqlite_master" does not exist IN SELECT name FROM sqlite_master |
| today.test.ts † | 21 of 24 fail | Other SQLite syntax | syntax error at or near "BY" IN SELECT count(*) AS n FROM ( SELECT 1 FROM core_notifications INDEXED BY core_notifications_unread_idx WHERE user_id = $1 AND read_at IS N… |
