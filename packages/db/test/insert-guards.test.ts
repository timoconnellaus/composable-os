// Kept rows cannot be replaced (COS-48, issue #269). D1 runs with recursive triggers off, so the
// rows a REPLACE deletes (INSERT OR REPLACE, an upsert's conflict, UPDATE OR REPLACE) fire no
// delete trigger. Every core table that refuses an update or a delete therefore also refuses an
// insert over a key that is there already, or is on the allowlist below with the reason it may be
// replaced. Then each table migration 1910 guards is attacked with raw SQL.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { applyMigrations } from "../src/index.ts";

const db = () => env.DB;

/**
 * Core tables with an update or delete abort-trigger that may still be written over by a key that
 * exists, each with why. A table leaves this list when it gains a guard (the test says so).
 */
const MAY_BE_REPLACED: Record<string, string> = {
  core_activity: "guards only its level, type and kind, which its insert triggers check too",
  core_agreement_minor: "rows are deleted freely; a replace is a delete and an insert",
  core_agreement_point:
    "rows are deleted freely while the document is edited; its insert needs a live document",
  core_allowance_period: "guards only spending past its uses; rows are upserted",
  core_billable_claim: "rows are deleted freely; its insert check still runs on a replace",
  core_capacity: "guards only places against held and taken; rows are upserted",
  core_conversation: "guards only its version (a stale write); rows are edited and deleted",
  core_customer_email_change:
    "rows are deleted freely (erase); a replace is a delete and an insert",
  core_leave_day:
    "its insert refuses the same rows its delete keeps: a closed request's days and a locked period's dates",
  core_leave_type: "rows are deleted freely while unused; a replace is a delete and an insert",
  core_location: "guards only its last open place and its main place; rows are edited",
  core_note_kind: "guards only the default kind's sections; rows are edited and deleted",
  core_person_link: "guards only a reversed link; rows are ended and deleted",
  core_record_file: "rows are deleted freely; only a note's file is fixed against updates",
  core_saved_reply: "guards only its version (a stale write); rows are edited and deleted",
  core_staff_pay_basis:
    "its insert refuses a key in a locked period, the same rows its delete keeps (the key holds the date)",
  core_subscription: "guards only its version (a stale write); rows are edited",
};

type Trigger = { name: string; tbl_name: string; sql: string };

const norm = (sql: string) => sql.replace(/--[^\n]*/g, " ").replace(/\s+/g, " ");
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `BEFORE INSERT` / `AFTER UPDATE` …: when and on what a trigger fires. */
function shape(sql: string): { when: string; event: string } {
  const m = /CREATE TRIGGER \S+ (BEFORE|AFTER|INSTEAD OF) (INSERT|UPDATE|DELETE)\b/i.exec(sql);
  return { when: m?.[1]?.toUpperCase() ?? "", event: m?.[2]?.toUpperCase() ?? "" };
}

/**
 * Whether a BEFORE INSERT trigger on `table` refuses an existing key: it reads `table` matching
 * every key column to `NEW`'s (for a conditional guard, a further condition is fine), or it
 * refuses every insert.
 */
