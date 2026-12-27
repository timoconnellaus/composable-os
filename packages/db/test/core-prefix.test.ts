// Enforces the core naming convention: every table the baseline creates is `core_*`, and every
// view is `core_*` or a `rec_*` read view (ADR 0015 amendment). Read from a schema built from the
// whole Postgres baseline.

import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { CORE_TABLE_PREFIX, RECORD_VIEW_PREFIX } from "../src/index.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { env } from "../testing/env.ts";
import { testPool, uniqueSchema } from "../testing/postgres.ts";
import { baselineStatements, buildSchema, dropBuiltSchema } from "../testing/postgres-baseline.ts";

const pool = testPool(2);
const schema = uniqueSchema("prefix");
let db: CrmDb;

beforeAll(async () => {
  await buildSchema(env.HYPERDRIVE.connectionString, schema);
  db = createPostgresCrmDb({ connection: pool, schema });
}, 120_000);

afterAll(async () => {
  await dropBuiltSchema(env.HYPERDRIVE.connectionString, schema);
  await pool.end();
});

const relations = async () =>
  (
    await db.query.executeQuery<{ name: string; type: string }>(
      CompiledQuery.raw(
        "SELECT table_name AS name, table_type AS type FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name",
        [schema],
      ),
    )
  ).rows;

it("every table the baseline creates starts with core_ (views may be rec_)", async () => {
  const offenders = (await relations())
    .filter(
      (row) =>
        !row.name.startsWith(CORE_TABLE_PREFIX) &&
        !(row.type === "VIEW" && row.name.startsWith(RECORD_VIEW_PREFIX)),
    )
    .map((row) => row.name);
  expect(offenders, `core tables must be prefixed ${CORE_TABLE_PREFIX}`).toEqual([]);
});

it("the baseline never mentions extension (x_) tables", () => {
  for (const statement of baselineStatements()) {
    expect(statement).not.toMatch(/\bx_[a-z0-9_]+/i);
  }
});

it("every read view is rec_<object>, and none keeps the old prefix (stage 20)", async () => {
  const views = (await relations())
    .filter((row) => row.type === "VIEW")
    .map((row) => row.name)
    .filter((name) => !name.startsWith(CORE_TABLE_PREFIX));
  expect(views).toEqual([
    "rec_activity",
    "rec_activity_link",
    "rec_affiliation",
    // Stage 32b (migration 0533): allowances, their periods and uses.
    "rec_allowance",
    "rec_allowance_period",
    "rec_allowance_use",
    "rec_capacity",
    "rec_capacity_claim",
    // Stage 35 (migration 1030): quotes, invoices and credit notes.
    "rec_credit_note",
    // Stage 34 (migration 0953): discount uses, for reports.
    "rec_discount_use",
    "rec_invoice",
    // Stage 64 (migration 1390): the locations.
    "rec_location",
    // Stage 28 (migration 0461): the media library.
    "rec_media",
    "rec_order",
    // Stage 34 (migration 0950): money off orders, for reports.
    "rec_order_adjustment",
    "rec_order_line",
    // Stage 34 (migration 0952): payments by method, for reports.
    "rec_order_payment",
    "rec_order_refund",
    "rec_organisation",
    "rec_person",
    // Stage 168 (migration 2480): each person's home location, for reports.
    "rec_person_location",
    // Stage 170 (migration 2500): the kinds of proof a business takes.
    "rec_proof_kind",
    "rec_publish_version",
    "rec_quote",
    "rec_record_tag",
    "rec_stage_history",
    "rec_state_history",
    // Stage 37 (migration 0930): the stock ledger.
    "rec_stock_movement",
    // Stage 155 (migration 2350): credit and gift cards, for reports.
    "rec_stored_value",
    "rec_stored_value_entry",
    "rec_subscription",
    // Stage 32b (migration 0630): plan changes and pauses asked of the provider.
    "rec_subscription_change",
    "rec_task",
    "rec_task_link",
    "rec_user",
  ]);
  // Every one of them reads: a view over a dropped or renamed table would fail here.
  for (const view of views) {
    await db.query.executeQuery(CompiledQuery.raw(`SELECT * FROM "${view}" LIMIT 1`));
  }
});
