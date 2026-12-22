// Where record embeddings live (ADR 0154, stage 71 step 3): `core_vectors` in the client's own
// schema, through pgvector (`pgvectorStore`, migration 1760), and an in-memory store in tests and
// local development with the stand-in models. Vector ids are `<object>:<id>`, or a hash past 64
// bytes, as they always were; each row carries its object and record id, so a query filters by
// object in SQL.
//
// A query sets pgvector's iterative scan for itself (issue #923): with it off (pgvector 0.8's
// default, the fleet's box), a filtered query the planner answers from the HNSW index reads the
// nearest `hnsw.ef_search` (40) rows and filters after, so it comes back short, or empty, while
// matching rows exist.
//
// The table is in the client's schema, so a client's vectors are reached only through its own
// handle (one schema per client, ADR 1310 decision 11), and erase, export and the box's backups
// cover them with the rest of its rows.

import type { CrmDb } from "@composable-os/db";
import type { CompiledQuery } from "kysely";
import { sql } from "kysely";
import { sha256Hex } from "../digest.ts";

/** The most matches one query returns. */
export const MAX_VECTOR_MATCHES = 50;

export interface VectorMetadata {
  object: string;
  id: string;
}

export interface VectorMatch {
  vectorId: string;
  /** Cosine similarity: higher is nearer, 1 the same direction. */
  score: number;
  object: string;
  id: string;
}

export interface VectorStore {
  upsert(vectors: { id: string; values: number[]; metadata: VectorMetadata }[]): Promise<void>;
  deleteByIds(ids: string[]): Promise<void>;
  /** Nearest neighbours, best first, at most 50. `objects` filters by object type. */
  query(vector: number[], options: { topK: number; objects?: string[] }): Promise<VectorMatch[]>;
  /** A stored vector, for "similar records" without re-embedding. */
  getVector(id: string): Promise<number[] | null>;
  /**
   * A store in the client's own database also gives its writes as statements, so a caller puts
   * them in the same unit of work as its own (the embedding drain: a vector and its bookkeeping
   * row are written, or deleted, together).
   */
  statements?: {
    upsert(vectors: { id: string; values: number[]; metadata: VectorMetadata }[]): CompiledQuery[];
    deleteByIds(ids: string[]): CompiledQuery[];
  };
}

const encoder = new TextEncoder();

/** A record's vector id: `<object>:<id>`, or `h:<sha-256 prefix>` past 64 bytes. */
export async function vectorId(object: string, id: string): Promise<string> {
  const plain = `${object}:${id}`;
  if (encoder.encode(plain).length <= 64) return plain;
  return `h:${(await sha256Hex(plain)).slice(0, 48)}`;
}

/** pgvector's text form of a vector: `[0.1,0.2,…]`. Refuses a value that is not a finite number. */
function vectorText(values: readonly number[]): string {
  for (const v of values) {
    if (typeof v !== "number" || !Number.isFinite(v)) {
      throw new Error("A vector holds only finite numbers");
    }
  }
  return `[${values.join(",")}]`;
}

/**
 * A query's own setting, transaction-local, so it never depends on the server's default (off in
 * pgvector 0.8, `strict_order` in 1.0): the HNSW index reads on until a filtered query has its
 * rows (or `hnsw.max_scan_tuples`). `relaxed_order` finds more of the true nearest than
 * `strict_order` and is faster (the stage 71 spike); its rows can come a little out of order, so
 * the query sorts them again.
 */
const ITERATIVE_SCAN = "SELECT set_config('hnsw.iterative_scan', 'relaxed_order', true)";

/**
 * The Postgres handle's module, loaded only when a query runs: it reaches `pg`, which the docs'
 * extraction of core's operations must not load (as `loadQuerySql`, operations/query.ts).
 */
type PostgresModule = typeof import("@composable-os/db/postgres");
function loadPostgres(): Promise<PostgresModule> {
  return import("@composable-os/db/postgres");
}

interface NearestRow {
  vector_id: string;
  object_type: string;
  record_id: string;
  distance: number | string;
}

/**
 * The nearest rows to `$1`, at most `$2`, of the objects in `$3` when `filtered`. The objects are
 * one array the planner reads, so it knows how many rows the filter keeps and takes the exact
 * path (the B-tree on the object, then a sort) for a rare object and the HNSW index for a common
 * one. The inner query is materialised and sorted again outside: the index's relaxed order is
 * then exact.
 */
const nearestSql = (filtered: boolean) => `WITH nearest AS MATERIALIZED (
    SELECT vector_id, object_type, record_id, embedding <=> CAST($1 AS vector) AS distance
    FROM core_vectors${filtered ? " WHERE object_type = ANY(CAST($3 AS text[]))" : ""}
    ORDER BY embedding <=> CAST($1 AS vector), vector_id
    LIMIT $2
  )
  SELECT vector_id, object_type, record_id, distance FROM nearest ORDER BY distance, vector_id`;