function guardsKey(table: string, keys: string[], sql: string): boolean {
  if (!/RAISE\s*\(\s*ABORT/i.test(sql)) return false;
  const body = sql.slice(sql.toUpperCase().indexOf(" BEGIN "));
  const head = sql.slice(0, sql.toUpperCase().indexOf(" BEGIN "));
  if (!/\bWHEN\b/i.test(head) && /^ BEGIN SELECT RAISE\(ABORT, '[^']*'\); END$/i.test(body)) {
    return true;
  }
  const from = new RegExp(`FROM ${table}(?: (?:AS )?(\\w+))?\\b(.{0,400})`, "gi");
  for (const m of sql.matchAll(from)) {
    const alias = m[1] && !/^(WHERE|JOIN)$/i.test(m[1]) ? m[1] : null;
    const rest = m[2] ?? "";
    const ok = keys.every((k) =>
      new RegExp(
        `(?<![\\w.])(?:${alias ? `${escapeRe(alias)}\\.` : ""})?${k} (?:=|IS) NEW\\.${k}\\b`,
        "i",
      ).test(rest),
    );
    if (ok) return true;
  }
  return false;
}

beforeAll(async () => {
  await applyMigrations(env.DB, env.TEST_MIGRATIONS);
});

describe("every kept core table refuses an insert over an existing key", () => {
  async function unguarded(): Promise<string[]> {
    const { results } = await db()
      .prepare(
        "SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name LIKE 'core\\_%' ESCAPE '\\'",
      )
      .all<Trigger>();
    const byTable = new Map<string, string[]>();
    for (const t of results)
      byTable.set(t.tbl_name, [...(byTable.get(t.tbl_name) ?? []), norm(t.sql)]);
    const missing: string[] = [];
    for (const [table, sqls] of byTable) {
      const kept = sqls.some((sql) => {
        const s = shape(sql);
        return s.when === "BEFORE" && s.event !== "INSERT" && /RAISE\s*\(\s*ABORT/i.test(sql);
      });
      if (!kept) continue;
      const { results: cols } = await db()
        .prepare(`SELECT name, pk FROM pragma_table_info('${table}') WHERE pk > 0 ORDER BY pk`)
        .all<{ name: string; pk: number }>();
      const keys = cols.map((c) => c.name);
      const guarded = sqls.some((sql) => {
        const s = shape(sql);
        return s.when === "BEFORE" && s.event === "INSERT" && guardsKey(table, keys, sql);
      });
      if (!guarded) missing.push(table);
    }
    return missing.sort();
  }

  it("has a guard, or a reason on the allowlist", async () => {
    const missing = await unguarded();
    expect(missing.filter((t) => !(t in MAY_BE_REPLACED))).toEqual([]);
  });

  it("keeps no table on the allowlist that is guarded already", async () => {
    const missing = new Set(await unguarded());
    expect(Object.keys(MAY_BE_REPLACED).filter((t) => !missing.has(t))).toEqual([]);
  });
});

// ---- Raw-SQL attacks on the tables migration 1910 guards ----

let n = 0;
const uid = (stem: string) => `${stem}_cos48_${Date.now().toString(36)}_${++n}`;
const NOW = "2026-12-08T00:00:00.000Z";

async function run(sql: string, ...params: unknown[]) {
  return db()
    .prepare(sql)
    .bind(...params)
    .run();
}

async function rows(sql: string, ...params: unknown[]) {
  return (
    await db()
      .prepare(sql)
      .bind(...params)
      .all()
  ).results;
}

async function audit(id = uid("aud")): Promise<string> {
  await run(
    `INSERT INTO core_audit (id, at, operation, risk, actor, origin, input, gate_decision, outcome)
     VALUES (?, ?, 'record.create', 'write', 'user', '{}', '{"a":1}', 'auto', 'ok')`,
    id,
    NOW,
  );
  return id;
}

async function person(): Promise<string> {
  const id = uid("per");
  await run(
    "INSERT INTO core_person (id, display_name, created_at, updated_at) VALUES (?, 'Pat', ?, ?)",
    id,
    NOW,
    NOW,
  );
  return id;
}

async function order(): Promise<string> {
  const id = uid("ord");
  await run(
    `INSERT INTO core_order (id, currency, total, paid, refunded, state, placed_as, created_at, updated_at)
     VALUES (?, 'NZD', 1000, 1000, 0, 'paid', 'staff', ?, ?)`,
    id,
    NOW,
    NOW,
  );
  return id;
}

/**
 * Each attack aborts with the table's code, and the rows it aimed at are as they were (example
 * 1, 3, 4 and 8 of the brief).
 */
async function refused(
  attacks: string[],
  code: RegExp,
  snapshot: () => Promise<unknown[]>,
): Promise<void> {
  const before = await snapshot();
  expect(before.length).toBeGreaterThan(0);
  for (const attack of attacks) {
    await expect(run(attack), attack).rejects.toThrow(code);
    expect(await snapshot(), attack).toEqual(before);
  }
}

describe("core_audit", () => {
  it("refuses REPLACE, an upsert and UPDATE OR REPLACE over a row", async () => {
    const a = await audit();
    const b = await audit();
    const cols = "id, at, operation, risk, actor, origin, input, gate_decision, outcome";
    const vals = `'${a}', '${NOW}', 'other.op', 'write', 'user', '{}', '{"b":2}', 'auto', 'ok'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_audit (${cols}) VALUES (${vals})`,
        `REPLACE INTO core_audit (${cols}) VALUES (${vals})`,
        `INSERT INTO core_audit (${cols}) VALUES (${vals}) ON CONFLICT (id) DO UPDATE SET operation = excluded.operation`,
        `UPDATE OR REPLACE core_audit SET id = '${b}' WHERE id = '${a}'`,
      ],
      /core_audit is append-only/,
      () => rows("SELECT * FROM core_audit WHERE id IN (?, ?) ORDER BY id", a, b),
    );
  });
});

