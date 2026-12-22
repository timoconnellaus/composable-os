// Search by meaning on pgvector (stage 71 step 3): `pgvectorStore` passes the same contract as
// `memoryVectorStore` (criterion 6), two clients' vectors are in separate schemas and a query for
// one never returns the other's, and an erase removes a record's vector in the same unit of work
// as its bookkeeping row (criterion 8). The pgvector cases need a server with pgvector (the
// `pgvector/pgvector:pg17` image, scripts/postgres.mjs); on one without it, migration 1760 makes
// no table and they are skipped, saying so.
import { createPostgresCrmDb, createPostgresPool } from "@composable-os/db/postgres";
import { env } from "@composable-os/db/testing/env";
import { CompiledQuery, sql } from "kysely";
import { beforeEach, describe, expect, it, onTestFinished } from "vitest";
import {
  type ActingUser,
  drainAllEmbeddings,
  fakeEmbed,
  invoke,
  MAX_VECTOR_MATCHES,
  type ModelRunner,
  memoryVectorStore,
  pgvectorStore,
  VECTOR_DIMENSIONS,
  type VectorStore,
  vectorId,
} from "../src/index.ts";
import { rawSql, secondDatabase } from "./database.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { schema } from "./postgres/schema.ts";

/** Whether this server has pgvector, so migration 1760 made core_vectors (asked once). */
let pgvector: Promise<boolean> | undefined;
const hasPgvector = () => {
  pgvector ??= rawSql
    .all<{ ok: boolean }>("SELECT to_regclass('core_vectors') IS NOT NULL AS ok")
    .then((rows) => {
      const ok = rows[0]?.ok === true;
      if (!ok) {
        console.warn(
          "ai-pgvector: this Postgres has no pgvector, so core_vectors was not made and the " +
            "pgvector cases are skipped (run them on pgvector/pgvector:pg17, scripts/postgres.mjs)",
        );
      }
      return ok;
    });
  return pgvector;
};

/** Models that only embed: the stand-in's vectors, at the stored size. */
const models: ModelRunner = {
  run: async () => ({ text: "", model: "fake" }),
  embed: async (texts) => ({
    vectors: texts.map((t) => fakeEmbed(t, VECTOR_DIMENSIONS)),
    model: "fake",
    dimensions: VECTOR_DIMENSIONS,
  }),
};

/** A unit vector of VECTOR_DIMENSIONS pointing mostly along `axis`, a little along `lean`. */
function direction(axis: number, lean = 0, amount = 0): number[] {
  const v = new Array<number>(VECTOR_DIMENSIONS).fill(0);
  v[axis] = 1;
  if (amount) v[lean] = amount;
  const norm = Math.hypot(...v);
  return v.map((x) => x / norm);
}

const entry = (id: string, object: string, values: number[]) => ({
  id: `${object}:${id}`,
  values,
  metadata: { object, id },
});

