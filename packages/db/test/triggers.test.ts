// The hand-ported triggers and views (stage 67 step 3): every trigger and view of the SQLite
// schema at the switch is in the Postgres baseline by name, or is REPLACED by what does its work
// there, which is checked; the only others are those a migration ADDED since, each listed;
// every rule code a SQLite trigger raises (RAISE(ABORT, '…')) is raised by a ported one; every write
// guard stores nothing when what was read still holds and raises its code when it moved; and a
// sample of each area's rules raise their codes as SQLite did.
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements, migrationFiles } from "../testing/postgres-baseline.ts";
import atSwitch from "./sqlite-at-switch.json";

/**
 * The SQLite schema at the switch (stage 67 step 14, schema version 1880): its triggers and views by
 * name and the rule codes its triggers raised, read from the SQLite migrations before they were
 * deleted and kept here, so the two lists are held equal from then on (acceptance criterion 3).
 */
const sqlite = {
  triggers: new Set(atSwitch.triggers),
  views: new Set(atSwitch.views),
  codes: new Set(atSwitch.codes),
};

/**
 * The SQLite triggers that are not triggers on Postgres, by the generated column that does their
 * work: the six that kept an FTS5 table in step with its content table. Postgres keeps a generated
 * tsvector column in step with its row (search.sql, step 6), so there is no table to fill.
 */
const REPLACED: Record<string, string> = {
  core_search_docs_ai: "core_search_docs.words",
  core_search_docs_ad: "core_search_docs.words",
  core_search_docs_au: "core_search_docs.words",
  core_published_text_ai: "core_published_text.words",
  core_published_text_ad: "core_published_text.words",
  core_published_text_au: "core_published_text.words",
};

/**
 * What migrations added after the switch, which SQLite never had: each trigger function, view and
 * rule code, listed here so that nothing else slips in. Migration 1960 (stage 105): a stock
 * level kept by the ledger, and refused to anything else. Migration 2240 (stage 144): a date of
 * birth or the signing age moves the agreements revision, and nobody agrees for an adult. Migration
 * 2350 (stage 155): credit and gift cards, whose balance only their ledger moves. Migration 2330
 * (stage 153): how many records one person may hold. Migration 2300 (stage 150): a member's file,
 * whose limits, keys and place are held. Migration 2400 (stage 160): an amount waiting for a next
 * payment settles once. Migration 2390 (stage 159): a private chat keeps its two sides, and nothing
 * outside it is linked to its messages.
 * Migration 2570 (stage 177): a yes on a health question opens a check, and one is kept its time.
 * Migration 2580 (stage 178): the day a signature ends and an answer about photos are never changed.
 * Migration 2690 (stage 189): a reward with the payment provider is not taken back, and its plan waits.
 */
const ADDED = {
  functions: [
    "core_activity_direct",
    "core_activity_links_direct",
    "core_agreement_acceptance_end_fixed",
    "core_agreement_rev_birth_date",
    "core_agreement_rev_signing_age",
    "core_conversation_direct_fixed",
    "core_health_check_no_delete",
    "core_health_check_on_answer",
    "core_health_check_on_settle",
    "core_health_decision_fixed",
    "core_limit_guard_check",
    "core_member_file_ad",
    "core_member_file_fixed",
    "core_member_file_guard_check",
    "core_order_person_limits",
    "core_pending_charge_settles",
    "core_photo_consent_fixed",
    "core_reward_take_back",
    "core_stock_level_guard",
    "core_stock_level_move",
    "core_stored_value_balance",
    "core_stored_value_entry_apply",
    "core_stored_value_entry_fixed",
    "core_stored_value_kept",
    "core_subscription_change_free_time",
    "core_thing_share_check",
    "core_thing_time_shared",
  ],
  /** Triggers that share a function above: credit and its entries are both kept by one. */
  sharing: ["core_order_person_limits_again", "core_stored_value_entry_kept"],
  views: ["rec_person_location", "rec_proof_kind", "rec_stored_value", "rec_stored_value_entry"],
  codes: [
    "core_activity_direct",
    "core_agreement_link_not_open",
    "core_agreement_not_a_minor",
    "core_guardian_signing_not_open",
    "core_health_check_kept",
    "core_health_decision_fixed",
    "core_limit_at_once",
    "core_limit_in_day",
    "core_limit_in_row",
    "core_limit_in_week",
    "core_limit_overlap",
    "core_member_file_day_full",
    "core_member_file_fixed",
    "core_member_file_person_full",
    "core_order_person_each",
    "core_order_person_family",
    "core_order_person_others",
    "core_pending_charge_settled",
    "core_photo_consent_immutable",
    "core_reward_in_use",
    "core_stock_level_derived",
    "core_stock_place_short",
    "core_stored_value_fixed",
    "core_stored_value_given",
    "core_stored_value_kept",
    "core_stored_value_ledger",
    "core_stored_value_short",
    "core_thing_full",
  ],
};

