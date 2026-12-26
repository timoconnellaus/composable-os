// Migration 2430 (ADRs 2230 to 2234) over a business's rows written before it: a parent linked to a
// child, to someone who turns 18 later and to someone staff linked as an adult. What they agreed to
// does not change, and a link gives nothing from the dependant's 18th birthday unless they keep it.
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements, migrationFiles } from "../testing/postgres-baseline.ts";

const NAME = "2430_parents_and_children.sql";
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
const born = (id: string, date: string) =>
  `INSERT INTO core_person_birth_date (person_id, birth_date, given_by, set_at)
   VALUES ('${id}', '${date}', 'staff', '${AT}')`;
const accept = (id: string, who: string, signing: string | null, at: string) =>
  `INSERT INTO core_agreement_acceptance
     (id, document_id, version_id, shown_hash, person_id, by, agent_person_id, how, typed_name,
      channel, accepted_at${signing ? ", signing_id" : ""})
   VALUES ('${id}', 'd1', 'v1', '${HASH}', '${who}', 'guardian', ${signing ? "NULL" : "'parent'"},
     'typed', 'N', '${signing ? "link" : "web"}', '${at}'${signing ? `, '${signing}'` : ""})`;
const signing = (id: string, who: string, at: string) =>
  `INSERT INTO core_guardian_signing
     (id, person_id, by, state, signer_name, relationship, statement, signed_at, created_at)
   VALUES ('${id}', '${who}', 'link', 'signed', 'N', 'Mother', 'I agree', '${at}', '${AT}')`;
const guard = (dependant: string) =>
  `INSERT INTO core_person_link_guard (guardian_id, dependant_id) VALUES ('parent', '${dependant}')`;
const ACCEPTANCES = "SELECT * FROM core_agreement_acceptance ORDER BY id";

beforeAll(async () => {
  const fresh = await freshSchema(pool, "family");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  await run(baselineStatements());
  for (const migration of migrationFiles().filter((file) => file.name < NAME)) {
    await run(migration.queries);
  }
  await run([
    ...["parent", "child", "teen", "adult", "undated", "alone"].map(person),
    // The adult was 18 already when staff linked them.
    born("child", "2017-03-01"),
    born("teen", `${new Date().getUTCFullYear() - 17}-01-01`),
    born("adult", "1990-01-01"),
    ...["child", "teen", "adult", "undated"].map(
      (id) => `INSERT INTO core_person_link (id, guardian_id, dependant_id, created_by, created_at)
        VALUES ('l-${id}', 'parent', '${id}', 'usr_1', '${AT}')`,
    ),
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
    accept("a-child", "child", null, AT),
  ]);
  before = await rows(ACCEPTANCES);
  await run(migrationFiles().find((file) => file.name === NAME)?.queries ?? []);
}, 60_000);

afterAll(async () => {
  await drop?.();
});

describe("parents and children over a business's rows", () => {
  it("leaves every acceptance as it was", async () => {
    const now = await rows(ACCEPTANCES);
    expect(now.map(({ signing_id, ...rest }) => rest)).toEqual(before);
    expect(now.every((row) => row.signing_id === null)).toBe(true);
  });

  it("keeps a link staff made with an adult, and no other", async () => {
    expect(await rows("SELECT id FROM core_person_link WHERE kept_at IS NOT NULL")).toEqual([
      { id: "l-adult" },
    ]);
    await run(["child", "adult", "undated"].map(guard));
  });

  it("ends what a link gives on the 18th birthday, on the business's day, with no write", async () => {
    const year = new Date().getUTCFullYear() + 1;
    await run([
      `INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', '"Australia/Sydney"', '${AT}')
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    ]);
    const open = (at: string, kept = "NULL") =>
      one(`core_person_link_open('teen', ${kept}, '${at}')`);
    // Midnight in Sydney on 1 January is 13:00 UTC the day before.
    expect(await open(`${year - 1}-12-31T12:59:59Z`)).toBe(true);
    expect(await open(`${year - 1}-12-31T13:00:00Z`)).toBe(false);
    expect(await open(`${year}-06-01T00:00:00Z`, `'${AT}'`)).toBe(true);
    // The parent's write over a link that has stopped giving anything is refused by the database.
    await run([
      "UPDATE core_person_birth_date SET birth_date = '2000-01-01' WHERE person_id = 'teen'",
    ]);
    await expect(run([guard("teen")])).rejects.toThrow("core_person_link_not_live");
    await run([`UPDATE core_person_link SET kept_at = '${AT}' WHERE id = 'l-teen'`, guard("teen")]);
  });

  it("takes a parent's agreement from a link only with the signing it came with", async () => {
    const at = "2026-06-02T00:00:00.000Z";
    await expect(run([accept("b-none", "alone", "s-none", at)])).rejects.toThrow(
      "core_guardian_signing_not_open",
    );
    await run([born("alone", "2015-01-01"), signing("s1", "alone", at)]);
    // Another child, or another moment, is not that signing's.
    await expect(run([accept("b-other", "child", "s1", at)])).rejects.toThrow(
      "core_guardian_signing_not_open",
    );
    await expect(
      run([accept("b-later", "alone", "s1", "2026-06-03T00:00:00.000Z")]),
    ).rejects.toThrow("core_guardian_signing_not_open");
    await run([accept("b-own", "alone", "s1", at)]);
    await expect(run([signing("s2", "alone", at)])).rejects.toThrow();
  });

  it("goes with the child", async () => {
    await run([
      person("gone"),
      `INSERT INTO core_family_request (id, guardian_id, kind, person_id, state, created_at)
       VALUES ('r1', 'parent', 'add', 'gone', 'done', '${AT}')`,
      signing("s3", "gone", AT),
      `INSERT INTO core_family_mail
         (id, what, child_id, subject_id, to_address, state, send_key, created_at)
       VALUES ('m1', 'added', 'gone', 'r1', 'parent@example.com', 'queued', 'k1', '${AT}')`,
      "DELETE FROM core_person WHERE id = 'gone'",
    ]);
    expect(await rows("SELECT id FROM core_family_request")).toEqual([]);
    expect(await rows("SELECT id FROM core_family_mail")).toEqual([]);
    expect(await rows("SELECT id FROM core_guardian_signing WHERE id = 's3'")).toEqual([]);
  });
});