/** The VectorStore contract: what every store must do, the memory one and pgvector's alike. */
function contract(name: string, make: () => Promise<VectorStore>, needsPgvector = false) {
  describe(`the VectorStore contract: ${name}`, () => {
    let store: VectorStore;
    beforeEach(async (ctx) => {
      if (needsPgvector && !(await hasPgvector())) ctx.skip();
      store = await make();
    });

    it("answers nothing from an empty store", async () => {
      expect(await store.query(direction(0), { topK: 5 })).toEqual([]);
      expect(await store.getVector("person:nobody")).toBeNull();
    });

    it("returns the nearest first, with the cosine similarity as the score", async () => {
      await store.upsert([
        entry("a", "person", direction(0)),
        entry("b", "person", direction(0, 1, 1)),
        entry("c", "person", direction(1)),
      ]);
      const matches = await store.query(direction(0), { topK: 3 });
      expect(matches.map((m) => m.vectorId)).toEqual(["person:a", "person:b", "person:c"]);
      expect(matches[0]).toMatchObject({ object: "person", id: "a" });
      expect(matches[0]?.score).toBeCloseTo(1, 5);
      expect(matches[1]?.score).toBeCloseTo(Math.SQRT1_2, 5);
      expect(matches[2]?.score).toBeCloseTo(0, 5);
    });

    it("filters by object, and by several", async () => {
      await store.upsert([
        entry("p", "person", direction(0)),
        entry("o", "organisation", direction(0, 1, 0.1)),
        entry("d", "x_deal", direction(0, 2, 0.2)),
      ]);
      const one = await store.query(direction(0), { topK: 5, objects: ["organisation"] });
      expect(one.map((m) => m.vectorId)).toEqual(["organisation:o"]);
      const two = await store.query(direction(0), { topK: 5, objects: ["person", "x_deal"] });
      expect(two.map((m) => m.vectorId)).toEqual(["person:p", "x_deal:d"]);
    });

    it("replaces a vector on upsert, and gives it back", async () => {
      await store.upsert([entry("a", "person", direction(0))]);
      await store.upsert([entry("a", "person", direction(3))]);
      const stored = (await store.getVector("person:a")) ?? [];
      expect(stored).toHaveLength(VECTOR_DIMENSIONS);
      expect(stored[3]).toBeCloseTo(1, 5);
      expect(stored[0]).toBeCloseTo(0, 5);
      const [best] = await store.query(direction(3), { topK: 1 });
      expect(best?.vectorId).toBe("person:a");
    });

    it("deletes by id, and ignores ids it does not have", async () => {
      await store.upsert([entry("a", "person", direction(0)), entry("b", "person", direction(1))]);
      await store.deleteByIds(["person:a", "person:missing"]);
      expect(await store.getVector("person:a")).toBeNull();
      expect((await store.query(direction(0), { topK: 5 })).map((m) => m.vectorId)).toEqual([
        "person:b",
      ]);
      await store.deleteByIds([]);
    });

    it(`returns at most ${MAX_VECTOR_MATCHES}`, async () => {
      await store.upsert(
        Array.from({ length: MAX_VECTOR_MATCHES + 5 }, (_, i) =>
          entry(`n${i}`, "person", direction(0, 1 + (i % 400), (i + 1) / 100)),
        ),
      );
      expect(await store.query(direction(0), { topK: 500 })).toHaveLength(MAX_VECTOR_MATCHES);
      expect(await store.query(direction(0), { topK: 3 })).toHaveLength(3);
    });
  });
}

contract("memoryVectorStore", async () => memoryVectorStore());

