// Before each Postgres test file: a database of its own, a copy of the run's template, which holds
// the whole baseline (tables, seed rows, search, views, triggers; packages/db/postgres) built once
// for the run (ADR 1190, @composable-os/db/testing/file-database); after it, the database is
// dropped, with every schema the file made in it (`secondDatabase`). A setup file runs in the test
// file's own module graph, so it shares test/postgres/schema.ts (the schema's name and the handle)
// with the helpers the test imports.
//
// With COS_POSTGRES_KEEP_SCHEMAS=1 nothing is dropped, to look at a file's database after it.

import { env } from "@composable-os/db/testing/env";
import { dropFileDatabase, makeFileDatabase } from "@composable-os/db/testing/file-database";
import { afterAll, beforeAll } from "vitest";
import "./schema.ts";

const keep = (env as unknown as { COS_POSTGRES_KEEP_SCHEMAS?: string }).COS_POSTGRES_KEEP_SCHEMAS;

beforeAll(async () => {
  await makeFileDatabase();
});

afterAll(async () => {
  if (keep === "1") return;
  await dropFileDatabase();
});
