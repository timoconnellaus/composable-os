// Migration 2240 (ADR 2040) over a business's rows written before it: people, a parent and a child
// linked, one staff marked, and what each agreed to. The migration changes who a minor is in two of
// the agreements' triggers; every row there stays as it was, a business that holds no date of birth
// is answered as before, and a date held decides by the business's own day.
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements, migrationFiles } from "../testing/postgres-baseline.ts";

const NAME = "2240_date_of_birth.sql";
const AT = "2026-06-01T00:00:00.000Z";
const HASH = "a".repeat(64);

const pool = testPool(2);
let db: CrmDb;
let drop: () => Promise<void>;
let before: Record<string, unknown>[];

const run = (statements: readonly string[]) =>
  db.batch(statements.map((statement) => CompiledQuery.raw(statement)));
const rows = async (query: string): Promise<Record<string, unknown>[]> =>
  (await db.query.executeQuery<Record<string, unknown>>(CompiledQuery.raw(query))).rows;
const one = async (expression: string) =>
  (await rows(`SELECT ${expression} AS value`))[0]?.value ?? null;

const person = (id: string) =>
  `INSERT INTO core_person (id, display_name, created_at, updated_at) VALUES ('${id}', '${id}', '${AT}', '${AT}')`;
const accept = (id: string, who: string, by: string, agent?: string, at = AT) =>
  `INSERT INTO core_agreement_acceptance
     (id, document_id, version_id, shown_hash, person_id, by, agent_person_id, how, typed_name,
      channel, accepted_at, signed_on, recorded_by)
   VALUES ('${id}', 'd1', 'v1', '${HASH}', '${who}', '${by}', ${agent ? `'${agent}'` : "NULL"},
     '${by === "paper" ? "paper" : "typed"}', 'N', '${by === "paper" ? "paper" : "web"}', '${at}',
     ${by === "paper" ? "'2026-05-01', 'usr_1'" : "NULL, NULL"})`;
const born = (id: string, date: string) =>
  `INSERT INTO core_person_birth_date (person_id, birth_date, given_by, set_at)
   VALUES ('${id}', '${date}', 'staff', '${AT}')`;
const setting = (key: string, value: string) =>
  `INSERT INTO core_settings (key, value, updated_at) VALUES ('${key}', '${value}', '${AT}')
   ON CONFLICT (key) DO UPDATE SET value = excluded.value`;
const revision = () => one("(SELECT rev FROM core_agreement_rev WHERE id = 1)") as Promise<number>;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "born");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  await run(baselineStatements());
  for (const migration of migrationFiles().filter((file) => file.name < NAME)) {
    await run(migration.queries);
  }
  const people = Array.from({ length: 300 }, (_, i) => `m${i}`);
  await run([
    ...["parent", "child", "grown", "marked", "adult", ...people].map(person),
    ...["child", "grown"].map(
      (id) => `INSERT INTO core_person_link (id, guardian_id, dependant_id, created_by, created_at)
        VALUES ('l-${id}', 'parent', '${id}', 'usr_1', '${AT}')`,
    ),
    `INSERT INTO core_agreement_minor (person_id, set_by, set_at) VALUES ('marked', 'usr_1', '${AT}')`,
    `INSERT INTO core_agreement_document
       (id, kind, draft_title, draft_body, draft_tick_label, draft_rev, draft_updated_at,
        draft_updated_by, created_at, created_by)
     VALUES ('d1', 'waiver', 'Waiver', '{"type":"doc"}', 'I agree', 0, '${AT}', 'usr_1', '${AT}', 'usr_1')`,
    `INSERT INTO core_agreement_version
       (id, document_id, number, title, body, tick_label, how, who, for_whom, change,
        effective_from, published_at, published_by, draft_rev, hash)
     VALUES ('v1', 'd1', 1, 'Waiver', '{"type":"doc"}', 'I agree', 'typed', 'participant',
       'everyone', 'first', '${AT}', '${AT}', 'usr_1', 0, '${HASH}')`,
    "UPDATE core_agreement_document SET state = 'live', current_version_id = 'v1' WHERE id = 'd1'",
    accept("a-adult", "adult", "self"),
    accept("a-child", "child", "guardian", "parent"),
    accept("a-grown", "grown", "guardian", "parent"),
    accept("a-marked", "marked", "paper"),
    ...people.map((id) => accept(`a-${id}`, id, "self")),
  ]);
  before = await rows("SELECT * FROM core_agreement_acceptance ORDER BY id");
  await run(migrationFiles().find((file) => file.name === NAME)?.queries ?? []);
}, 60_000);

afterAll(async () => {
  await drop?.();
});

