// Migration 2100 (ADR 1940) over rows written before it: a client's schema as it stood, with notes
// at `coaches`, kinds that name the level and an ask made to the `gym`, then the migration on its
// own. Only the stored word changes, and the old words are refused after it.
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements, migrationFiles } from "../testing/postgres-baseline.ts";

const NAME = "2100_neutral_stored_words.sql";
const AT = "2026-12-01T00:00:00.000Z";

const pool = testPool(2);
let db: CrmDb;
let drop: () => Promise<void>;

const run = (statements: readonly string[]) =>
  db.batch(statements.map((statement) => CompiledQuery.raw(statement)));
const rows = async (query: string): Promise<Record<string, unknown>[]> =>
  (await db.query.executeQuery<Record<string, unknown>>(CompiledQuery.raw(query))).rows;

const note = (id: string, level: string, kind: string, evidence = false) =>
  `INSERT INTO core_activity (id, type, subject, occurred_at, created_at, updated_at, level, kind_id, evidence)
   VALUES ('${id}', 'note', '${id}', '${AT}', '${AT}', '${AT}', '${level}', '${kind}', ${evidence})`;
const kind = (id: string, usual: string, lowest: string) =>
  `INSERT INTO core_note_kind (id, name, default_level, lowest_level, created_at, updated_at)
   VALUES ('${id}', '${id}', '${usual}', '${lowest}', '${AT}', '${AT}')`;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "words");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  await run(baselineStatements());
  const before = migrationFiles().filter((migration) => migration.name < NAME);
  for (const migration of before) await run(migration.queries);
  await run([
    `INSERT INTO core_person (id, display_name, created_at, updated_at) VALUES ('p1', 'Sam', '${AT}', '${AT}')`,
    kind("k-injury", "coaches", "coaches"),
    kind("k-mixed", "coaches", "staff"),
    kind("k-private", "sensitive", "coaches"),
    // Written, then its kind's lowest level raised: the note stays below it (ADR 0833).
    kind("k-raised", "coaches", "coaches"),
    note("n-raised", "coaches", "k-raised"),
    "UPDATE core_note_kind SET default_level = 'sensitive', lowest_level = 'sensitive' WHERE id = 'k-raised'",
    note("n-coaches", "coaches", "k-injury"),
    note("n-record", "coaches", "k-injury", true),
    note("n-staff", "staff", "k-mixed"),
    note("n-private", "sensitive", "k-private"),
    `UPDATE core_activity SET deleted_at = '${AT}' WHERE id = 'n-record'`,
    `INSERT INTO core_agreement_ask (id, person_id, kind, asked_at, checked_at)
     VALUES ('a1', 'p1', 'gym', '${AT}', '${AT}'), ('a2', 'p1', 'guardian', '${AT}', '${AT}')`,
  ]);
  const migration = migrationFiles().find((file) => file.name === NAME);
  await run(migration?.queries ?? []);
});

afterAll(async () => {
  await drop?.();
});

describe("the neutral words over a business's rows", () => {
  it("moves each note and kind to `carers`, and nothing else about them", async () => {
    expect(
      await rows("SELECT id, level, updated_at FROM core_activity WHERE id LIKE 'n-%' ORDER BY id"),
    ).toEqual([
      { id: "n-coaches", level: "carers", updated_at: AT },
      { id: "n-private", level: "sensitive", updated_at: AT },
      { id: "n-raised", level: "carers", updated_at: AT },
      { id: "n-record", level: "carers", updated_at: AT },
      { id: "n-staff", level: "staff", updated_at: AT },
    ]);
    expect(
      await rows(
        "SELECT id, default_level, lowest_level FROM core_note_kind WHERE id LIKE 'k-%' ORDER BY id",
      ),
    ).toEqual([
      { id: "k-injury", default_level: "carers", lowest_level: "carers" },
      { id: "k-mixed", default_level: "carers", lowest_level: "staff" },
      { id: "k-private", default_level: "sensitive", lowest_level: "carers" },
      { id: "k-raised", default_level: "sensitive", lowest_level: "sensitive" },
    ]);
    expect(
      await rows(
        `SELECT 1 AS left_over FROM core_activity WHERE level = 'coaches'
         UNION ALL SELECT 1 FROM core_note_kind WHERE 'coaches' IN (default_level, lowest_level)`,
      ),
    ).toEqual([]);
  });

  it("moves an ask made to the business, and leaves one made to a parent", async () => {
    expect(await rows("SELECT id, kind FROM core_agreement_ask ORDER BY id")).toEqual([
      { id: "a1", kind: "business" },
      { id: "a2", kind: "guardian" },
    ]);
  });

  it("refuses the old words, and still holds a note to its kind's lowest level", async () => {
    await expect(run([note("n-old", "coaches", "k-mixed")])).rejects.toThrow();
    await expect(run([kind("k-old", "coaches", "staff")])).rejects.toThrow();
    await expect(run([kind("k-below", "staff", "carers")])).rejects.toThrow();
    await expect(run([note("n-below", "staff", "k-injury")])).rejects.toThrow(
      "core_note_below_kind",
    );
    await expect(
      run(["UPDATE core_activity SET level = 'staff' WHERE id = 'n-coaches'"]),
    ).rejects.toThrow("core_note_below_kind");
    await expect(
      run([
        `INSERT INTO core_agreement_ask (id, person_id, kind, asked_at, checked_at)
         VALUES ('a3', 'p1', 'gym', '${AT}', '${AT}')`,
      ]),
    ).rejects.toThrow();
    await run([note("n-new", "carers", "k-injury")]);
  });
});