describe("core_audit_changes", () => {
  it("refuses REPLACE, an upsert and UPDATE OR REPLACE over a row", async () => {
    const auditId = await audit();
    const add = async () =>
      (
        await db()
          .prepare(
            `INSERT INTO core_audit_changes (audit_id, object_type, record_id, action, diff, at)
             VALUES (?, 'person', 'per_1', 'update', '{"x":{"before":1,"after":2}}', ?) RETURNING id`,
          )
          .bind(auditId, NOW)
          .first<{ id: number }>()
      )?.id as number;
    const a = await add();
    const b = await add();
    const cols = "id, audit_id, object_type, record_id, action, diff, at";
    const vals = `${a}, '${auditId}', 'person', 'per_2', 'delete', '{}', '${NOW}'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_audit_changes (${cols}) VALUES (${vals})`,
        `INSERT INTO core_audit_changes (${cols}) VALUES (${vals}) ON CONFLICT (id) DO UPDATE SET diff = excluded.diff`,
        `UPDATE OR REPLACE core_audit_changes SET id = ${b} WHERE id = ${a}`,
      ],
      /core_audit_changes is append-only/,
      () => rows("SELECT * FROM core_audit_changes WHERE id IN (?, ?) ORDER BY id", a, b),
    );
  });
});

describe("core_audit_redactions", () => {
  it("refuses REPLACE, an upsert and UPDATE OR REPLACE over a row", async () => {
    const add = async (auditId: string) =>
      (
        await db()
          .prepare(
            `INSERT INTO core_audit_redactions (audit_id, object_type, record_id, operation, at)
             VALUES (?, 'person', 'per_1', 'person.erase', ?) RETURNING id`,
          )
          .bind(auditId, NOW)
          .first<{ id: number }>()
      )?.id as number;
    const a = await add(await audit());
    const b = await add(await audit());
    const other = await audit();
    const cols = "id, audit_id, object_type, record_id, operation, at";
    const vals = `${a}, '${other}', 'person', 'per_2', 'other.op', '${NOW}'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_audit_redactions (${cols}) VALUES (${vals})`,
        `INSERT INTO core_audit_redactions (${cols}) VALUES (${vals}) ON CONFLICT (id) DO UPDATE SET operation = excluded.operation`,
        `UPDATE OR REPLACE core_audit_redactions SET id = ${b} WHERE id = ${a}`,
      ],
      /core_audit_redactions is append-only/,
      () => rows("SELECT * FROM core_audit_redactions WHERE id IN (?, ?) ORDER BY id", a, b),
    );
  });
});