describe("the date of birth over a business's rows", () => {
  it("leaves every acceptance as it was", async () => {
    expect(before).toHaveLength(304);
    expect(await rows("SELECT * FROM core_agreement_acceptance ORDER BY id")).toEqual(before);
  });

  it("answers as it did while no date is held", async () => {
    await run([
      accept("b-adult", "adult", "self"),
      accept("b-child", "child", "guardian", "parent"),
    ]);
    await expect(run([accept("b-own", "child", "self")])).rejects.toThrow(
      "core_agreement_minor_self",
    );
    await expect(run([accept("b-mark", "marked", "self")])).rejects.toThrow(
      "core_agreement_minor_self",
    );
    await expect(run([accept("b-by", "adult", "guardian", "child")])).rejects.toThrow(
      "core_agreement_minor_self",
    );
    await expect(run([accept("b-no", "adult", "guardian", "parent")])).rejects.toThrow(
      "core_person_link_not_live",
    );
  });

  it("works out an age on a day, with 29 February kept on 1 March in other years", async () => {
    const age = (birth: string, day: string) => one(`core_age_on(DATE '${birth}', DATE '${day}')`);
    expect(await age("2010-06-02", "2026-06-01")).toBe(15);
    expect(await age("2010-06-02", "2026-06-02")).toBe(16);
    expect(await age("2008-02-29", "2026-02-28")).toBe(17);
    expect(await age("2008-02-29", "2026-03-01")).toBe(18);
    expect(await age("2008-02-29", "2028-02-29")).toBe(20);
    expect(await age("2026-06-01", "2026-06-01")).toBe(0);
  });

  it("stops a linked child being one on their birthday, on the business's day, with no write", async () => {
    await run([born("grown", "2008-07-10"), setting("org_timezone", '"Australia/Sydney"')]);
    const child = (at: string) => one(`core_person_child('grown', '${at}')`);
    // Midnight in Sydney on 10 July is 14:00 UTC on 9 July.
    expect(await child("2026-07-09T13:59:59Z")).toBe(true);
    expect(await child("2026-07-09T14:00:00Z")).toBe(false);
    await expect(
      run([accept("c-early", "grown", "self", undefined, "2026-07-09T13:00:00Z")]),
    ).rejects.toThrow("core_agreement_minor_self");
    await run([accept("c-own", "grown", "self", undefined, "2026-07-09T15:00:00Z")]);
    // Their parent no longer agrees for them.
    await expect(
      run([accept("c-parent", "grown", "guardian", "parent", "2026-07-09T15:00:00Z")]),
    ).rejects.toThrow("core_agreement_not_a_minor");
    // Staff may still mark them, and then a parent does.
    await run([
      `INSERT INTO core_agreement_minor (person_id, set_by, set_at) VALUES ('grown', 'usr_1', '${AT}')`,
      accept("c-marked", "grown", "guardian", "parent", "2026-07-09T15:00:00Z"),
      "DELETE FROM core_agreement_minor WHERE person_id = 'grown'",
    ]);
  });

  it("makes a child of someone under the age with no parent linked", async () => {
    await run([born("adult", "2010-01-01")]);
    await expect(run([accept("d-own", "adult", "self")])).rejects.toThrow(
      "core_agreement_minor_self",
    );
    // At 16 the same person agrees for themselves.
    await run([setting("age_signing", "16"), accept("d-16", "adult", "self")]);
    await run(["DELETE FROM core_settings WHERE key = 'age_signing'"]);
  });

  it("reads the day as UTC when the zone kept is not one", async () => {
    await run([setting("org_timezone", '"Mars/Olympus"')]);
    expect(await one("core_business_day('2026-07-09T15:00:00Z')::text")).toBe("2026-07-09");
  });

  it("moves the agreements revision when a date or the signing age changes", async () => {
    const moved = async (statement: string) => {
      const was = await revision();
      await run([statement]);
      return (await revision()) - was;
    };
    expect(await moved(born("m1", "1990-01-01"))).toBe(1);
    expect(
      await moved(
        "UPDATE core_person_birth_date SET birth_date = '1991-01-01' WHERE person_id = 'm1'",
      ),
    ).toBe(1);
    expect(await moved("DELETE FROM core_person_birth_date WHERE person_id = 'm1'")).toBe(1);
    expect(await moved(setting("age_signing", "16"))).toBe(1);
    expect(await moved(setting("age_signing", "16"))).toBe(0);
    expect(await moved("DELETE FROM core_settings WHERE key = 'age_signing'")).toBe(1);
    expect(await moved(setting("org_name", '"Kestrel Lane Gym"'))).toBe(0);
  });

  it("goes with the person, and is in no view", async () => {
    await run([born("m2", "1990-01-01"), "DELETE FROM core_person WHERE id = 'm2'"]);
    expect(await rows("SELECT 1 FROM core_person_birth_date WHERE person_id = 'm2'")).toEqual([]);
    expect(
      await rows(
        `SELECT table_name FROM information_schema.view_column_usage
         WHERE table_name = 'core_person_birth_date' AND table_schema = current_schema()`,
      ),
    ).toEqual([]);
  });
});
