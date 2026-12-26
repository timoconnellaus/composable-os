# ADR 0014: Kysely for typed D1 access

Status: accepted, 2026-11-04 (stage 0 build).

## Context
Stage 0 needs typed access to core tables in D1 and a migration story that works with
`wrangler d1 migrations apply`, in tests, and on upgrade (ADR 0002, 0012). The candidates were
Drizzle and Kysely.

## Decision
- Use **Kysely** (`packages/db`, `createDb(d1)`) with a small in-repo D1 dialect.
- Migrations are **plain SQL files** in `packages/db/migrations`, applied by
  `wrangler d1 migrations apply` and by `applyMigrations()` (tests, upgrades), sharing the
  `core_migrations` bookkeeping table. Table types live in `packages/db/src/schema.ts` and are
  updated in the same commit as each migration.

## Why
- **SQL stays the source of truth.** Core migrations are reviewed SQL, which is also how release
  bundles will ship them. Drizzle wants its TypeScript schema to be the source and generates SQL
  from it, which is a second definition to keep in step.
- **Runtime-shaped schemas.** Extension tables (`x_*`) are declared in extension code and
  reconciled at runtime (ADR 0005), and dashboards run allowlisted SQL over `crm.*` views
  (ADR 0010). Kysely is a query builder with no static schema registry, so querying tables only
  known at runtime is ordinary use rather than a workaround.
- **Better Auth uses Kysely internally** and accepts a D1 binding directly, so identity adds no
  second ORM.
- Small: no codegen step, no CLI in the deploy path.

## Consequences
- Table interfaces are hand-maintained next to the migrations. A test checks the migrations;
  nothing yet checks the interfaces against the live schema. Add a schema-introspection test if
  drift becomes a problem.
- D1 has no interactive transactions, so the dialect rejects `db.transaction()`. Atomic writes use
  `D1Database.batch()` (as the migration runner does).

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

Kysely stays, with its own Postgres dialect over `pg` through Hyperdrive; the in-repo D1 dialect is
deleted. `createPostgresCrmDb` (`@composable-os/db/postgres`) gives the same `CrmDb`: `query`,
`batch`, `readOnly` and `size`. Interactive transactions are still refused, and an atomic write is
still one batch, now one Postgres transaction holding the client's lock. The handle's table types
are still `src/schema.ts`, in SQLite's shapes (flags read through `flag()`, JSON through
`jsonColumn()`); `src/schema-postgres.ts` holds the Postgres types, not yet swapped in. Better Auth gets its Kysely adapter over the handle's own Kysely.

## Amended 2026-12-25 (ADR 2601): one open transaction

The handle still refuses interactive transactions. The host alone may hold one open, with
`openUnit` (`@composable-os/db/open-unit`), for the operations a pack saves as one unit: it holds the
client's lock, so it is held to a number of calls and to seconds, by the host and by Postgres.

## Amended 2026-12-26: the unused Postgres types are deleted

`src/schema-postgres.ts` was never swapped in and nothing imported it, so it is deleted.
`src/schema.ts` is the one set of table types a migration updates.