const pool = testPool(2);
let db: CrmDb;
let drop: () => Promise<void>;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "triggers");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  await db.batch(baselineStatements().map((statement) => CompiledQuery.raw(statement)));
  // The migrations after the baseline, whose guards are tested here too (migration 1910).
  for (const migration of migrationFiles()) {
    await db.batch(migration.queries.map((statement) => CompiledQuery.raw(statement)));
  }
});

afterAll(async () => {
  await drop?.();
});

/** Runs the statements as one batch (one transaction). */
const run = (...statements: string[]) =>
  db.batch(statements.map((statement) => CompiledQuery.raw(statement)));
const rows = async <T>(query: string): Promise<T[]> =>
  (await db.query.executeQuery<T>(CompiledQuery.raw(query))).rows as T[];
const count = async (table: string): Promise<number> => {
  const [row] = await rows<{ n: string | number }>(`SELECT count(*) AS n FROM ${table}`);
  return Number(row?.n);
};
const raises = async (code: string, ...statements: string[]) => {
  await expect(run(...statements)).rejects.toThrow(new RegExp(`\\b${code}\\b`));
};

describe("the port is whole", () => {
  it("keeps the SQLite schema at the switch: 370 triggers and 36 views", () => {
    expect(sqlite.triggers.size).toBe(370);
    expect(sqlite.views.size).toBe(36);
  });

  it("has every SQLite trigger by name, its function by the same name, or what replaced it", async () => {
    const found = await rows<{ trigger: string; table: string; fn: string }>(`
      SELECT t.tgname AS trigger, c.relname AS table, p.proname AS fn
      FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid
      WHERE NOT t.tgisinternal AND c.relnamespace = current_schema()::regnamespace`);
    const generated = new Set(
      (
        await rows<{ name: string }>(`
          SELECT c.relname || '.' || a.attname AS name
          FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
          WHERE c.relnamespace = current_schema()::regnamespace AND a.attgenerated = 's'
            AND a.atttypid = 'tsvector'::regtype`)
      ).map((row) => row.name),
    );
    const byFunction = new Map(found.map((row) => [row.fn, row]));
    const wrong: string[] = [];
    for (const name of sqlite.triggers) {
      const row = byFunction.get(name);
      byFunction.delete(name);
      const replaced = REPLACED[name];
      if (replaced) {
        if (row) wrong.push(`${name}: ported, but listed as replaced`);
        if (!generated.has(replaced))
          wrong.push(`${name}: ${replaced} is not a generated tsvector`);
        continue;
      }
      if (!row) {
        wrong.push(`${name}: missing`);
        continue;
      }
      // The trigger's own name is the function's, or has the order prefix <table>_<nn>_.
      const prefixed = row.trigger.match(new RegExp(`^${row.table}_\\d\\d_(.+)$`));
      if (row.trigger !== name && !(prefixed?.[1] && name.endsWith(prefixed[1]))) {
        wrong.push(`${name}: its trigger is named ${row.trigger}`);
      }
    }
    expect(wrong).toEqual([]);
    expect([...byFunction.keys()].sort()).toEqual(ADDED.functions);
    const names = new Set(found.map((row) => row.trigger));
    expect(ADDED.sharing.filter((name) => !names.has(name))).toEqual([]);
    expect(Object.keys(REPLACED).every((name) => sqlite.triggers.has(name))).toBe(true);
    expect(found.length).toBe(
      sqlite.triggers.size -
        Object.keys(REPLACED).length +
        ADDED.functions.length +
        ADDED.sharing.length,
    );
  });

  it("has every SQLite view by name, and no other", async () => {
    const found = await rows<{ name: string }>(
      "SELECT viewname AS name FROM pg_views WHERE schemaname = current_schema()",
    );
    expect(found.map((row) => row.name).sort()).toEqual([...sqlite.views, ...ADDED.views].sort());
  });

  it("raises every rule code a SQLite trigger raises, and no other", async () => {
    const sqliteCodes = sqlite.codes;
    expect(sqliteCodes.size).toBe(175);
    const sources = await rows<{ src: string }>(
      "SELECT prosrc AS src FROM pg_proc WHERE pronamespace = current_schema()::regnamespace",
    );
    const portedCodes = new Set<string>();
    for (const { src } of sources) {
      for (const m of src.matchAll(/RAISE EXCEPTION '([^'%]+)'|format\('(\w+) %s'/g)) {
        portedCodes.add(m[1] ?? m[2] ?? "");
      }
    }
    expect([...sqliteCodes].filter((code) => !portedCodes.has(code)).sort()).toEqual([]);
    expect([...portedCodes].filter((code) => !sqliteCodes.has(code)).sort()).toEqual(ADDED.codes);
  });
});