describe("core_audit_purges", () => {
  const OLD = "2020-01-01T00:00:00.000Z";
  beforeAll(async () => {
    await run(
      `INSERT INTO core_settings (key, value, updated_at) VALUES ('audit_retention', '{"years":1}', ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      NOW,
    );
  });
  const add = async (cutoff = OLD) =>
    (
      await db()
        .prepare(
          `INSERT INTO core_audit_purges (cutoff, retention_years, at) VALUES (?, 1, ?) RETURNING id`,
        )
        .bind(cutoff, NOW)
        .first<{ id: number }>()
    )?.id as number;

  it("refuses REPLACE, an upsert and UPDATE OR REPLACE over a row", async () => {
    const a = await add();
    const b = await add();
    const cols = "id, cutoff, retention_years, at";
    const vals = `${a}, '2019-01-01T00:00:00.000Z', 1, '${NOW}'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_audit_purges (${cols}) VALUES (${vals})`,
        `INSERT INTO core_audit_purges (${cols}) VALUES (${vals}) ON CONFLICT (id) DO UPDATE SET cutoff = excluded.cutoff`,
        `UPDATE OR REPLACE core_audit_purges SET id = ${b} WHERE id = ${a}`,
      ],
      /core_audit_purges is append-only/,
      () => rows("SELECT * FROM core_audit_purges WHERE id IN (?, ?) ORDER BY id", a, b),
    );
  });

  it("still refuses a cutoff inside the retention window, beside the id guard", async () => {
    await expect(
      run(
        `INSERT INTO core_audit_purges (cutoff, retention_years, at)
         VALUES (strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 months'), 1, ?)`,
        NOW,
      ),
    ).rejects.toThrow(/audit purge cutoff is inside the retention window/);
  });
});

describe("core_subscription_offer", () => {
  it("refuses REPLACE, an upsert and UPDATE OR REPLACE over a row", async () => {
    const add = async (email: string) => {
      const id = uid("sof");
      await run(
        `INSERT INTO core_subscription_offer (id, plan_object, plan_id, email, free_until, imported_by, created_at, updated_at)
         VALUES (?, 'plan', 'pln_1', ?, '2027-01-01T00:00:00.000Z', 'usr_1', ?, ?)`,
        id,
        email,
        NOW,
        NOW,
      );
      return id;
    };
    const a = await add(`${uid("a")}@example.com`);
    const b = await add(`${uid("b")}@example.com`);
    const cols = "id, plan_object, plan_id, email, free_until, imported_by, created_at, updated_at";
    const vals = `'${a}', 'plan', 'pln_2', 'other@example.com', '2030-01-01T00:00:00.000Z', 'usr_2', '${NOW}', '${NOW}'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_subscription_offer (${cols}) VALUES (${vals})`,
        `INSERT INTO core_subscription_offer (${cols}) VALUES (${vals}) ON CONFLICT (id) DO UPDATE SET free_until = excluded.free_until, version = version + 1`,
        `UPDATE OR REPLACE core_subscription_offer SET id = '${b}', version = version + 1 WHERE id = '${a}'`,
      ],
      /core_subscription_offer_fixed/,
      () => rows("SELECT * FROM core_subscription_offer WHERE id IN (?, ?) ORDER BY id", a, b),
    );
  });
});

describe("core_discount_use", () => {
  it("refuses REPLACE, an upsert and UPDATE OR REPLACE over a row", async () => {
    const orderId = await order();
    const add = async () => {
      const id = uid("dsu");
      await run(
        `INSERT INTO core_discount_use (id, discount_object, discount_id, kind, order_id, state, amount, created_at, updated_at)
         VALUES (?, 'discount', 'dsc_1', 'automatic', ?, 'released', 100, ?, ?)`,
        id,
        orderId,
        NOW,
        NOW,
      );
      return id;
    };
    const a = await add();
    const b = await add();
    const cols =
      "id, discount_object, discount_id, kind, order_id, state, amount, created_at, updated_at";
    const vals = `'${a}', 'discount', 'dsc_2', 'automatic', '${orderId}', 'released', 999, '${NOW}', '${NOW}'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_discount_use (${cols}) VALUES (${vals})`,
        `INSERT INTO core_discount_use (${cols}) VALUES (${vals}) ON CONFLICT (id) DO UPDATE SET updated_at = excluded.updated_at`,
        `UPDATE OR REPLACE core_discount_use SET id = '${b}' WHERE id = '${a}'`,
      ],
      /core_discount_use_(kept|fixed)/,
      () => rows("SELECT * FROM core_discount_use WHERE id IN (?, ?) ORDER BY id", a, b),
    );
  });
});

