// An erase and sync's erased-address check (ADR 0320) on a seeded database: erase runs over the
// tables free text can hide in (audit, activities, tasks, runs, notifications, events), and the
// erased-address check finds the erased addresses in a batch against a long list. (D1's rows-read
// budgets went with D1 at the switch, stage 67 step 14: Postgres has no such count.)
import { seedDatabase } from "@composable-os/db/seed";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, erasedAddresses, invokeByName, newId } from "../src/index.ts";
import { erasedAddressHash } from "../src/records/erase-subject.ts";
import { db, type RawStatement, rawSql } from "./database.ts";
import { createUser, unique } from "./helpers.ts";

/** seedDatabase's D1 surface over the run's database (D1 or the file's Postgres schema). */
const seedTarget = {
  prepare: (sql: string) => rawSql.statement(sql),
  batch: (statements: unknown[]) => rawSql.batch(statements as RawStatement[]),
};

let admin: ActingUser;
const NOTIFICATIONS = 1000;
const RUNS = 1000;

beforeAll(async () => {
  admin = await createUser("admin");
  await seedDatabase(seedTarget, {
    people: 3000,
    organisations: 600,
    activities: 600,
    tasks: 400,
  });
  const now = new Date().toISOString();
  const statements: RawStatement[] = [];
  for (let i = 0; i < NOTIFICATIONS; i++) {
    statements.push(
      rawSql.statement(
        "INSERT INTO core_notifications (id, user_id, type, title, body, link, source, created_at) VALUES (?, ?, 'info', ?, 'Body', '/', '{}', ?)",
        newId("record"),
        admin.id,
        `Notice ${i}`,
        now,
      ),
    );
  }
  for (let i = 0; i < RUNS; i++) {
    statements.push(
      rawSql.statement(
        "INSERT INTO core_automation_runs (id, automation_id, extension_id, trigger, status, steps, started_at, updated_at) VALUES (?, 'aut_x', 'x', '{\"type\":\"schedule\"}', 'completed', '[]', ?, ?)",
        newId("record"),
        now,
        now,
      ),
    );
  }
  for (let i = 0; i < statements.length; i += 200) await rawSql.batch(statements.slice(i, i + 200));
}, 120_000);

const ctx = () => ({
  actor: "human" as const,
  user: admin,
  origin: { surface: "ui" as const },
  db,
});

describe("erase rows read", () => {
  it("erases a Person on the seeded database", async () => {
    const email = `${unique("budget")}@budget.example`;
    const person = (await invokeByName(
      "person.create",
      {
        displayName: unique("Budget"),
        emails: [{ email }],
        phones: [{ number: "+1 555 0100 7777" }],
      },
      ctx(),
    )) as { id: string };
    await expect(invokeByName("person.erase", { id: person.id }, ctx())).resolves.toBeDefined();
  });
});

describe("sync rows read", () => {
  it("the erased-address check is a primary-key lookup per batch", async () => {
    // A long erased-address list, then one batch's worth of addresses, two of them erased.
    const statements: RawStatement[] = [];
    for (let i = 0; i < 2000; i++) {
      statements.push(
        rawSql.statement(
          "INSERT INTO core_erased_address (hash, object_type, erased_at) VALUES (?, 'person', ?)",
          await erasedAddressHash(`gone${i}@list.example`),
          new Date().toISOString(),
        ),
      );
    }
    for (let i = 0; i < statements.length; i += 200)
      await rawSql.batch(statements.slice(i, i + 200));
    const addresses = [
      ...Array.from({ length: 40 }, (_, i) => `a${i}@${unique("ext")}.example`),
      "gone7@list.example",
      "gone1999@list.example",
    ];
    const erased = await erasedAddresses(db.query, addresses);
    expect([...erased].sort()).toEqual(["gone1999@list.example", "gone7@list.example"]);
  });
});
