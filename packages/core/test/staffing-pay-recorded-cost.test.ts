// Stage 58 step 3 (ADR 0852), acceptance criterion 14: what a pay period from recorded hours costs
// for a business with a year of time entries and leave. A period's totals and its lock read the
// period's entries through their date index and its leave days through theirs, never the year;
// a period of 10,000 entry lines is totalled in a few dozen statements.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, type InvocationContext, invokeByName } from "../src/index.ts";
import { type RawStatement, rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { createUser } from "./helpers.ts";

let rowsRead = 0;
let queries = 0;

/** env.DB, counting meta.rows_read and statements for everything Kysely runs. */
const metered = new Proxy(env.DB, {
  get(target, prop) {
    if (prop === "prepare") {
      return (query: string) => {
        const wrap = (stmt: D1PreparedStatement): D1PreparedStatement =>
          new Proxy(stmt, {
            get(s, p) {
              if (p === "bind") return (...args: unknown[]) => wrap(s.bind(...args));
              if (p === "all" || p === "run" || p === "first" || p === "raw") {
                return async (...args: unknown[]) => {
                  queries += 1;
                  const result = await (s[p] as (...a: unknown[]) => Promise<unknown>)(...args);
                  const meta = (result as { meta?: { rows_read?: number } } | null)?.meta;
                  rowsRead += meta?.rows_read ?? 0;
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
    if (prop === "batch") {
      return async (statements: D1PreparedStatement[]) => {
        queries += statements.length;
        const results = await target.batch(statements);
        for (const r of results) rowsRead += r.meta.rows_read;
        return results;
      };
    }
    const value = Reflect.get(target, prop);
    return typeof value === "function" ? value.bind(target) : value;
  },
});
const db = createCrmDb(metered);

const ext = extId("recost");
const fixture = manifest(ext, { objects: {} } as never);
const installed = {
  grantable: [`${ext}:manage`, `${ext}:pay`],
  restricted: [`${ext}:manage`, `${ext}:pay`],
  settings: {
    payPeriod: { type: "select", label: "Pay period", default: "fortnightly" },
    payPeriodStart: { type: "text", label: "Starts" },
    payPeriodDay: { type: "number", label: "Day", default: 1 },
    recordedFrom: { type: "text", label: "Recorded from" },
  },
  staffing: {
    rosters: `${ext}:manage`,
    pays: `${ext}:pay`,
    settings: {
      payPeriod: "payPeriod",
      payPeriodStart: "payPeriodStart",
      payPeriodDay: "payPeriodDay",
      recordedFrom: "recordedFrom",
    },
  },
};

const NOW = "2026-08-01T00:00:00.000Z";
const START = "2026-06-01";
const BUSY = "2026-06-29";
const DAY = 86_400;
const day = (date: string) => Date.parse(`${date}T00:00:00.000Z`) / 1000;
const dateOf = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);

let admin: ActingUser;
let extUser: ActingUser;

const tool = (): InvocationContext => ({
  actor: "extension",
  user: extUser,
  origin: { surface: "ui" },
  db,
  clock: () => new Date(NOW),
  extension: {
    id: ext,
    permissions: {
      operations: ["staffing.payPeriod.totals", "staffing.payPeriod.lock"],
      objects: {},
    } as never,
    tool: {
      name: "pay",
      humanOnly: true,
      permission: `${ext}:pay`,
      calledBy: { account: admin.id, actor: "human" },
    },
  },
});

beforeAll(async () => {
  admin = await createUser("admin");
  extUser = await createUser("member");
  await rawSql.run("UPDATE core_user SET kind = 'extension' WHERE id = ?", extUser.id);
  await reconcile(fixture, NOW);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify(installed),
    admin.id,
    NOW,
    NOW,
  );
  await rawSql.run(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?)",
    ext,
    JSON.stringify({ payPeriodStart: START, recordedFrom: "2025-01-01" }),
    NOW,
    admin.id,
  );
  await rawSql.run(
    "INSERT INTO core_leave_type (id, name, unit, keeps_balance, below_zero, paid, active, position, created_by, created_at, updated_by, updated_at) VALUES ('lvt_cost', 'Annual leave', 'hours', 0, 'warn', 1, 1, 0, ?, ?, ?, ?)",
    admin.id,
    NOW,
    admin.id,
    NOW,
  );

  // 50 people paid by the hour; the first three with a year of entries, one each a day, and a
  // day's leave every week.
  const crowd: string[] = [];
  for (let i = 0; i < 50; i++) {
    const user = await createUser("member");
    crowd.push(user.id);
    await rawSql.run(
      "INSERT INTO core_staff_pay_basis (account_id, from_date, basis, set_by, set_at) VALUES (?, '2020-01-01', 'by_time', ?, ?)",
      user.id,
      admin.id,
      NOW,
    );
  }
  const entry = (id: string, account: string, starts: number, minutes: number) =>
    rawSql.statement(
      "INSERT INTO core_time_entry (id, account_id, starts, ends, zone, local_date, how, state, approved_by, approved_at, made_by, created_at, updated_at) VALUES (?, ?, ?, ?, 'UTC', ?, 'entered', 'approved', 'host', ?, ?, ?, ?)",
      id,
      account,
      starts,
      starts + minutes * 60,
      dateOf(starts),
      NOW,
      account,
      NOW,
      NOW,
    );
  const history: RawStatement[] = [];
  for (let d = day("2025-06-01"); d < day("2026-06-15"); d += DAY) {
    for (let p = 0; p < 3; p++) {
      history.push(entry(`h${d}_${p}`, crowd[p] as string, d + (6 + p) * 3600, 60));
    }
  }
  for (let i = 0; i < history.length; i += 200) await rawSql.batch(history.slice(i, i + 200));
  const leave: RawStatement[] = [];
  for (let d = day("2025-06-04"); d < day("2026-06-15"); d += 7 * DAY) {
    const id = `lvr_c${d}`;
    const date = dateOf(d);
    leave.push(
      rawSql.statement(
        "INSERT INTO core_leave_request (id, account_id, type_id, start_date, end_date, zone, starts_at, ends_at, state, asked_by, asked_at, updated_at) VALUES (?, ?, 'lvt_cost', ?, ?, 'UTC', ?, ?, 'requested', ?, ?, ?)",
        id,
        crowd[0],
        date,
        date,
        `${date}T00:00:00.000Z`,
        `${dateOf(d + DAY)}T00:00:00.000Z`,
        crowd[0],
        NOW,
        NOW,
      ),
      rawSql.statement(
        "INSERT INTO core_leave_day (request_id, date, asked, approved) VALUES (?, ?, 456, 456)",
        id,
        date,
      ),
      rawSql.statement(
        "UPDATE core_leave_request SET state = 'approved', decided_by = ?, decided_at = ? WHERE id = ?",
        admin.id,
        NOW,
        id,
      ),
    );
  }
  for (let i = 0; i < leave.length; i += 150) await rawSql.batch(leave.slice(i, i + 150));
  // A later fortnight at the most a period totals: 10,000 entries, 200 each for 50 people.
  const busy: RawStatement[] = [];
  for (const [p, account] of crowd.entries()) {
    for (let i = 0; i < 200; i++) {
      busy.push(entry(`b${p}_${i}`, account, day(BUSY) + (i * 100 + (p % 40)) * 60, 60));
    }
  }
  for (let i = 0; i < busy.length; i += 200) await rawSql.batch(busy.slice(i, i + 200));
}, 600_000);

describe("a pay period from recorded hours with a year of entries", () => {
  it("its totals read the period's entries and leave, not the year", async () => {
    queries = 0;
    rowsRead = 0;
    const out = (await invokeByName("staffing.payPeriod.totals", { start: START }, tool())) as {
      lines: unknown[];
      leave: unknown[];
    };
    // 1 to 14 June: three entries a day, and two leave days.
    expect(out.lines).toHaveLength(42);
    expect(out.leave).toHaveLength(2);
    expect(queries).toBeLessThan(40);
    // A read of the year's 1,140 entries (or 54 weeks of leave) would be far more.
    expect(rowsRead).toBeLessThan(800);
  });

  it("its lock reads the same, and writes its lines in a few statements", async () => {
    queries = 0;
    rowsRead = 0;
    const out = (await invokeByName("staffing.payPeriod.lock", { start: START }, tool())) as {
      version: number;
    };
    expect(out.version).toBe(1);
    expect(queries).toBeLessThan(80);
    expect(rowsRead).toBeLessThan(2_500);
    const leave = await rawSql.first<{
      n: number;
    }>("SELECT count(*) AS n FROM core_pay_leave_line");
    expect(leave?.n).toBe(2);
  });

  it("a period of 10,000 entry lines is totalled in a few dozen statements", async () => {
    queries = 0;
    const out = (await invokeByName("staffing.payPeriod.totals", { start: BUSY }, tool())) as {
      lines: unknown[];
      minutes: number;
    };
    expect(out.lines).toHaveLength(10_000);
    expect(out.minutes).toBe(10_000 * 60);
    expect(queries).toBeLessThan(40);
  });
});
