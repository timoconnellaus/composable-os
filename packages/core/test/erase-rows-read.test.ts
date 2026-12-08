// Rows read by an erase and by sync's erased-address check (ADR 0320), on a seeded database.
// Erase is rare and admin-run, so it may scan the tables free text can hide in (audit, activities,
// tasks, runs, notifications, events): the budget holds it to a small multiple of their size, so
// a lookup that turns into a scan per term or per record shows up. Sync is a hot path: the
// erased-address check is one primary-key lookup per batch, so it adds at most one row per
// distinct address.
//
// D1 bills rows read; Postgres has no such count (stage 67), so there the file runs the same calls
// and checks what they do, and the budgets hold on D1 only, going with it at the switch.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import { seedDatabase } from "@composable-os/db/seed";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, erasedAddresses, invokeByName, newId } from "../src/index.ts";
import { erasedAddressHash } from "../src/records/erase-subject.ts";
import { dialect, db as plain, type RawStatement, rawSql } from "./database.ts";
import { createUser, unique } from "./helpers.ts";

let rowsRead = 0;
/** D1 only: rows_read of every read (`all`) through the binding. */
const metered = (binding: D1Database) =>
  new Proxy(binding, {
    get(target, prop) {
      if (prop === "prepare") {
        return (query: string) => {
          const wrap = (stmt: D1PreparedStatement): D1PreparedStatement =>
            new Proxy(stmt, {
              get(s, p) {
                if (p === "bind") return (...args: unknown[]) => wrap(s.bind(...args));
                if (p === "all") {
                  return async () => {
                    const result = await s.all();
                    rowsRead += result.meta.rows_read;
                    return result;
                  };
                }
                const value = Reflect.get(s, p);
                return typeof value === "function" ? value.bind(s) : value;
              },
            });
          return wrap(target.prepare(query));
        };
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
const db = dialect === "d1" ? createCrmDb(metered(env.DB)) : plain;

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
    dialect: dialect === "postgres" ? "postgres" : "sqlite",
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

async function tableRows(tables: string[]): Promise<number> {
  let n = 0;
  for (const t of tables) {
    n += (await rawSql.first<{ n: number }>(`SELECT count(*) AS n FROM ${t}`))?.n ?? 0;
  }
  return n;
}

const ctx = () => ({
  actor: "human" as const,
  user: admin,
  origin: { surface: "ui" as const },
  db,
});

describe("erase rows read", () => {
  it("stays within a small multiple of the scanned tables", async () => {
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
    const scanned = await tableRows([
      "core_audit",
      "core_audit_changes",
      "core_activity",
      "core_task",
      "core_pending_action",
      "core_automation_runs",
      "core_notifications",
      "core_integration_event",
      "core_job_change_suggestion",
      "core_extension_runs",
      "core_extension_kv",
      "core_search_docs",
      // Erase lists the x_* tables from sqlite_master, a row per table, index and trigger.
      ...(dialect === "d1" ? ["sqlite_master"] : []),
    ]);
    rowsRead = 0;
    await invokeByName("person.erase", { id: person.id }, ctx());
    // Measured 4,362 rows against 7,603 in those tables (each free-text table is read at most
    // once; everything keyed by the subject is an index lookup). Before terms were bound one by
    // one it was 26,962: D1 bills every json_each row a join walks, once per scanned row.
    if (dialect === "d1") expect(rowsRead).toBeLessThan(scanned);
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
    rowsRead = 0;
    const erased = await erasedAddresses(db.query, addresses);
    expect([...erased].sort()).toEqual(["gone1999@list.example", "gone7@list.example"]);
    // The json_each list of hashes is walked once and each is probed once: about two rows per
    // address, however long the list is.
    if (dialect === "d1") expect(rowsRead).toBeLessThanOrEqual(addresses.length * 2 + 4);
  });
});
