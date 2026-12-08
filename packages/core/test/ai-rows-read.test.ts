// Rows read by the stage 7a AI paths on a seeded database (cost audit U9, ADR 0153-0155): reading
// a summary, hybrid search, similar records, timeline one-liners and an embedding drain round walk
// indexes and primary keys, never whole tables. Writes add one queue statement, not a scan.
import { seedDatabase } from "@composable-os/db/seed";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  drainAllEmbeddings,
  drainEmbeddingQueue,
  type InvocationContext,
  invokeByName,
  memoryVectorStore,
} from "../src/index.ts";
import { testRunner } from "./ai-helpers.ts";
import { meterDatabase, type RawStatement, rawSql } from "./database.ts";
import { createUser } from "./helpers.ts";

const PEOPLE = 3000;
/** Statements each path runs (measured), held on both databases. */
const S = {
  summaryPerson: 12,
  summaryOrg: 8,
  lines: 23,
  hybrid: 6,
  similar: 5,
  write: 18,
  drain: 5,
};
const meter = meterDatabase();
const db = meter.db;
const { models } = testRunner();
const vectors = memoryVectorStore();

let member: ActingUser;
let personId: string;
let orgId: string;
let activityIds: string[];

function ctx(): InvocationContext {
  return { actor: "human", user: member, origin: { surface: "ui" }, db, models, vectors };
}

/**
 * The statements a call runs itself, held to `statements`; on D1, until the switch, its rows read
 * held to `rows` too. A cold call may read the catalogue once (the schema cache).
 */
async function measure(
  name: string,
  input: unknown,
  budget: { statements: number; rows: number },
): Promise<void> {
  meter.reset();
  await invokeByName(name, input, ctx());
  expect(meter.schemaScans, name).toBeLessThanOrEqual(1);
  expect(meter.statements, name).toBeLessThanOrEqual(budget.statements);
  if (meter.rowsRead !== null) expect(meter.rowsRead, name).toBeLessThan(budget.rows);
}

/** seedDatabase's D1 surface over the run's database (D1 or the file's Postgres schema). */
const seedTarget = {
  prepare: (sql: string) => rawSql.statement(sql),
  batch: (statements: unknown[]) => rawSql.batch(statements as RawStatement[]),
};

beforeAll(async () => {
  member = await createUser("member");
  await seedDatabase(seedTarget, {
    people: PEOPLE,
    organisations: 600,
    activities: 600,
    tasks: 400,
    dialect: meter.dialect === "postgres" ? "postgres" : "sqlite",
  });
  const person = await rawSql.first<{ id: string }>(
    "SELECT id FROM core_person WHERE deleted_at IS NULL LIMIT 1",
  );
  const org = await rawSql.first<{ id: string }>(
    "SELECT id FROM core_organisation WHERE deleted_at IS NULL LIMIT 1",
  );
  personId = person?.id as string;
  orgId = org?.id as string;
  activityIds = (await rawSql.all<{ id: string }>("SELECT id FROM core_activity LIMIT 20")).map(
    (r) => r.id,
  );
  // Embed the organisations so similar-records has vectors (seeded rows bypass the pipeline).
  await rawSql.run(
    "INSERT INTO core_embedding_queue (object_type, record_id, queued_at) SELECT 'organisation', id, '2030-01-01' FROM core_organisation",
  );
  await drainAllEmbeddings({ db, models, vectors }, 10);
}, 180_000);

describe("rows read on the AI paths", () => {
  it("summary.get reads the record, its links and the cache row by key", async () => {
    // About 20 rows of its own; the cold call's one scan of sqlite_master is counted apart.
    await measure(
      "summary.get",
      { subject: { kind: "record", object: "person", id: personId } },
      { statements: S.summaryPerson, rows: 60 },
    );
    await measure(
      "summary.get",
      { subject: { kind: "record", object: "organisation", id: orgId } },
      { statements: S.summaryOrg, rows: 1_500 },
    );
  });

  it("timeline one-liners read their activities by key", async () => {
    await measure(
      "summary.activityLines",
      { ids: activityIds },
      { statements: S.lines, rows: 200 },
    );
  });

  it("hybrid search costs about what full-text search does", async () => {
    await measure(
      "search.hybrid",
      { query: "acme renewal" },
      { statements: S.hybrid, rows: 3_000 },
    );
  });

  it("similar records reads the embedding row and hydrates hits by key", async () => {
    await measure(
      "record.similar",
      { object: "organisation", id: orgId },
      { statements: S.similar, rows: 200 },
    );
  });

  it("a write adds one queue row, and a drain round reads its batch by key", async () => {
    await measure(
      "person.update",
      { id: personId, location: "Lisbon" },
      { statements: S.write, rows: 400 },
    );
    meter.reset();
    const out = await drainEmbeddingQueue({ db, models, vectors });
    expect(out.embedded).toBe(1);
    expect(meter.schemaScans).toBe(0);
    expect(meter.statements).toBeLessThanOrEqual(S.drain);
    if (meter.rowsRead !== null) expect(meter.rowsRead).toBeLessThan(200);
  });
});