describe("the write guards", () => {
  it("core_staff_guard, core_finance_guard and core_note_guard compare a count", async () => {
    for (const [table, code] of [
      ["core_staff_guard", "core_staff_changed"],
      ["core_finance_guard", "core_finance_changed"],
      ["core_note_guard", "core_note_changed"],
    ] as const) {
      await run(`INSERT INTO ${table} (expected, actual) VALUES (3, 3)`);
      expect(await count(table)).toBe(0);
      await raises(code, `INSERT INTO ${table} (expected, actual) VALUES (3, 4)`);
    }
  });

  it("core_client_guard refuses a clash", async () => {
    await run(
      "INSERT INTO core_client_guard (object_type, record_id, clashes) VALUES ('c', 'r', 0)",
    );
    expect(await count("core_client_guard")).toBe(0);
    await raises(
      "core_client_busy",
      "INSERT INTO core_client_guard (object_type, record_id, clashes) VALUES ('c', 'r', 1)",
    );
  });

  it("core_limit_guard refuses at the most, naming the limit, and keeps no row", async () => {
    const insert = (rule: string, others: number) =>
      `INSERT INTO core_limit_guard (object_type, record_id, rule, most, others) VALUES ('b', 'r', '${rule}', 2, ${others})`;
    for (const rule of ["overlap", "in_row", "in_day", "in_week", "at_once"]) {
      await run(insert(rule, 1));
      await raises(`core_limit_${rule}`, insert(rule, 2));
    }
    expect(await count("core_limit_guard")).toBe(0);
  });

  it("core_record_file_guard raises each rule's code", async () => {
    await run("INSERT INTO core_record_file_guard (rule, ok) VALUES ('cap', true)");
    expect(await count("core_record_file_guard")).toBe(0);
    for (const [rule, code] of [
      ["cap", "core_file_cap"],
      ["note", "core_file_note_full"],
      ["attach", "core_file_changed"],
      ["staged", "core_file_staged_full"],
    ] as const) {
      await raises(code, `INSERT INTO core_record_file_guard (rule, ok) VALUES ('${rule}', false)`);
    }
  });

  it("a record's file stays with it: only its object's and field's names change (migration 1910)", async () => {
    await run(`INSERT INTO core_record_file (id, uploaded_by, key, name, type, bytes, sha256,
        created_at, object_type, record_id, field, attached_at)
      VALUES ('fil_t1', 'user_t', 'files/fil_t1', 'a.jpg', 'image/jpeg', 3, repeat('a', 64), now(),
        'x.shot', 'r1', 'picture', now())`);
    await run(
      "UPDATE core_record_file SET object_type = 'x.snap', field = 'image' WHERE id = 'fil_t1'",
    );
    for (const change of ["record_id = 'r2'", "note_id = 'act_1'", "name = 'b.jpg'"]) {
      await raises(
        "core_record_file_fixed",
        `UPDATE core_record_file SET ${change} WHERE id = 'fil_t1'`,
      );
    }
    // A file belongs to a note or a record, never both, and is attached when it belongs to one.
    await expect(
      run(`INSERT INTO core_record_file (id, uploaded_by, key, name, type, bytes, sha256,
          created_at, object_type, record_id, field)
        VALUES ('fil_t2', 'user_t', 'files/fil_t2', 'a.jpg', 'image/jpeg', 3, repeat('a', 64), now(),
          'x.shot', 'r3', 'picture')`),
    ).rejects.toThrow(/core_record_file_owner/);
  });

  it("a member's file keeps what it is, and both its sizes go with it (migration 2300)", async () => {
    await run("INSERT INTO core_member_file_guard (rule, ok) VALUES ('cap', true)");
    for (const [rule, code] of [
      ["cap", "core_file_cap"],
      ["day", "core_member_file_day_full"],
      ["person", "core_member_file_person_full"],
      ["attach", "core_file_changed"],
      ["waiting", "core_file_staged_full"],
    ] as const) {
      await raises(code, `INSERT INTO core_member_file_guard (rule, ok) VALUES ('${rule}', false)`);
    }
    const insert = (id: string, values: string) =>
      `INSERT INTO core_member_file (id, use, person_id, customer_id, user_id, type, key, bytes,
        width, height, small_key, created_at) VALUES ('${id}', ${values}, now())`;
    await run(
      insert("mfl_t1", "'shared', 'per_1', 'cus_1', NULL, 'image/jpeg', 'm/1', 3, 1, 1, 'm/1s'"),
      "UPDATE core_member_file SET object_type = 'x.post', record_id = 'r1', field = 'photo', attached_at = now() WHERE id = 'mfl_t1'",
      "UPDATE core_member_file SET object_type = 'x.note', hidden_at = now() WHERE id = 'mfl_t1'",
    );
    for (const change of ["use = 'private'", "record_id = 'r2'", "key = 'm/2'"]) {
      await raises(
        "core_member_file_fixed",
        `UPDATE core_member_file SET ${change} WHERE id = 'mfl_t1'`,
      );
    }
    // A shared PDF, a private file of nobody's, a file two accounts sent.
    for (const [values, check] of [
      ["'shared', 'per_1', 'cus_1', NULL, 'application/pdf', 'm/3', 3, NULL, NULL, NULL", "sizes"],
      ["'private', NULL, NULL, 'usr_1', 'application/pdf', 'm/3', 3, NULL, NULL, NULL", "person"],
      ["'shared', 'per_1', 'cus_1', 'usr_1', 'image/jpeg', 'm/3', 3, 1, 1, 'm/3s'", "sender"],
    ] as const) {
      await expect(run(insert("mfl_t3", values))).rejects.toThrow(`core_member_file_${check}`);
    }
    await run("DELETE FROM core_member_file WHERE id = 'mfl_t1'");
    const queued = await rows<{ key: string }>(
      "SELECT key FROM core_blob_deletion WHERE key LIKE 'm/%' ORDER BY key",
    );
    expect(queued.map((row) => row.key)).toEqual(["m/1", "m/1s"]);
  });

  it("core_recurrence_guard compares an occurrence's version and a series' sum", async () => {
    await run(`INSERT INTO core_recurrence_occurrence (series_object, series_id, local_date,
        object_type, record_id, created_at, version)
      VALUES ('series', 's1', '2026-01-05', 'class', 'o1', now(), 2),
        ('series', 's1', '2026-01-12', 'class', 'o2', now(), 1)`);
    await run(
      `INSERT INTO core_recurrence_guard (kind, object_type, record_id, expected)
        VALUES ('occurrence', 'class', 'o1', 2)`,
      `INSERT INTO core_recurrence_guard (kind, object_type, record_id, from_date, expected)
        VALUES ('occurrences', 'series', 's1', '2026-01-06', 1)`,
    );
    expect(await count("core_recurrence_guard")).toBe(0);
    await raises(
      "core_recurrence_stale",
      `INSERT INTO core_recurrence_guard (kind, object_type, record_id, expected)
        VALUES ('occurrence', 'class', 'gone', 0)`,
    );
    await raises(
      "core_recurrence_stale",
      `INSERT INTO core_recurrence_guard (kind, object_type, record_id, from_date, expected)
        VALUES ('occurrences', 'series', 's1', '2026-01-01', 1)`,
    );
  });

  it("core_person_link_guard and core_birthday_guard read the people", async () => {
    await run(
      `INSERT INTO core_person (id, display_name, birth_day, birth_month, created_at, updated_at)
        VALUES ('g1', 'Guardian', 4, 7, now(), now()), ('k1', 'Child', NULL, NULL, now(), now())`,
      `INSERT INTO core_person_link (id, guardian_id, dependant_id, created_by, created_at)
        VALUES ('l1', 'g1', 'k1', 'u1', now())`,
    );
    await run(
      "INSERT INTO core_person_link_guard (guardian_id, dependant_id) VALUES ('g1', 'k1')",
      "INSERT INTO core_birthday_guard (person_id, birth_day, birth_month) VALUES ('g1', 4, 7)",
      "INSERT INTO core_birthday_guard (person_id, birth_day, birth_month) VALUES ('k1', NULL, NULL)",
    );
    expect(await count("core_person_link_guard")).toBe(0);
    expect(await count("core_birthday_guard")).toBe(0);
    await raises(
      "core_birthday_changed",
      "INSERT INTO core_birthday_guard (person_id, birth_day, birth_month) VALUES ('g1', 5, 7)",
    );
    await run("UPDATE core_person SET deleted_at = now() WHERE id = 'k1'");
    await raises(
      "core_person_link_not_live",
      "INSERT INTO core_person_link_guard (guardian_id, dependant_id) VALUES ('g1', 'k1')",
    );
  });

  it("core_device_guard holds while the device's credential is current", async () => {
    await run(
      `INSERT INTO core_device (id, name, use, enrolled_by, enrolled_at, enrol_code_hash,
          enrol_expires_at)
        VALUES ('dv1', 'Front desk', 'signing', 'u1', now(), '0000000000000000000000000000000000000000000000000000000000000000', now() + interval '1 day')`,
      `UPDATE core_device SET claimed_at = now(), credential_hash = '1111111111111111111111111111111111111111111111111111111111111111', enrol_code_hash = NULL
        WHERE id = 'dv1'`,
    );
    await run(
      "INSERT INTO core_device_guard (device_id, credential_hash) VALUES ('dv1', '1111111111111111111111111111111111111111111111111111111111111111')",
    );
    expect(await count("core_device_guard")).toBe(0);
    await raises(
      "core_device_claim_lost",
      "INSERT INTO core_device_guard (device_id, credential_hash) VALUES ('dv1', '0000000000000000000000000000000000000000000000000000000000000000')",
    );
  });

  it("core_agreement_desk_guard refuses a session that is not claimed by the device", async () => {
    await raises(
      "core_agreement_desk_claim_lost",
      "INSERT INTO core_agreement_desk_guard (session_id, device_id) VALUES ('none', 'dv1')",
    );
  });

  it("core_record_accept_guard refuses an acceptance that is gone", async () => {
    await raises(
      "core_record_changed",
      "INSERT INTO core_record_accept_guard (acceptance_id) VALUES ('none')",
    );
  });

  it("core_load_guard holds while the outside copy's version has not moved", async () => {
    const [row] = await rows<{ version: string }>("SELECT version FROM core_outside_version");
    expect(row?.version).toBe("|0:|0:|0::0|0::0|0:");
    await run(`INSERT INTO core_load_guard (expected) VALUES ('${row?.version}')`);
    expect(await count("core_load_guard")).toBe(0);
    await raises(
      "core_outside_stale",
      `INSERT INTO core_outside_unlinked (kind, hash, unlinked_by, unlinked_at)
        VALUES ('person', 'h1', 'u1', now())`,
      `INSERT INTO core_load_guard (expected) VALUES ('${row?.version}')`,
    );
  });
});

