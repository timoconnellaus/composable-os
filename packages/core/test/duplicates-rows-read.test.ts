// Stage 16 (ADR 0247), acceptance criterion 7: the duplicate paths stay within D1's cost rules on
// the 3,000-person seed. D1 bills rows scanned, so reads are metered per statement; the statement
// counts hold on both databases, the rows read on D1 only (meterDatabase, ./database.ts).
import { seedDatabase } from "@composable-os/db/seed";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName, refreshSchemaRegistry } from "../src/index.ts";
import { meterDatabase, db as plain, type RawStatement, rawSql } from "./database.ts";
import { createUser, unique } from "./helpers.ts";

const PEOPLE = 3000;
const ORGANISATIONS = 600;

/** What each call runs, on either database; D1's rows read on D1 only (`null` on Postgres). */
const meter = meterDatabase();
const db = meter.db;

/** seedDatabase's D1 surface over the run's database (D1 or the file's Postgres schema). */
const seedTarget = {
  prepare: (sql: string) => rawSql.statement(sql),
  batch: (statements: unknown[]) => rawSql.batch(statements as RawStatement[]),
};

let admin: ActingUser;
let member: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  await seedDatabase(seedTarget, {
    people: PEOPLE,
    organisations: ORGANISATIONS,
    activities: 300,
    tasks: 100,
  });
  // Load the schema cache unmetered: its scan of the catalogue grows with every migration and is
  // not the scan's (database-meter.ts, `schemaScans`).
  await refreshSchemaRegistry(plain.query);
}, 120_000);

async function run(name: string, input: unknown, user = member, on = db) {
  meter.reset();
  const output = await invokeByName(name, input, {
    actor: "human",
    user,
    origin: { surface: "ui" },
    db: on,
  });
  return {
    output: output as Record<string, unknown>,
    rowsRead: meter.rowsRead,
    statements: meter.statements,
    // What the call wrote: its statements other than reads.
    writes: meter.log.map((s) => s.sql).filter((sql) => !/^\s*(select|with)\b/i.test(sql)),
  };
}

/** Runs duplicate.scan until done; returns the number of calls it took. */
async function scanUntilDone(mode: "full" | "incremental") {
  let next: "full" | "incremental" | "continue" = mode;
  for (let i = 0; i < 100; i++) {
    const { output } = await run("duplicate.scan", { mode: next }, admin);
    if (output.done) return i + 1;
    next = "continue";
  }
  throw new Error("The scan did not finish");
}

describe("duplicate rows read", () => {
  it("the backfill and the full scan walk the tables once", async () => {
    expect(await scanUntilDone("full")).toBeGreaterThan(0);
    const keyed = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_person WHERE name_key IS NULL",
    );
    expect(keyed?.n).toBe(0);
    const pairs = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_duplicate_pair WHERE object = 'person' AND status = 'open'",
    );
    // The seed reuses given and family names, so it has same-name people.
    expect(pairs?.n).toBeGreaterThan(0);
  }, 120_000);

  it("duplicate.check is a fixed number of indexed lookups", async () => {
    const people = await run(
      "duplicate.check",
      {
        object: "person",
        values: {
          displayName: "Ada Lovelace",
          emails: ["ada@example.com", "someone@corp.example"],
          phones: ["+61 2 1234 5678"],
          organisationId: "org_x",
        },
      },
      member,
    );
    // Two of these are the pipeline's own (the schema stamp and the approval policy).
    expect(people.statements).toBeLessThanOrEqual(16);
    if (people.rowsRead !== null) expect(people.rowsRead).toBeLessThan(500);
    const orgs = await run(
      "duplicate.check",
      {
        object: "organisation",
        values: { name: "Blue River Labs", domains: ["x.example"], website: "https://y.example" },
      },
      member,
    );
    expect(orgs.statements).toBeLessThanOrEqual(12);
    if (orgs.rowsRead !== null) expect(orgs.rowsRead).toBeLessThan(500);
  });

  it("the incremental scan reads in proportion to the records changed", async () => {
    const results = await rawSql.all<{ id: string }>(
      "SELECT id FROM core_person WHERE deleted_at IS NULL ORDER BY id LIMIT 10",
    );
    for (const { id } of results) {
      await invokeByName(
        "person.update",
        { id, location: unique("Town ") },
        { actor: "human", user: member, origin: { surface: "ui" }, db: plain },
      );
    }
    const scan = await run("duplicate.scan", { mode: "incremental" }, admin);
    expect(scan.output).toMatchObject({ ran: ["incremental"], changed: 10, done: true });
    // Ten changed people, out of 3,000: nowhere near a table walk.
    if (scan.rowsRead !== null) expect(scan.rowsRead).toBeLessThan(1_500);
  });

  it("the name key adds no statement to a create", async () => {
    const person = await run("person.create", { displayName: unique("Keyed ") });
    const keyed = person.writes.filter((sql) => sql.includes("name_key"));
    expect(keyed).toHaveLength(1);
    expect(keyed[0]).toMatch(/^insert into "core_person"/);
    const organisation = await run("organisation.create", { name: unique("Keyed ") });
    const orgKeyed = organisation.writes.filter((sql) => sql.includes("name_key"));
    expect(orgKeyed).toHaveLength(1);
    expect(orgKeyed[0]).toMatch(/^insert into "core_organisation"/);
  });
});