describe("core_contact_choice", () => {
  it("refuses REPLACE (on seq or on id), an upsert and UPDATE OR REPLACE over a row", async () => {
    const personId = await person();
    const add = async () => {
      const id = uid("cch");
      const row = await db()
        .prepare(
          `INSERT INTO core_contact_choice (id, person_id, channel, scope, value, at, how)
           VALUES (?, ?, 'email', 'reminders', 'on', ?, 'member') RETURNING seq`,
        )
        .bind(id, personId, NOW)
        .first<{ seq: number }>();
      return { id, seq: row?.seq as number };
    };
    const a = await add();
    const b = await add();
    const cols = "seq, id, person_id, channel, scope, value, at, how";
    const onSeq = `${a.seq}, '${uid("cch")}', '${personId}', 'email', 'reminders', 'off', '${NOW}', 'member'`;
    const onId = `NULL, '${a.id}', '${personId}', 'email', 'reminders', 'off', '${NOW}', 'member'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_contact_choice (${cols}) VALUES (${onSeq})`,
        `INSERT OR REPLACE INTO core_contact_choice (${cols}) VALUES (${onId})`,
        `INSERT INTO core_contact_choice (${cols}) VALUES (${onSeq}) ON CONFLICT (seq) DO UPDATE SET value = excluded.value`,
        `INSERT INTO core_contact_choice (${cols}) VALUES (${onId}) ON CONFLICT (id) DO UPDATE SET value = excluded.value`,
        `UPDATE OR REPLACE core_contact_choice SET seq = ${b.seq} WHERE seq = ${a.seq}`,
        `UPDATE OR REPLACE core_contact_choice SET id = '${b.id}' WHERE seq = ${a.seq}`,
      ],
      /core_contact_choice_append_only/,
      () =>
        rows("SELECT * FROM core_contact_choice WHERE seq IN (?, ?) ORDER BY seq", a.seq, b.seq),
    );
  });
});

describe("core_screen_version_file", () => {
  it("refuses REPLACE (in any case), an upsert and UPDATE OR REPLACE over a file", async () => {
    const sha = "c".repeat(64);
    const other = "d".repeat(64);
    const version = uid("scv");
    for (const s of [sha, other]) {
      await run(
        "INSERT OR IGNORE INTO core_screen_blob VALUES (?, 12, ?, ?, ?)",
        s,
        `screens/${s}/scv_01JC9Z6X0V8M4T3K2Q1W5E7R9Y`,
        NOW,
        NOW,
      );
    }
    await run(
      `INSERT INTO core_screen_version (id, kind, state, created_at, created_by, expires_at)
       VALUES (?, 'web', 'open', ?, 'usr_x', '2999-01-01T00:00:00.000Z')`,
      version,
      NOW,
    );
    for (const path of ["index.html", "app.js"]) {
      await run(
        "INSERT INTO core_screen_version_file VALUES (?, ?, ?, 12, 'text/html; charset=utf-8')",
        version,
        path,
        sha,
      );
    }
    const cols = "version_id, path, sha256, size, content_type";
    const vals = (path: string) => `'${version}', '${path}', '${other}', 12, 'text/plain'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_screen_version_file (${cols}) VALUES (${vals("index.html")})`,
        `INSERT OR REPLACE INTO core_screen_version_file (${cols}) VALUES (${vals("INDEX.html")})`,
        `INSERT INTO core_screen_version_file (${cols}) VALUES (${vals("index.html")}) ON CONFLICT (version_id, path) DO UPDATE SET sha256 = excluded.sha256`,
        `UPDATE OR REPLACE core_screen_version_file SET path = 'app.js' WHERE version_id = '${version}' AND path = 'index.html'`,
      ],
      /core_screen_version_sealed/,
      () =>
        rows("SELECT * FROM core_screen_version_file WHERE version_id = ? ORDER BY path", version),
    );
  });
});

