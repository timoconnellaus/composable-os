# @composable-os/db

The core schema of a deployment, on Postgres (stage 67, ADR 1101), and the handle every operation
uses.

- `postgres/`: the schema. One baseline (`baseline.sql` with `seeds.sql`, `search.sql`,
  `views.sql` and `triggers/<area>.sql`), a fleet's registry (`registry.sql`) and the column type
  map (`types.tsv`). Migrations after the baseline go in `postgres/migrations/NNNN_name.sql`.
  [`postgres/README.md`](postgres/README.md) says how each file was made and the conventions for
  triggers. Never touch `x_*` tables from a core migration.
- `@composable-os/db/postgres`: `createPostgresCrmDb`, the handle for one client's schema:
  `{ query: Kysely, batch(statements), readOnly(), size() }`. A unit of
  work is one transaction at `READ COMMITTED`; a batch takes the client's advisory lock first, so
  a client's writes run one at a time. A failed unit throws a `DatabaseError`
  (`@composable-os/db/errors`): the kind, the rule code a trigger raised, the table.
- `applyMigrations(db, migrations)` and `getMigrationLevel(db)` (`src/migrate.ts`): every pending
  migration in one transaction, recorded in `core_migrations`; the level is reported by
  `/api/health`.
- `@composable-os/db/postgres-fleet`: a fleet's database: the `registry` schema and a schema per
  client, `c_<client id>` (`createClientSchema`, `dropClientSchema`, `clientDatabase`), reached
  through one Hyperdrive binding (`hyperdriveConnection`).
  `@composable-os/db/registry` reads the registry and `@composable-os/db/client-environment` builds a
  client's environment from it. `@composable-os/db/registry-sealing` and `registry-writes` are the
  operator's side (ADR 0616); `@composable-os/db/postgres-operator` is what the operator's Worker runs.
- `@composable-os/db/postgres-transfer`: a schema's rows out and in (`cos client export`, moving a
  client). `@composable-os/db/postgres-draft`: the builder's preview copy, a second schema
  (`d_<client id>`, ADR 1091).
- `@composable-os/db/notices`: notices between processes, Postgres `LISTEN` and `NOTIFY` (stage 68
  step 5): `notifyStatement` for a batch (delivered when it commits), and `createNotices`, a
  process's one listening connection, opened again when it drops, each listener then told to
  catch up. A payload is a hint (an id), never the data.
- `@composable-os/db/query-sql`: query SQL (ADR 0020), run as a read-only role per schema.
- `@composable-os/db/seed` (`src/seed.ts`): deterministic demo data (default 10k records: 6k people
  with emails, phones and primary affiliations, 2k organisations with domains, 1k activities, 1k
  tasks, plus the fixed `SEED_FIXTURES` "Ada Lovelace" / "Analytical Engines").
  `pnpm db:seed` (`scripts/seed.ts`) seeds the local dev schema (`-- --people 500 …` for smaller
  sets). Inserts are `ON CONFLICT DO NOTHING`, so re-running is harmless.
- `testing/`: a test file's own database on the local Postgres, a copy of the run's template
  (ADR 1190: `postgres-template-setup.ts` builds it once, `file-database.ts` copies and drops it;
  `postgres-suite.ts`, `postgres-database.ts`), the two-client suites' deployment
  (`two-clients.ts`), the statement meter (`database-meter.ts`) and a test file's environment
  (`env.ts`, the Node suites' `env` in place of `cloudflare:test`'s; a Workers suite is given the
  pool's own in its place, `packages/config/workers-test-env.ts`, stage 68 step 2).

The handle's Kysely table types are still `src/schema.ts`, in SQLite's shapes (a flag is read
with `flag()`, JSON with `jsonColumn()`, from `src/postgres-forms.ts`); `src/schema-postgres.ts`
holds the Postgres types, not yet swapped in. `CORE_SCHEMA_VERSION` is the baseline's
version or the highest migration after it, generated from the files by
`scripts/schema-version.mjs` into the gitignored `src/generated/` (on install and before this
package's typecheck, test and build), so nobody edits it.

To add a migration: create `postgres/migrations/NNNN_name.sql` (numbered above the baseline's
version; parallel stages take ranges, so numbers may skip), update `src/schema.ts`, `src/schema-postgres.ts`
and `postgres/types.tsv`, and keep rule codes as the triggers raise them. Never edit `baseline.sql`.
Change the person, organisation, activity and task read views through their `core_base_*` views,
never the `rec_*` views themselves (the schema reconciler owns those).