describe("a sample of each area's rules", () => {
  it("capacity: a full record refuses with its numbers as JSON, as the host parses them", async () => {
    await run(`INSERT INTO core_capacity (object_type, record_id, places, held, taken, updated_at)
      VALUES ('class', 'full1', 2, 0, 1, now())`);
    const refused = run("UPDATE core_capacity SET taken = 3 WHERE record_id = 'full1'");
    await expect(refused).rejects.toThrow(/^core_capacity_refused \{/);
    const message = await refused.then(
      () => "",
      (error: Error) => error.message,
    );
    expect(JSON.parse(message.slice("core_capacity_refused ".length))).toEqual({
      object: "class",
      record: "full1",
      places: 2,
      held: 0,
      taken: 1,
      asked: 2,
      available: 1,
    });
  });

  it("claims: an allowance with no uses left refuses with JSON", async () => {
    await run(`INSERT INTO core_allowance (object_type, record_id, uses, per, zone, live, updated_at)
      VALUES ('pass', 'p1', 1, 'month', 'UTC', true, now())`);
    await run(`INSERT INTO core_allowance_period (object_type, record_id, period, per, zone,
        starts_at, ends_at, uses, used, updated_at)
      VALUES ('pass', 'p1', '2026-01', 'month', 'UTC', now(), now() + interval '1 month', 1, 1, now())`);
    await expect(
      run("UPDATE core_allowance_period SET used = 2 WHERE record_id = 'p1'"),
    ).rejects.toThrow(/^core_allowance_refused \{"reason" : "no_uses_left"/);
  });

  it("rostering: time is refused in a locked pay period, and an overlap after it", async () => {
    await run(`INSERT INTO core_pay_period (id, start_date, end_date, zone, starts, ends, version,
        state, locked_by, locked_at)
      VALUES ('pp1', '2026-01-01', '2026-01-07', 'UTC', 1000, 2000, 1, 'locking', 'u1', now())`);
    await raises(
      "core_pay_period_overlap",
      `INSERT INTO core_pay_period (id, start_date, end_date, zone, starts, ends, version,
        state, locked_by, locked_at)
      VALUES ('pp2', '2026-01-05', '2026-01-09', 'UTC', 1500, 2500, 1, 'locking', 'u1', now())`,
    );
    const entry = (id: string, starts: number, ends: number) =>
      `INSERT INTO core_time_entry (id, account_id, starts, ends, zone, local_date, how, state,
        made_by, created_at, updated_at)
      VALUES ('${id}', 'a1', ${starts}, ${ends}, 'UTC', '2026-01-02', 'entered', 'waiting', 'a1',
        now(), now())`;
    // In the locked period, and overlapping nothing: the pay lock's code.
    await raises("core_pay_period_locked", entry("t1", 1100, 1200));
    // Outside it: stored; then one overlapping it: the overlap's code.
    await run(entry("t2", 3000, 4000));
    await raises("core_time_overlap", entry("t3", 3500, 4500));
    // In the locked period and overlapping: the pay lock first, as on SQLite (prefix 10 before 11).
    await run(entry("t4", 2000, 2500));
    await raises("core_pay_period_locked", entry("t5", 1900, 2100));
  });

  it("money: document counters are never inserted by the host", async () => {
    await raises(
      "core_document_counter_back",
      "INSERT INTO core_document_counter (series, prefix, next_number) VALUES ('quote', 'Q', 1)",
    );
  });

  it("money: finance months close in order", async () => {
    const close = (id: string, month: string, starts: number) =>
      `INSERT INTO core_finance_period (id, month, start_date, end_date, zone, starts, ends, version,
        state, closed_by, closed_at, entry_count, line_count, row_count)
      VALUES ('${id}', '${month}', '${month}-01', '${month}-28', 'UTC', ${starts}, ${starts + 100}, 1,
        'closing', 'u1', now(), 0, 0, 0)`;
    await run(close("f1", "2026-01", 0));
    await raises("core_finance_period_held", close("f1b", "2026-01", 0));
    // March before February is closed.
    await raises("core_finance_period_order", close("f3", "2026-03", 1000));
  });

  it("agreements: a guardian link moves the agreements revision the write guard reads", async () => {
    const [before] = await rows<{ rev: string | null }>(
      "SELECT (SELECT rev FROM core_agreement_rev WHERE id = 1) AS rev",
    );
    await run(
      `INSERT INTO core_person (id, display_name, created_at, updated_at)
        VALUES ('g2', 'Guardian', now(), now()), ('k2', 'Child', now(), now())`,
      `INSERT INTO core_person_link (id, guardian_id, dependant_id, created_by, created_at)
        VALUES ('l2', 'g2', 'k2', 'u1', now())`,
    );
    await raises(
      "core_person_link_reverse",
      `INSERT INTO core_person_link (id, guardian_id, dependant_id, created_by, created_at)
        VALUES ('l3', 'k2', 'g2', 'u1', now())`,
    );
    const [after] = await rows<{ rev: string | null }>(
      "SELECT (SELECT rev FROM core_agreement_rev WHERE id = 1) AS rev",
    );
    // The row is a seed (seeds.sql), so the guard has a revision to move.
    expect(before?.rev).not.toBeNull();
    expect(Number(after?.rev)).toBe(Number(before?.rev) + 1);
  });

  it("devices: a screen stays a screen, and a pairing makes its device once", async () => {
    const device = (id: string, use: string) =>
      `INSERT INTO core_device (id, name, use, enrolled_by, enrolled_at, enrol_code_hash,
          enrol_expires_at)
        VALUES ('${id}', 'TV', '${use}', 'u1', now(), '2222222222222222222222222222222222222222222222222222222222222222', now() + interval '1 day')`;
    await run(device("tv1", "screen"), device("dv2", "signing"));
    await raises("core_device_fixed", "UPDATE core_device SET use = 'signing' WHERE id = 'tv1'");
    await raises("core_device_fixed", "UPDATE core_device SET use = 'screen' WHERE id = 'dv2'");
    await run(`INSERT INTO core_screen_pairing (id, code_hash, secret_hash, created_at, expires_at)
      VALUES ('sp1', '3333333333333333333333333333333333333333333333333333333333333333', '4444444444444444444444444444444444444444444444444444444444444444', now(), now() + interval '10 minutes')`);
    await run(
      "UPDATE core_screen_pairing SET device_id = 'tv1', paired_by = 'u1', paired_at = now() WHERE id = 'sp1'",
    );
    await raises(
      "core_screen_pairing_used",
      "UPDATE core_screen_pairing SET device_id = 'dv2' WHERE id = 'sp1'",
    );
  });

  it("shared things: places are counted at each moment, and never beside a claim on the whole", async () => {
    // Offsets are hours from one moment, read once: a statement that took its own now() could start
    // a second later than the one before, and spans that only touch would overlap. The moment is
    // the present, so none of it is history yet.
    const present = Math.floor(Date.now() / 1000);
    const at = (hours: number) => present + hours * 3600;
    const share = (id: string, from: number, to: number, people: number, thing = "r1") =>
      `INSERT INTO core_thing_share (object_type, record_id, thing_object, thing_record, starts, ends, people, places)
        VALUES ('b', '${id}', 'room', '${thing}', ${at(from)}, ${at(to)}, ${people}, 4)`;
    const whole = (id: string, from: number, to: number, thing = "r1") =>
      `INSERT INTO core_thing_time (object_type, record_id, thing_object, thing_record, starts, ends)
        VALUES ('k', '${id}', 'room', '${thing}', ${at(from)}, ${at(to)})`;
    await run(share("a", 10, 12, 2), share("b", 11, 13, 1), share("c", 12, 14, 3));
    // Two from 10 and one from 11 to 13: one place is left from 11 to 12, none from 12 to 13.
    await raises("core_thing_full", share("d", 11, 12, 2));
    await raises("core_thing_full", share("d", 9, 15, 1));
    await run(share("d", 11, 12, 1), share("d2", 9, 11, 2), share("d3", 13, 14, 1));
    await raises(
      "core_thing_full",
      "UPDATE core_thing_share SET people = 3 WHERE record_id = 'd2'",
    );
    await run("UPDATE core_thing_share SET people = 1 WHERE record_id = 'd2'");
    await raises("core_thing_double_booked", whole("k", 13.5, 15));
    await run(whole("k", 14, 15), whole("other", 10, 14, "r2"));
    await raises("core_thing_double_booked", share("e", 14.5, 16, 1));
    await raises("core_thing_double_booked", share("e", 9, 10.5, 1, "r2"));
    await run(share("e", 15, 16, 4));
    // What has ended refuses nothing.
    await run(share("p", -3, -1, 4), share("p2", -3, -1, 4), whole("pk", -3, -1));
  });

  it("audit: entries are append-only but for a redaction's erasing", async () => {
    await run(`INSERT INTO core_audit (id, at, operation, risk, actor, origin, input, gate_decision, outcome)
      VALUES ('a1', now(), 'person.update', 'write', 'user', '{}', '{}', 'auto', 'ok')`);
    await run(`INSERT INTO core_audit_changes (audit_id, object_type, record_id, action, diff, at)
      VALUES ('a1', 'person', 'p1', 'update', '{"name": {"before": "A", "after": "B"}}', now())`);
    const [change] = await rows<{ id: string }>("SELECT id FROM core_audit_changes");
    await raises(
      "core_audit_changes is append-only",
      `UPDATE core_audit_changes SET diff = '{}' WHERE id = ${change?.id}`,
    );
    await raises("core_audit_changes is append-only", "DELETE FROM core_audit_changes");
    await run(`INSERT INTO core_audit_redactions (change_id, object_type, record_id, operation, at)
      VALUES (${change?.id}, 'person', 'p1', 'person.erase', now())`);
    const [erased] = await rows<{ diff: unknown }>("SELECT diff FROM core_audit_changes");
    expect(erased?.diff).toEqual({ name: { before: "[erased]", after: "[erased]" } });
  });
});
