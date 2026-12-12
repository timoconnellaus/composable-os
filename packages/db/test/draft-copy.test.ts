// The builder's preview copy on Postgres (stage 67 step 11; ADR 1091): a client's schema copied to
// its draft's (`d_<client id>`) inside Postgres, in one batch holding the client's lock. Against the
// local Postgres in workerd, through the test Worker's Hyperdrive binding.
//
// The cost for a realistic client (the whole baseline and about 30 MB of rows) is measured by the
// last test, skipped unless asked for:
//   MEASURE_DRAFT_COPY=1 pnpm exec vitest run --config vitest.postgres.config.ts test-postgres/draft-copy.test.ts
// (from packages/db; vitest hands a variable of the shell to the test as `import.meta.env`).
import { env } from "cloudflare:workers";
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import {
  copyClientSchema,
  draftDatabase,
  draftSchemaName,
  dropDraftSchema,
} from "../src/postgres-draft.ts";
import {
  clientDatabase,
  clientSchemaName,
  createClientSchema,
  dropClientSchema,
  hyperdriveConnection,
  registryDb,
} from "../src/postgres-fleet.ts";
import { baseline } from "../testing/postgres-baseline.ts";

const connection = hyperdriveConnection(env.HYPERDRIVE);
const suffix = crypto.getRandomValues(new Uint32Array(1))[0] as number;
/** Test-only names, since this database is shared with other runs: `t<n>_<client>`, `u<n>_<client>`. */
const names = { prefix: `t${suffix}`, draftPrefix: `u${suffix}` };
const CLIENT = "gym-a";
const source = clientSchemaName(CLIENT, names.prefix);
const draft = draftSchemaName(CLIENT, names.draftPrefix);

const raw = (text: string, parameters: unknown[] = []) => CompiledQuery.raw(text, parameters);
const rows = async <R>(db: CrmDb, text: string, parameters: unknown[] = []) =>
  (await db.query.executeQuery<R>(raw(text, parameters))).rows;
/** Any handle: the catalogue is the database's (the path does not matter for these reads). */
const anyDb = () => registryDb(connection, source);
const schemaExists = async (name: string) =>
  (
    await rows<{ found: boolean }>(
      anyDb(),
      "SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = $1) AS found",
      [name],
    )
  )[0]?.found === true;

let live: CrmDb;
let copy: CrmDb;
const now = "2026-12-08T09:00:00Z";

/** An extension's table, an identity, a serial, a check, an index, a view and a view over it. */
const EXTENSION = [
  `CREATE TABLE x_gym_member (
     id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     person_id text COLLATE "C" NOT NULL REFERENCES core_person (id),
     code serial,
     note text COLLATE "C" CHECK (note <> ''),
     payload jsonb NOT NULL DEFAULT '{}'::jsonb
   )`,
  "CREATE INDEX x_gym_member_person ON x_gym_member (person_id, lower(note))",
  // jsonb's `?`: the copy must send the printed view as written (overlap.ts numbers a bare `?`).
  `/* $0 */ CREATE VIEW rec_x_gym_member AS
     SELECT m.id, m.note, p.display_name, m.payload ? 'tier' AS tiered
       FROM x_gym_member m JOIN core_person p ON p.id = m.person_id`,
  // Named before the view it uses, so only a dependency order makes it.
  "CREATE VIEW rec_a_tiered AS SELECT id, display_name FROM rec_x_gym_member WHERE tiered",
];

const person = (id: string, name: string) =>
  raw(
    "INSERT INTO core_person (id, display_name, created_at, updated_at) VALUES ($1, $2, $3, $3)",
    [id, name, now],
  );

/**
 * The schema's shape as one read: every column, constraint, index, trigger, view and function,
 * printed with the path at the schema, so two copies of one schema print the same.
 */