/** A payment the host recorded (kept), on a new order. */
async function hostPayment(orderId: string): Promise<string> {
  const id = uid("pay");
  await run(
    `INSERT INTO core_order_payment (provider, event_id, order_id, amount, currency, outcome, received_at,
       method, recorded_kind, recorded_by, received_on)
     VALUES ('host', ?, ?, 500, 'NZD', 'applied', ?, 'recorded', 'cash', 'usr_1', '2026-12-08')`,
    id,
    orderId,
    NOW,
  );
  return id;
}

describe("core_order_payment", () => {
  it("refuses REPLACE, an upsert and UPDATE OR REPLACE over a payment the host recorded", async () => {
    const orderId = await order();
    const a = await hostPayment(orderId);
    const b = await hostPayment(orderId);
    const cols =
      "provider, event_id, order_id, amount, currency, outcome, received_at, method, recorded_kind, recorded_by, received_on";
    const vals = `'host', '${a}', '${orderId}', 1, 'NZD', 'applied', '${NOW}', 'recorded', 'other', 'usr_2', '2026-12-09'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_order_payment (${cols}) VALUES (${vals})`,
        `INSERT INTO core_order_payment (${cols}) VALUES (${vals}) ON CONFLICT (provider, event_id) DO UPDATE SET amount = excluded.amount`,
        `UPDATE OR REPLACE core_order_payment SET event_id = '${b}' WHERE provider = 'host' AND event_id = '${a}'`,
      ],
      /core_order_payment_(kept|fixed)/,
      () =>
        rows(
          "SELECT * FROM core_order_payment WHERE provider = 'host' AND event_id IN (?, ?) ORDER BY event_id",
          a,
          b,
        ),
    );
  });

  it("still lets a provider's payment be written over (it is not kept)", async () => {
    const orderId = await order();
    const eventId = uid("evt");
    const insert = (amount: number) =>
      run(
        `INSERT OR REPLACE INTO core_order_payment (provider, event_id, order_id, amount, currency, outcome, received_at)
         VALUES ('fake', ?, ?, ?, 'NZD', 'applied', ?)`,
        eventId,
        orderId,
        amount,
        NOW,
      );
    await insert(100);
    await insert(200);
    expect(
      await rows(
        "SELECT amount FROM core_order_payment WHERE provider = 'fake' AND event_id = ?",
        eventId,
      ),
    ).toEqual([{ amount: 200 }]);
  });
});

describe("core_order_refund", () => {
  it("refuses REPLACE, an upsert and UPDATE OR REPLACE over a refund the host recorded", async () => {
    const orderId = await order();
    const payment = await hostPayment(orderId);
    const add = async () => {
      const id = uid("ref");
      await run(
        `INSERT INTO core_order_refund (id, order_id, provider, payment_ref, amount, currency, status,
           requested_by, created_at, method, recorded_kind)
         VALUES (?, ?, 'host', ?, 100, 'NZD', 'confirmed', 'usr_1', ?, 'recorded', 'cash')`,
        id,
        orderId,
        payment,
        NOW,
      );
      return id;
    };
    const a = await add();
    const b = await add();
    const cols =
      "id, order_id, provider, payment_ref, amount, currency, status, requested_by, created_at, method, recorded_kind";
    const vals = `'${a}', '${orderId}', 'host', '${payment}', 1, 'NZD', 'confirmed', 'usr_2', '${NOW}', 'recorded', 'other'`;
    await refused(
      [
        `INSERT OR REPLACE INTO core_order_refund (${cols}) VALUES (${vals})`,
        `INSERT INTO core_order_refund (${cols}) VALUES (${vals}) ON CONFLICT (id) DO UPDATE SET amount = excluded.amount`,
        `UPDATE OR REPLACE core_order_refund SET id = '${b}' WHERE id = '${a}'`,
      ],
      /core_order_refund_(kept|fixed)/,
      () => rows("SELECT * FROM core_order_refund WHERE id IN (?, ?) ORDER BY id", a, b),
    );
  });
});