describe("pgvector", () => {
  beforeEach(async (ctx) => {
    if (!(await hasPgvector())) ctx.skip();
  });

  contract(
    "pgvectorStore",
    async () => {
      await rawSql.run("DELETE FROM core_vectors");
      return pgvectorStore(db);
    },
    true,
  );

  // Issue #923: on the HNSW index, pgvector 0.8 reads ef_search (40) candidates and then filters
  // them unless its iterative scan is on. Half the rows are one object and all of them nearer
  // than the other half, so the planner takes the index, and a filter to the other object found
  // none of its rows among the 40.
  //
  // pgvector 1.0 (the pgvector/pgvector:pg17 image CI runs) turns the iterative scan on by
  // default, and there the search fills its page with the store's setting removed. So this test's
  // own sessions start with the server's default turned off, as on 0.8 (the box's): the page is
  // then filled only by the setting the store's query asks for, and the test says so first, by
  // reading the same page without it and finding it short.
  it("fills a filtered query from the index when the nearest rows are another object's", async () => {
    await rawSql.run("DELETE FROM core_vectors");
    const url = new URL(env.HYPERDRIVE.connectionString);
    url.searchParams.set("options", "-c hnsw.iterative_scan=off");
    const offPool = createPostgresPool(url.href, { max: 2 });
    onTestFinished(() => offPool.end());
    const off = createPostgresCrmDb({ connection: offPool, schema });
    expect((await offPool.query("SHOW hnsw.iterative_scan")).rows).toEqual([
      { "hnsw.iterative_scan": "off" },
    ]);
    const store = pgvectorStore(off);
    let seed = 923;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648 - 0.5;
    };
    const rows = 2000;
    const vectors = Array.from({ length: rows }, () =>
      Array.from({ length: VECTOR_DIMENSIONS }, () => Math.round(random() * 1e4) / 1e4),
    );
    const target = vectors[0] ?? [];
    const cos = (v: number[]) => {
      let dot = 0;
      let a = 0;
      let b = 0;
      v.forEach((x, i) => {
        const y = target[i] ?? 0;
        dot += x * y;
        a += x * x;
        b += y * y;
      });
      return dot / Math.sqrt(a * b);
    };
    const nearest = vectors
      .map((v, i) => ({ i, score: cos(v) }))
      .sort((x, y) => y.score - x.score)
      .map(({ i }) => i);
    const near = new Set(nearest.slice(0, rows / 2));
    const entries = vectors.map((v, i) =>
      entry(`v${i}`, near.has(i) ? "person" : "organisation", v),
    );
    for (let at = 0; at < entries.length; at += 200) {
      await store.upsert(entries.slice(at, at + 200));
    }
    await rawSql.run("ANALYZE core_vectors");
    const plan = await rawSql.all<{ "QUERY PLAN": string }>(
      "EXPLAIN SELECT vector_id FROM core_vectors WHERE object_type IN ('organisation') ORDER BY embedding <=> (SELECT embedding FROM core_vectors WHERE vector_id = 'person:v0'), vector_id LIMIT 10",
    );
    expect(plan.map((line) => line["QUERY PLAN"]).join("\n")).toContain("core_vectors_embedding");

    // The store's search as it was before the fix, with no setting of its own: a short page here.
    const unset = await sql<{ vector_id: string }>`SELECT vector_id FROM core_vectors
        WHERE object_type IN ('organisation')
        ORDER BY embedding <=> CAST(${`[${target.join(",")}]`} AS vector), vector_id
        LIMIT 10`.execute(off.query);
    expect(unset.rows.length).toBeLessThan(10);

    const found = await store.query(target, { topK: 10, objects: ["organisation"] });
    expect(found).toHaveLength(10);
    expect(found.every((m) => m.object === "organisation")).toBe(true);
    const scores = found.map((m) => m.score);
    expect(scores).toEqual([...scores].sort((x, y) => y - x));
    await rawSql.run("DELETE FROM core_vectors");
  });

  // The iterative scan stops after `hnsw.max_scan_tuples` rows (20,000 by default), so a rare
  // object in a large table must not go through the index at all. The limit is set to 100 here
  // in place of a table of 20,000 rows: 20 organisations behind 2,000 nearer people are found
  // only by the exact path (the B-tree on the object, then a sort).
  it("reads a rare object's rows exactly, however many nearer rows are another object's", async () => {
    await rawSql.run("DELETE FROM core_vectors");
    const url = new URL(env.HYPERDRIVE.connectionString);
    url.searchParams.set("options", "-c hnsw.max_scan_tuples=100");
    const cappedPool = createPostgresPool(url.href, { max: 2 });
    onTestFinished(() => cappedPool.end());
    const store = pgvectorStore(createPostgresCrmDb({ connection: cappedPool, schema }));
    const fixture = (object: string, axis: number, count: number) =>
      rawSql.run(
        `INSERT INTO core_vectors (vector_id, object_type, record_id, embedding)
         SELECT ?1 || ':' || i, ?1, CAST(i AS text),
           (SELECT CAST(array_agg(CASE WHEN d = ?2 THEN 1.0 WHEN d = 3 + (i % 500) THEN i / 10000.0
              ELSE 0 END ORDER BY d) AS vector) FROM generate_series(1, ${VECTOR_DIMENSIONS}) AS d)
         FROM generate_series(1, ${count}) AS i`,
        object,
        axis,
      );
    await fixture("person", 1, 2000);
    await fixture("organisation", 2, 20);
    await rawSql.run("ANALYZE core_vectors");
    const found = await store.query(direction(0), { topK: 5, objects: ["organisation"] });
    expect(found).toHaveLength(5);
    expect(found.every((m) => m.object === "organisation")).toBe(true);
    const both = await store.query(direction(0), { topK: 3, objects: ["organisation", "person"] });
    expect(both.map((m) => m.object)).toEqual(["person", "person", "person"]);
    await rawSql.run("DELETE FROM core_vectors");
  });

  it("keeps two clients' vectors in their own schemas: a query for one never returns the other's", async () => {
    const other = secondDatabase("other-client");
    await other.ready();
    await rawSql.run("DELETE FROM core_vectors");
    await other.rawSql.run("DELETE FROM core_vectors");
    const mine = pgvectorStore(db);
    const theirs = pgvectorStore(other.db);
    await mine.upsert([entry("same-id", "person", direction(0))]);
    await theirs.upsert([
      entry("same-id", "person", direction(5)),
      entry("theirs", "person", direction(0)),
    ]);
    const found = await mine.query(direction(0), { topK: 50 });
    expect(found.map((m) => m.vectorId)).toEqual(["person:same-id"]);
    expect((await mine.getVector("person:same-id"))?.[0]).toBeCloseTo(1, 5);
    expect((await theirs.getVector("person:same-id"))?.[5]).toBeCloseTo(1, 5);
    expect(await mine.getVector("person:theirs")).toBeNull();
    const schemas = await rawSql.all<{ schema: string }>(
      "SELECT DISTINCT table_schema AS schema FROM information_schema.tables WHERE table_name = 'core_vectors' AND table_schema IN (current_schema(), ?)",
      other.name,
    );
    expect(schemas).toHaveLength(2);
  });

  describe("the embedding drain on pgvector", () => {
    let member: ActingUser;
    beforeEach(async (ctx) => {
      if (!(await hasPgvector())) ctx.skip();
      member = await createUser("member");
      await rawSql.run("DELETE FROM core_embedding_queue");
    });

    const embedded = async (personId: string) => {
      const vid = await vectorId("person", personId);
      const [vectors] = await rawSql.all<{ n: number }>(
        "SELECT count(*)::int AS n FROM core_vectors WHERE vector_id = ?",
        vid,
      );
      const [rows] = await rawSql.all<{ n: number }>(
        "SELECT count(*)::int AS n FROM core_embedding WHERE object_type = 'person' AND record_id = ?",
        personId,
      );
      return { vector: vectors?.n ?? 0, bookkeeping: rows?.n ?? 0 };
    };

    it("writes a vector and its bookkeeping row together, and an erase deletes both", async () => {
      const store = pgvectorStore(db);
      const person = await invoke(
        "person.create",
        { displayName: `Vector ${unique()}`, location: "Hobart" },
        context(member),
      );
      await drainAllEmbeddings({ db, models, vectors: store }, 5);
      expect(await embedded(person.id)).toEqual({ vector: 1, bookkeeping: 1 });
      const admin = await createUser("admin");
      await invoke("person.erase", { id: person.id }, context(admin));
      await drainAllEmbeddings({ db, models, vectors: store }, 5);
      expect(await embedded(person.id)).toEqual({ vector: 0, bookkeeping: 0 });
    });

    it("an erase's vector delete and bookkeeping delete are one unit of work: both or neither", async () => {
      const real = pgvectorStore(db);
      const person = await invoke(
        "person.create",
        { displayName: `Atomic ${unique()}`, location: "Perth" },
        context(member),
      );
      await drainAllEmbeddings({ db, models, vectors: real }, 5);
      const admin = await createUser("admin");
      await invoke("person.erase", { id: person.id }, context(admin));
      // A store whose delete fails after removing the vector, inside the same batch.
      const failing: VectorStore = {
        ...real,
        statements: {
          upsert: (v) => real.statements?.upsert(v) ?? [],
          deleteByIds: (ids) => [
            ...(real.statements?.deleteByIds(ids) ?? []),
            CompiledQuery.raw("SELECT 1 / 0"),
          ],
        },
      };
      const result = await drainAllEmbeddings({ db, models, vectors: failing }, 1);
      expect(result.failed).toBeGreaterThan(0);
      // Neither went: the vector and its bookkeeping row are still both there, queued again.
      expect(await embedded(person.id)).toEqual({ vector: 1, bookkeeping: 1 });
      await drainAllEmbeddings({ db, models, vectors: real }, 5);
      expect(await embedded(person.id)).toEqual({ vector: 0, bookkeeping: 0 });
    });
  });
});