const SHAPE = `SELECT jsonb_build_object(
  'columns', (SELECT jsonb_agg(c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod)
      || ' ' || a.attnotnull || ' ' || a.attidentity::text || ' ' || a.attgenerated::text || ' '
      || coalesce(pg_get_expr(d.adbin, d.adrelid), '') || ' ' || a.attcollation ORDER BY 1)
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE c.relnamespace = $1::regnamespace AND c.relkind IN ('r', 'v') AND a.attnum > 0 AND NOT a.attisdropped),
  'constraints', (SELECT jsonb_agg(c.relname || ' ' || k.conname || ' ' || pg_get_constraintdef(k.oid) ORDER BY 1)
    FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid WHERE c.relnamespace = $1::regnamespace),
  'indexes', (SELECT jsonb_agg(replace(pg_get_indexdef(i.indexrelid), $1 || '.', '') ORDER BY 1)
    FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid WHERE c.relnamespace = $1::regnamespace),
  'triggers', (SELECT jsonb_agg(pg_get_triggerdef(t.oid, true) || ' ' || t.tgenabled::text ORDER BY 1)
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    WHERE c.relnamespace = $1::regnamespace AND NOT t.tgisinternal),
  'views', (SELECT jsonb_agg(c.relname || ' ' || pg_get_viewdef(c.oid, true) ORDER BY 1)
    FROM pg_class c WHERE c.relnamespace = $1::regnamespace AND c.relkind = 'v'),
  'functions', (SELECT jsonb_agg(p.proname || ' ' || pg_get_function_arguments(p.oid) || ' ' || p.prosrc ORDER BY 1)
    FROM pg_proc p WHERE p.pronamespace = $1::regnamespace)
) AS shape`;

/** Every table's rows, as one digest a table (the generated `words` included). */
const CONTENTS = String.raw`SELECT c.relname AS name,
    (xpath('/row/d/text()', query_to_xml(format(
      'SELECT md5(coalesce(string_agg(t::text, %L ORDER BY t::text), %L)) AS d FROM %I t', E'\n', '', c.relname),
      false, true, '')))[1]::text AS digest
  FROM pg_class c WHERE c.relnamespace = $1::regnamespace AND c.relkind IN ('r', 'v') ORDER BY 1`;

/** Each list sorted here: `ORDER BY 1` inside an aggregate orders by the constant, not a column. */
const shapeOf = async (db: CrmDb, schema: string) => {
  const shape = (await rows<{ shape: Record<string, string[] | null> }>(db, SHAPE, [schema]))[0]
    ?.shape;
  return Object.fromEntries(
    Object.entries(shape ?? {}).map(([key, list]) => [
      key,
      // A check printed, made again and printed again may group its ANDs anew: compared without
      // the parentheses and the spacing, which carry nothing the terms do not.
      [...(list ?? [])]
        .map((item) => (key === "constraints" ? item.replace(/[()\s]+/g, " ") : item))
        .sort(),
    ]),
  );
};
const contentsOf = async (db: CrmDb, schema: string) =>
  Object.fromEntries(
    (await rows<{ name: string; digest: string }>(db, CONTENTS, [schema])).map((row) => [
      row.name,
      row.digest,
    ]),
  );

beforeAll(async () => {
  await createClientSchema(connection, CLIENT, baseline(), names);
  live = clientDatabase(connection, CLIENT, names);
  copy = draftDatabase(connection, CLIENT, names);
  await live.batch([
    ...EXTENSION.map((statement) => raw(statement)),
    person("per_1", "Ada Lovelace"),
    person("per_2", "Grace Hopper"),
    person("per_3", "Ångström Ünïcode"),
    raw(
      `INSERT INTO x_gym_member (person_id, note, payload) VALUES
         ('per_1', 'first', '{"tier": "gold"}'), ('per_2', 'second', '{}'), ('per_3', NULL, '{"tier": 1}')`,
    ),
  ]);
}, 180_000);

afterAll(async () => {
  await dropDraftSchema(connection, CLIENT, names);
  await dropClientSchema(connection, CLIENT, names);
}, 120_000);

