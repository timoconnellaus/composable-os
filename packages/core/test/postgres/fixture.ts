// THROWAWAY FIXTURE (stage 67 step 1). The few tables integration-events.test.ts needs, written by
// hand for Postgres so that one of core's test files can run on the handle before there is a
// Postgres baseline. Step 3 replaces this file with the baseline (one migration made from the
// SQLite set); delete it then. It is not a port of these tables: types follow what core writes
// today (text instants, JSON as text), not the type map step 3 reviews.
import type { CrmDb } from "@composable-os/db";
import { CompiledQuery } from "kysely";

const TABLES = [
  `CREATE TABLE core_extensions (
    id text PRIMARY KEY,
    status text NOT NULL,
    source text NOT NULL,
    manifest text NOT NULL
  )`,
  `CREATE TABLE core_user (
    id text PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL UNIQUE,
    email_verified boolean NOT NULL DEFAULT false,
    image text,
    role text NOT NULL DEFAULT 'member',
    pack_role text,
    granted_permissions text,
    created_at text NOT NULL,
    updated_at text NOT NULL
  )`,
  `CREATE TABLE core_integration_event (
    id text PRIMARY KEY,
    source text NOT NULL CHECK (source IN ('webhook', 'sync')),
    connection_id text,
    type text NOT NULL,
    external_id text,
    payload text NOT NULL,
    occurred_at text NOT NULL,
    created_at text NOT NULL,
    consumed_at text
  )`,
  `CREATE UNIQUE INDEX core_integration_event_dedupe_idx
    ON core_integration_event (source, connection_id, external_id) WHERE external_id IS NOT NULL`,
  `CREATE INDEX core_integration_event_created_idx ON core_integration_event (created_at)`,
];

export async function applyFixture(db: CrmDb): Promise<void> {
  await db.batch(TABLES.map((sql) => CompiledQuery.raw(sql)));
}