/**
 * `core_vectors` through pgvector, over the client's handle. A query filters by object in SQL
 * and orders by cosine distance, so the planner chooses an exact scan of the object's rows or the
 * HNSW index (the stage 71 spike); the score is the cosine similarity.
 */
export function pgvectorStore(db: CrmDb): VectorStore {
  const upsertStatements = (
    vectors: { id: string; values: number[]; metadata: VectorMetadata }[],
  ): CompiledQuery[] => {
    if (!vectors.length) return [];
    // One JSON parameter for the whole batch.
    const rows = JSON.stringify(
      vectors.map((v) => [v.id, v.metadata.object, v.metadata.id, vectorText(v.values)]),
    );
    return [
      sql`INSERT INTO core_vectors (vector_id, object_type, record_id, embedding)
        SELECT j.value ->> 0, j.value ->> 1, j.value ->> 2, CAST(j.value ->> 3 AS vector)
        FROM jsonb_array_elements(CAST(${rows} AS jsonb)) AS j(value)
        ON CONFLICT (vector_id) DO UPDATE SET object_type = excluded.object_type,
          record_id = excluded.record_id, embedding = excluded.embedding`.compile(db.query),
    ];
  };
  const deleteStatements = (ids: string[]): CompiledQuery[] =>
    ids.length
      ? [
          sql`DELETE FROM core_vectors WHERE vector_id IN
            (SELECT jsonb_array_elements_text(CAST(${JSON.stringify(ids)} AS jsonb)))`.compile(
            db.query,
          ),
        ]
      : [];
  return {
    statements: { upsert: upsertStatements, deleteByIds: deleteStatements },
    async upsert(vectors) {
      const statements = upsertStatements(vectors);
      if (statements.length) await db.batch(statements);
    },
    async deleteByIds(ids) {
      const statements = deleteStatements(ids);
      if (statements.length) await db.batch(statements);
    },
    async query(vector, { topK, objects }) {
      const limit = Math.max(0, Math.min(Math.floor(topK), MAX_VECTOR_MATCHES));
      if (!limit) return [];
      const target = vectorText(vector);
      const filtered = Boolean(objects?.length);
      const statement = {
        sql: nearestSql(filtered),
        parameters: filtered ? [target, limit, objects] : [target, limit],
      };
      const { postgresPlaceOf, runReadOnlyUnit } = await loadPostgres();
      // The handle's `query` keeps its place through a wrapper that spreads the handle.
      const place = postgresPlaceOf(db.query) ?? postgresPlaceOf(db);
      if (!place) throw new Error("pgvectorStore needs a Postgres handle");
      // One unit, so one transaction: the setting, then the query that reads under it.
      const [, result] = await runReadOnlyUnit(place, [
        { sql: ITERATIVE_SCAN, parameters: [] },
        statement,
      ]);
      const rows = (result?.rows ?? []) as NearestRow[];
      return rows.map((row) => ({
        vectorId: row.vector_id,
        score: 1 - Number(row.distance),
        object: row.object_type,
        id: row.record_id,
      }));
    },
    async getVector(id) {
      const { rows } = await sql<{ embedding: string }>`SELECT CAST(embedding AS text) AS embedding
        FROM core_vectors WHERE vector_id = ${id}`.execute(db.query);
      const text = rows[0]?.embedding;
      return text ? (JSON.parse(text) as number[]) : null;
    },
  };
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export interface MemoryVectorStore extends VectorStore {
  readonly size: number;
  ids(): string[];
}

/** An exact, in-memory store: tests and local development with the stand-in models only. */
export function memoryVectorStore(): MemoryVectorStore {
  const vectors = new Map<string, { values: number[]; metadata: VectorMetadata }>();
  return {
    get size() {
      return vectors.size;
    },
    ids: () => [...vectors.keys()],
    async upsert(list) {
      for (const v of list) vectors.set(v.id, { values: v.values, metadata: v.metadata });
    },
    async deleteByIds(ids) {
      for (const id of ids) vectors.delete(id);
    },
    async query(vector, { topK, objects }) {
      return [...vectors.entries()]
        .filter(([, v]) => !objects?.length || objects.includes(v.metadata.object))
        .map(([vectorId, v]) => ({
          vectorId,
          score: cosine(vector, v.values),
          object: v.metadata.object,
          id: v.metadata.id,
        }))
        .sort((a, b) => b.score - a.score || a.vectorId.localeCompare(b.vectorId))
        .slice(0, Math.min(topK, MAX_VECTOR_MATCHES));
    },
    async getVector(id) {
      return vectors.get(id)?.values ?? null;
    },
  };
}
