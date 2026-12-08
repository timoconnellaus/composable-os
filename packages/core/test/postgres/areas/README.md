# Core's test files on Postgres, by area

Stage 67 step 5 moves core's SQL to Postgres in ten areas worked side by side
([`docs/stages/67-step-5-worklist.md`](../../../../../docs/stages/67-step-5-worklist.md) names each
area's source, its failing files and why each fails). Core's suite runs twice: on D1 as always
(`vitest.config.ts`), and on Postgres (`vitest.postgres.config.ts`) for the files these lists name.
Both run in every core shard in CI; a file listed here must pass on both.

## The files

- `area.ts`: the shape of a list (`PostgresArea`: `files`, `knownFailures`).
- `<area>.ts`: one area's list. **Only that area's session edits it**, so sessions never touch the
  same file.
- `index.ts`: every area once; the foundation's (a new area is added there, once).
- `foundation.ts`: the harness's own files and the area that proved the approach.

## Bringing a file in

1. Run it on Postgres, alone or with a few others (this machine is shared; CI is the judge):
   `COS_POSTGRES_FILES=test/x.test.ts COS_POSTGRES_REASONS=1 pnpm --filter @composable-os/core exec
   vitest run -c vitest.postgres.config.ts`. `COS_POSTGRES_REASONS=1` puts the database's message,
   the failed statement and three frames into an internal error's message (it changes messages a
   test may compare, so it is never on in CI). `COS_POSTGRES_FILES=all` runs every file.
2. Fix the source in your area the way `packages/db/postgres/README.md` ("Core during the
   overlap") says: one code path, Postgres's form where the two differ, `dialectSql` only where no
   common form exists. Run the file on D1 too (`pnpm --filter @composable-os/core exec vitest run
   test/x.test.ts`).
3. Add the file to your area's `files`, sorted. A case that cannot pass in step 5 (it waits on
   step 7's reconciler, step 8's query SQL, another area's source) goes in `knownFailures` under
   the file, by its exact `it("…")` name, with `until` saying what makes it pass and a comment
   saying why it fails:

   ```ts
   knownFailures: {
     // Installs a pack: the reconciler's SQLite DDL.
     "test/x.test.ts": [{ name: "installs and lists", until: "stage 67 step 7" }],
   },
   ```

   A known failure is run and may fail. One that passes is not an error (another area's merge may
   have fixed it): the run prints "STALE KNOWN FAILURE: <name>", and its area takes it off.
4. A file that does not load because it reads `env.DB` (a cost meter, a second client's D1) moves
   to `meterDatabase()` and `secondDatabase(name)` from `./database.ts`
   ([`packages/db/postgres/README.md`](../../../../db/postgres/README.md), "Core during the
   overlap", shows the conversion). `node scripts/check-postgres-forms.mjs --files` lists the
   SQLite-only forms left in your area's source.
5. The work list is not edited for progress (every area would edit it): an area's list is its
   progress.

The config refuses a file listed in two areas and a known failure whose name is not in its file.