describe("a client's preview copy on Postgres", () => {
  it("is named by the client, from a valid client id only", () => {
    expect(draftSchemaName("gym-a")).toBe("d_gym_a");
    expect(draftSchemaName("gym-a-2")).toBe("d_gym_a_2");
    expect(() => draftSchemaName("Gym-A")).toThrow(/client id/);
    expect(() => draftSchemaName('a"; DROP SCHEMA registry; --')).toThrow(/client id/);
    expect(() => draftDatabase(connection, "gym-a", { prefix: "d" })).toThrow(/its client's/);
  });

  it("copies the client's schema whole: its shape, its rows, its extension's table and views", async () => {
    const copied = await copyClientSchema(connection, CLIENT, names);
    expect(copied).toMatchObject({ schema: draft, attempts: 1 });
    const [kinds] = await rows<{ tables: number; views: number }>(
      live,
      "SELECT count(*) FILTER (WHERE relkind = 'r') AS tables, count(*) FILTER (WHERE relkind = 'v') AS views FROM pg_class WHERE relnamespace = $1::regnamespace",
      [source],
    );
    // The baseline's tables and views, and the extension's table and its two views.
    expect(kinds?.tables).toBeGreaterThan(286);
    expect(copied.counts).toMatchObject({ tables: kinds?.tables, views: kinds?.views });
    expect(await shapeOf(copy, draft)).toEqual(await shapeOf(live, source));
    const contents = await contentsOf(copy, draft);
    expect(Object.keys(contents)).toHaveLength(copied.counts.tables + copied.counts.views);
    expect(contents).toEqual(await contentsOf(live, source));
    expect(await rows(copy, "SELECT id, display_name FROM rec_a_tiered ORDER BY id")).toEqual([
      { id: 1, display_name: "Ada Lovelace" },
      { id: 3, display_name: "Ångström Ünïcode" },
    ]);
    const [docs] = await rows<{ n: number; words: number }>(
      copy,
      "SELECT count(*) AS n, count(words) AS words FROM core_search_docs WHERE object_type = 'person'",
    );
    expect(docs).toEqual({ n: 3, words: 3 });
  }, 120_000);

  it("depends on nothing of the client's schema", async () => {
    const [found] = await rows<{ n: number }>(
      anyDb(),
      `SELECT count(*) AS n FROM pg_depend d
        WHERE d.refobjid IN (
            SELECT oid FROM pg_class WHERE relnamespace = $1::regnamespace
            UNION ALL SELECT oid FROM pg_proc WHERE pronamespace = $1::regnamespace
            UNION ALL SELECT oid FROM pg_type WHERE typnamespace = $1::regnamespace)
          AND (pg_identify_object(d.refclassid, d.refobjid, d.refobjsubid)).schema = $1::text
          AND (pg_identify_object(d.classid, d.objid, d.objsubid)).schema = $2::text`,
      [source, draft],
    );
    expect(found?.n).toBe(0);
  }, 60_000);

  it("keeps the client's rules: a trigger refuses in the copy, and the copy's own triggers write", async () => {
    await expect(copy.batch([person("per_1", "Again")])).rejects.toMatchObject({
      failure: { kind: "rule", code: "core_person_exists" },
    });
    await copy.batch([person("per_4", "Only in the copy")]);
    const [doc] = await rows<{ title: string; words: string | null }>(
      copy,
      "SELECT title, words::text AS words FROM core_search_docs WHERE record_id = 'per_4'",
    );
    expect(doc?.title).toBe("Only in the copy");
    expect(doc?.words).toContain("'copy'");
  });

  it("continues each identity and sequence past the copied ids, apart from the client's", async () => {
    await copy.batch([
      raw("INSERT INTO x_gym_member (person_id, note) VALUES ('per_4', 'in the copy')"),
    ]);
    const [member] = await rows<{ id: number; code: number }>(
      copy,
      "SELECT id, code FROM x_gym_member WHERE note = 'in the copy'",
    );
    expect(member).toEqual({ id: 4, code: 4 });
    const [docs] = await rows<{ id: number; max: number }>(
      copy,
      "SELECT (SELECT id FROM core_search_docs WHERE record_id = 'per_4') AS id, (SELECT max(id) FROM core_search_docs WHERE record_id <> 'per_4') AS max",
    );
    expect(docs?.id).toBeGreaterThan(docs?.max ?? Number.POSITIVE_INFINITY);
    // The client's own sequences did not move.
    await live.batch([raw("INSERT INTO x_gym_member (person_id, note) VALUES ('per_2', 'live')")]);
    const [own] = await rows<{ id: number; code: number }>(
      live,
      "SELECT id, code FROM x_gym_member WHERE note = 'live'",
    );
    expect(own).toEqual({ id: 4, code: 4 });
  });

  it("is written apart from the client: neither sees the other's writes", async () => {
    const people = async (db: CrmDb) =>
      (await rows<{ id: string }>(db, "SELECT id FROM core_person ORDER BY id")).map((r) => r.id);
    expect(await people(live)).toEqual(["per_1", "per_2", "per_3"]);
    expect(await people(copy)).toEqual(["per_1", "per_2", "per_3", "per_4"]);
    await live.batch([raw("UPDATE core_person SET display_name = 'Ada' WHERE id = 'per_1'")]);
    const [ada] = await rows<{ name: string }>(
      copy,
      "SELECT display_name AS name FROM core_person WHERE id = 'per_1'",
    );
    expect(ada?.name).toBe("Ada Lovelace");
  });

  it("replaces a copy that is there, and reads the catalogue again when it changed meanwhile", async () => {
    const copied = await copyClientSchema(connection, CLIENT, {
      ...names,
      testing: {
        beforeBatch: async (attempt) => {
          if (attempt === 1)
            await live.batch([raw("ALTER TABLE x_gym_member ADD COLUMN late text")]);
        },
      },
    });
    expect(copied.attempts).toBe(2);
    expect(
      (await rows<{ id: string }>(copy, "SELECT id FROM core_person ORDER BY id")).map((r) => r.id),
    ).toEqual(["per_1", "per_2", "per_3"]);
    expect(await rows(copy, "SELECT late FROM x_gym_member WHERE note = 'live'")).toEqual([
      { late: null },
    ]);
    expect(await contentsOf(copy, draft)).toEqual(await contentsOf(live, source));
  }, 120_000);

  it("is made all or nothing: a failure at its last statement leaves the copy as it was, or none", async () => {
    await copy.batch([person("per_9", "Kept")]);
    const failing = { ...names, testing: { after: ["SELECT 1 / 0"] } };
    await expect(copyClientSchema(connection, CLIENT, failing)).rejects.toMatchObject({
      failure: { sqlState: "22012" },
    });
    expect(await rows(copy, "SELECT id FROM core_person WHERE id = 'per_9'")).toHaveLength(1);
    await dropDraftSchema(connection, CLIENT, names);
    await expect(copyClientSchema(connection, CLIENT, failing)).rejects.toMatchObject({
      failure: { sqlState: "22012" },
    });
    expect(await schemaExists(draft)).toBe(false);
  }, 120_000);

  it("refuses, writing nothing, a schema holding what it does not make, or no schema", async () => {
    await live.batch([raw("CREATE TYPE x_mood AS ENUM ('calm', 'busy')")]);
    try {
      await expect(copyClientSchema(connection, CLIENT, names)).rejects.toThrow(/type x_mood/);
    } finally {
      await live.batch([raw("DROP TYPE x_mood")]);
    }
    expect(await schemaExists(draft)).toBe(false);
    await expect(copyClientSchema(connection, "gym-zzz", names)).rejects.toThrow(/no schema/);
  }, 120_000);

  it("is dropped whole, and outlives nothing of the client's: dropping the client leaves it whole", async () => {
    await copyClientSchema(connection, CLIENT, names);
    const other = "gym-b";
    await createClientSchema(connection, other, baseline(), names);
    try {
      await copyClientSchema(connection, other, names);
      await dropClientSchema(connection, other, names);
      const otherCopy = draftDatabase(connection, other, names);
      await otherCopy.batch([person("per_1", "Still here")]);
      expect(await rows(otherCopy, "SELECT words FROM core_search_docs")).toHaveLength(1);
    } finally {
      await dropClientSchema(connection, other, names);
      await dropDraftSchema(connection, other, names);
    }
    await dropDraftSchema(connection, CLIENT, names);
    expect(await schemaExists(draft)).toBe(false);
    expect(await schemaExists(source)).toBe(true);
    await dropDraftSchema(connection, CLIENT, names);
  }, 180_000);
});

/** Asked for by the shell (see the top of this file). */
const measure = Boolean(
  (import.meta as { env?: Record<string, string | undefined> }).env?.MEASURE_DRAFT_COPY,
);

describe.skipIf(!measure)("the cost of a copy for a realistic client", () => {
  const BIG = "gym-big";

  afterAll(async () => {
    await dropDraftSchema(connection, BIG, names);
    await dropClientSchema(connection, BIG, names);
  }, 300_000);

  it("copies the whole baseline with tens of megabytes of rows, and says how long the client waited", async () => {
    await createClientSchema(connection, BIG, baseline(), names);
    const big = clientDatabase(connection, BIG, names);
    const filler = "repeat(md5(i::text), 12)";
    await big.batch([
      raw(`INSERT INTO core_person (id, display_name, given_name, family_name, description, created_at, updated_at)
           SELECT 'per_' || i, 'Person ' || i, 'Given' || i, 'Family' || i, ${filler}, now(), now()
             FROM generate_series(1, 5000) i`),
      raw(`INSERT INTO core_organisation (id, name, description, created_at, updated_at)
           SELECT 'org_' || i, 'Organisation ' || i, ${filler}, now(), now() FROM generate_series(1, 1000) i`),
      raw(`INSERT INTO core_task (id, title, notes, created_at, updated_at)
           SELECT 'tsk_' || i, 'Task ' || i, ${filler}, now(), now() FROM generate_series(1, 5000) i`),
    ]);
    await big.batch([
      raw(`INSERT INTO core_activity (id, type, subject, body, payload, occurred_at, created_at, updated_at)
           SELECT 'act_' || i, 'note', 'Note ' || i, repeat(md5(i::text), 25),
                  jsonb_build_object('person', 'per_' || (i % 5000 + 1), 'n', i), now(), now(), now()
             FROM generate_series(1, 30000) i`),
      raw(`INSERT INTO core_audit (id, at, operation, risk, actor, origin, input, gate_decision, outcome)
           SELECT 'aud_' || i, now(), 'person.update', 'write', 'human', '{"via": "app"}',
                  jsonb_build_object('id', 'per_' || (i % 5000 + 1), 'text', repeat(md5(i::text), 6)), 'auto', 'ok'
             FROM generate_series(1, 30000) i`),
    ]);
    const [size] = await rows<{ bytes: number; rows: number }>(
      big,
      `SELECT sum(pg_total_relation_size(c.oid))::bigint AS bytes, sum(c.reltuples)::bigint AS rows
         FROM pg_class c WHERE c.relnamespace = $1::regnamespace AND c.relkind = 'r'`,
      [clientSchemaName(BIG, names.prefix)],
    );
    // A write of the client sent while the copy runs waits for it: how long, as the client sees it.
    let waited = 0;
    let write: Promise<void> = Promise.resolve();
    const copied = await copyClientSchema(connection, BIG, {
      ...names,
      testing: {
        beforeBatch: async () => {
          write = (async () => {
            await new Promise((resolve) => setTimeout(resolve, 100));
            const asked = Date.now();
            await big.batch([raw("UPDATE core_settings SET value = value WHERE false")]);
            waited = Date.now() - asked;
          })();
        },
      },
    });
    await write;
    const copyDb = draftDatabase(connection, BIG, names);
    const [counted] = await rows<{ activity: number }>(
      copyDb,
      "SELECT count(*) AS activity FROM core_activity",
    );
    expect(counted?.activity).toBe(30000);
    const again = await copyClientSchema(connection, BIG, names);
    console.log(
      "preview copy on Postgres:",
      JSON.stringify({
        megabytes: Math.round((size?.bytes ?? 0) / 1e5) / 10,
        rows: size?.rows,
        statements: copied.counts.statements,
        first: { heldMs: copied.heldMs, tookMs: copied.tookMs, writeWaitedMs: waited },
        replacing: { heldMs: again.heldMs, tookMs: again.tookMs },
      }),
    );
  }, 600_000);
});
