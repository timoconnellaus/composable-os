// Record embeddings for semantic search (ADR 0154).
//
//   write (pipeline) ──► core_embedding_queue (same batch as the change)
//                              │  drained after the commit (waitUntil) and by the cron
//                              ▼
//   drainEmbeddingQueue: text per record ─► SHA-256 ─► unchanged? skip : embed (batches of ≤100)
//                              ─► core_vectors upsert / delete, core_embedding (hash), dequeue:
//                                 one unit of work (pgvectorStore's statements)
//
// The text is built here, from the live tables, so it is never embedded for a record that is
// deleted, private (`private_to`, or in a private conversation), kept from the whole staff (a
// note's level, ADR 0830), or synced with less than full disclosure: ADR 0112's restricted reads
// are never written at all, and metadata-only, private and kept notes are skipped. A record with nothing to embed has its vector deleted, which is also how an erase
// (ADR 0019) removes vectors.
//
// The seam (`EmbeddingProducer`): today the pipeline enqueues and cos-app drains after the commit;
// stage 5's event queue can call `enqueueEmbeddings` / `drainEmbeddingQueue` from its consumer
// instead, without changing what is embedded or how.
import {
  type CoreDatabase,
  type CrmDb,
  jsonColumn,
  jsonColumnOf,
  jsonRows,
  typed,
} from "@composable-os/db";
import { type Compilable, type CompiledQuery, type Kysely, sql } from "kysely";
import { sortedJson } from "./sorted-json.ts";

type Statement = Compilable | CompiledQuery;

import { getObject, isCoreObject, listObjects } from "../fields/index.ts";
import { notInPrivateConversation } from "../inbox/index.ts";
import type { RecordChange } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import type { ModelRunner } from "./client.ts";
import { type VectorStore, vectorId } from "./vectors.ts";

/** Characters of text per record (the default embedding model reads 512 tokens). */
export const EMBED_TEXT_CHARS = 2000;
/** Texts per model call. */
export const EMBED_BATCH = 100;
/** Queue rows taken per drain round. */
export const DRAIN_BATCH = 100;
/** A queue row that failed this often is left for an admin to look at. */
export const MAX_ATTEMPTS = 8;

/**
 * Operations that queue embeddings themselves (their writes are not RecordChanges the pipeline
 * sees: synced activities, everything an erase touches), so the post-commit drain still runs.
 */
export const SELF_ENQUEUEING: ReadonlySet<string> = new Set([
  "sync.ingest",
  "person.erase",
  "organisation.erase",
  "conversation.setPrivate",
  "message.note",
]);

/** Activity types worth embedding (not `system` posts like "Stage changed"). */
const ACTIVITY_TYPES = ["note", "email", "call", "meeting", "chat"];

/** Fields whose change can change a record's embedding text, per core object. */
const TEXT_FIELDS: Record<string, readonly string[]> = {
  person: [
    "displayName",
    "givenName",
    "familyName",
    "jobTitle",
    "organisationId",
    "location",
    "description",
    "tags",
  ],
  organisation: ["name", "industry", "description", "domains", "primaryDomain", "tags"],
  activity: ["subject", "body", "type", "private", "privateTo", "disclosure", "level"],
  task: ["title", "notes"],
};

/** Is `object` embedded at all? Core objects, and extension objects with a title field. */
export function isEmbeddable(object: string): boolean {
  if (isCoreObject(object)) return object in TEXT_FIELDS;
  const def = getObject(object);
  return Boolean(def?.extension && def.titleField);
}

function extensionTextFields(object: string): { name: string; column: string; label: string }[] {
  const def = getObject(object);
  if (!def) return [];
  const title = def.titleField;
  return def.fields
    .filter((f) => f.type === "text" && f.column && f.name !== "id")
    .filter((f) => f.name === title || !f.readOnly)
    .slice(0, 8)
    .map((f) => ({ name: f.name, column: f.column as string, label: f.label }));
}

/** Would this change alter the record's embedding text? Creates and deletes always do. */
export function changeAffectsEmbedding(change: RecordChange): boolean {
  if (!isEmbeddable(change.object)) return false;
  if (change.action !== "update") return true;
  const fields = isCoreObject(change.object)
    ? TEXT_FIELDS[change.object]
    : extensionTextFields(change.object).map((f) => f.name);
  if (!fields) return false;
  const keys = change.diff
    ? Object.keys(change.diff)
    : [
        ...new Set([...Object.keys(change.before ?? {}), ...Object.keys(change.after ?? {})]),
      ].filter((k) => sortedJson(change.before?.[k]) !== sortedJson(change.after?.[k]));
  return keys.some((k) => fields.includes(k));
}

export interface EmbeddingRef {
  object: string;
  id: string;
}

/**
 * One INSERT queueing `refs` (deduplicated, `json_each` so any number fits one statement).
 * Re-queueing a queued record moves it to the back and resets its attempts.
 */
export function enqueueEmbeddings(
  db: Kysely<CoreDatabase>,
  refs: readonly EmbeddingRef[],
  now: string,
): Statement | null {
  const unique = [...new Map(refs.map((r) => [`${r.object}\u0000${r.id}`, r])).values()];
  if (!unique.length) return null;
  const json = JSON.stringify(unique.map((r) => [r.object, r.id]));
  return sql`
    INSERT INTO core_embedding_queue (object_type, record_id, queued_at, attempts)
    SELECT j.value ->> 0, j.value ->> 1, ${typed(db, now, "timestamptz")}, 0
    FROM ${jsonRows(db, json)}
    WHERE true
    ON CONFLICT (object_type, record_id) DO UPDATE SET queued_at = excluded.queued_at, attempts = 0
  `.compile(db);
}

/**
 * Queues every activity of a conversation, in one statement however many it has: marking it
 * private deletes their vectors at the drain (a private conversation's messages have no text to
 * embed), and unmarking it embeds them again (stage 36, ADR 0740).
 */
export function enqueueConversationEmbeddings(
  db: Kysely<CoreDatabase>,
  conversationId: string,
  now: string,
): Statement {
  return sql`
    INSERT INTO core_embedding_queue (object_type, record_id, queued_at, attempts)
    SELECT 'activity', a.id, ${typed(db, now, "timestamptz")}, 0 FROM core_activity a WHERE a.conversation_id = ${conversationId}
    ON CONFLICT (object_type, record_id) DO UPDATE SET queued_at = excluded.queued_at, attempts = 0
  `.compile(db);
}

/** The pipeline's hook: queue the embeddable records a call changed. Null when there are none. */
export function embeddingQueueStatement(
  db: Kysely<CoreDatabase>,
  changes: readonly RecordChange[],
  now: string,
): Statement | null {
  const refs = changes.filter(changeAffectsEmbedding).map((c) => ({ object: c.object, id: c.id }));
  // A person's job title and organisation come from their affiliations.
  for (const c of changes) {
    if (c.object !== "affiliation") continue;
    for (const snapshot of [c.before, c.after]) {
      const personId = snapshot?.personId;
      if (typeof personId === "string") refs.push({ object: "person", id: personId });
    }
  }
  return enqueueEmbeddings(db, refs, now);
}

const clip = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, EMBED_TEXT_CHARS);
const line = (label: string, value: unknown) =>
  value === null || value === undefined || value === "" ? "" : `${label}: ${String(value)}\n`;

function jsonNames(value: unknown): string {
  try {
    const list = jsonColumn<unknown>(value ?? "[]");
    return Array.isArray(list) ? list.filter((v) => typeof v === "string").join(", ") : "";
  } catch {
    return "";
  }
}

/**
 * The text embedded for each record, by id. Records that are gone, private, metadata-only or
 * empty are absent: their vectors must not exist.
 */
export async function embeddingTexts(
  db: Kysely<CoreDatabase>,
  object: string,
  ids: readonly string[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!ids.length) return out;
  const list = jsonList([...ids]);
  if (object === "person") {
    const rows = await sql<{
      id: string;
      display_name: string;
      job_title: string | null;
      organisation_name: string | null;
      location: string | null;
      tags: string | null;
      description: string | null;
    }>`SELECT p.id, p.display_name, p.job_title, p.organisation_name, p.location, p.tags,
         cp.description
       FROM rec_person p JOIN core_person cp ON cp.id = p.id WHERE p.id IN ${list}`.execute(db);
    for (const r of rows.rows) {
      out.set(
        r.id,
        clip(
          `${r.display_name}\n${line("Title", r.job_title)}${line("Organisation", r.organisation_name)}` +
            `${line("Location", r.location)}${line("Tags", jsonNames(r.tags))}${line("About", r.description)}`,
        ),
      );
    }
  } else if (object === "organisation") {
    const rows = await sql<{
      id: string;
      name: string;
      industry: string | null;
      domains: string | null;
      tags: string | null;
      description: string | null;
    }>`SELECT o.id, o.name, o.industry, o.domains, o.tags, co.description
       FROM rec_organisation o JOIN core_organisation co ON co.id = o.id
       WHERE o.id IN ${list}`.execute(db);
    for (const r of rows.rows) {
      out.set(
        r.id,
        clip(
          `${r.name}\n${line("Industry", r.industry)}${line("Domains", jsonNames(r.domains))}` +
            `${line("Tags", jsonNames(r.tags))}${line("About", r.description)}`,
        ),
      );
    }
  } else if (object === "activity") {
    // core_activity directly, so the private / disclosure rules are explicit here.
    const rows = await sql<{
      id: string;
      type: string;
      subject: string | null;
      body: string | null;
    }>`
      SELECT a.id, a.type, a.subject, a.body FROM core_activity a
      WHERE a.id IN ${list} AND a.deleted_at IS NULL AND a.private_to IS NULL
        AND a.level = 'staff'
        AND (a.disclosure IS NULL OR a.disclosure = 'full')
        AND a.type IN ${jsonList(ACTIVITY_TYPES)}
        AND ${notInPrivateConversation("a")}`.execute(db);
    for (const r of rows.rows) {
      const text = `${r.subject ?? ""}\n${r.body ?? ""}`.trim();
      if (text) out.set(r.id, clip(`${r.type}: ${text}`));
    }
  } else if (object === "task") {
    const rows = await sql<{ id: string; title: string; notes: string | null }>`
      SELECT id, title, notes FROM rec_task WHERE id IN ${list}`.execute(db);
    for (const r of rows.rows) out.set(r.id, clip(`Task: ${r.title}\n${r.notes ?? ""}`));
  } else {
    const def = getObject(object);
    const fields = extensionTextFields(object);
    if (!def?.extension || !fields.length) return out;
    const rows = await sql<Record<string, string | null>>`
      SELECT id, ${sql.join(fields.map((f) => sql`${sql.ref(f.column)} AS ${sql.id(`f_${f.name}`)}`))}
      FROM ${sql.table(def.source)} WHERE id IN ${list}`.execute(db);
    for (const r of rows.rows) {
      const parts = fields
        .map((f, i) => (i === 0 ? (r[`f_${f.name}`] ?? "") : line(f.label, r[`f_${f.name}`])))
        .join("\n");
      const text = clip(`${def.label}: ${parts}`);
      if (text) out.set(String(r.id), text);
    }
  }
  return out;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface EmbeddingDeps {
  db: CrmDb;
  models: ModelRunner;
  vectors: VectorStore;
  clock?: () => Date;
}

export interface DrainResult {
  /** Queue rows taken. */
  taken: number;
  /** Texts sent to the embed role. */
  embedded: number;
  /** Unchanged since the last embedding: nothing sent. */
  unchanged: number;
  /** Vectors deleted (record gone, private, restricted or empty). */
  deleted: number;
  failed: number;
  /** More rows are waiting. */
  more: boolean;
}

/**
 * One round: up to DRAIN_BATCH queued records. Embeds only texts whose hash changed, in batches
 * of EMBED_BATCH; deletes vectors of records with nothing to embed. A failure leaves the rows
 * queued with one more attempt.
 */
export async function drainEmbeddingQueue(deps: EmbeddingDeps): Promise<DrainResult> {
  const { db } = deps;
  const now = (deps.clock?.() ?? new Date()).toISOString();
  const queued = await db.query
    .selectFrom("core_embedding_queue")
    .select(["object_type", "record_id", "queued_at"])
    .where("attempts", "<", MAX_ATTEMPTS)
    .orderBy("attempts")
    .orderBy("queued_at")
    .limit(DRAIN_BATCH + 1)
    .execute();
  const more = queued.length > DRAIN_BATCH;
  const rows = queued.slice(0, DRAIN_BATCH);
  const result: DrainResult = {
    taken: rows.length,
    embedded: 0,
    unchanged: 0,
    deleted: 0,
    failed: 0,
    more,
  };
  if (!rows.length) return result;
  return embedRows(deps, rows, result, now, "queue");
}

/**
 * Embeds records straight from stage 5's record events (ADR 0154 amendment): the event consumer
 * passes a batch of committed changes, and nothing is written to the queue unless the model or
 * the vector store fails, in which case the records are queued for the cron to retry. Changes that do
 * not affect a record's text are skipped; an affiliation change re-embeds its person.
 */
export async function embedRecordEvents(
  deps: EmbeddingDeps,
  changes: readonly {
    object: string;
    id: string;
    action: string;
    diff?: Record<string, unknown>;
  }[],
): Promise<DrainResult> {
  const now = (deps.clock?.() ?? new Date()).toISOString();
  const refs: EmbeddingRef[] = [];
  const affiliations: string[] = [];
  for (const c of changes) {
    if (c.object === "affiliation") {
      affiliations.push(c.id);
      continue;
    }
    const action = (
      { created: "create", updated: "update", deleted: "delete", restored: "restore" } as const
    )[c.action as "created"];
    if (!action) continue;
    const change = { object: c.object, id: c.id, action, ...(c.diff ? { diff: c.diff } : {}) };
    if (changeAffectsEmbedding(change as RecordChange)) refs.push({ object: c.object, id: c.id });
  }
  if (affiliations.length) {
    const people = await deps.db.query
      .selectFrom("core_affiliation")
      .select("person_id")
      .where("id", "in", jsonList([...new Set(affiliations)].slice(0, 500)))
      .execute();
    for (const p of people) refs.push({ object: "person", id: p.person_id });
  }
  const unique = [...new Map(refs.map((r) => [`${r.object}\u0000${r.id}`, r])).values()];
  const result: DrainResult = {
    taken: unique.length,
    embedded: 0,
    unchanged: 0,
    deleted: 0,
    failed: 0,
    more: false,
  };
  if (!unique.length) return result;
  // Same work as a drain round, DRAIN_BATCH records at a time.
  for (let i = 0; i < unique.length; i += DRAIN_BATCH) {
    const rows = unique
      .slice(i, i + DRAIN_BATCH)
      .map((r) => ({ object_type: r.object, record_id: r.id, queued_at: now }));
    const part = await embedRows(
      deps,
      rows,
      { taken: rows.length, embedded: 0, unchanged: 0, deleted: 0, failed: 0, more: false },
      now,
      "direct",
    );
    result.embedded += part.embedded;
    result.unchanged += part.unchanged;
    result.deleted += part.deleted;
    result.failed += part.failed;
  }
  return result;
}

async function embedRows(
  deps: EmbeddingDeps,
  rows: readonly { object_type: string; record_id: string; queued_at: string }[],
  result: DrainResult,
  now: string,
  source: "queue" | "direct",
): Promise<DrainResult> {
  const { db } = deps;
  const byObject = new Map<string, string[]>();
  for (const r of rows)
    byObject.set(r.object_type, [...(byObject.get(r.object_type) ?? []), r.record_id]);
  const texts = new Map<string, string>();
  for (const [object, ids] of byObject) {
    const found = isEmbeddable(object) ? await embeddingTexts(db.query, object, ids) : new Map();
    for (const [id, text] of found) texts.set(`${object}\u0000${id}`, text);
  }
  const existing = await sql<{
    object_type: string;
    record_id: string;
    text_hash: string;
    vector_id: string;
  }>`
    SELECT e.object_type, e.record_id, e.text_hash, e.vector_id FROM core_embedding e
    JOIN ${jsonRows(
      db.query,
      rows.map((r) => [r.object_type, r.record_id]),
    )}
      ON e.object_type = j.value ->> 0 AND e.record_id = j.value ->> 1
  `.execute(db.query);
  const state = new Map(existing.rows.map((e) => [`${e.object_type}\u0000${e.record_id}`, e]));

  // The model id is part of the hash: switching the embed role re-embeds everything once.
  const roles = await deps.models.roles?.();
  const model = roles ? `${roles.embed.provider}:${roles.embed.model}` : "embed";
  const toEmbed: {
    key: string;
    object: string;
    id: string;
    text: string;
    hash: string;
    vectorId: string;
  }[] = [];
  const toDelete: { object: string; id: string; vectorId: string }[] = [];
  for (const r of rows) {
    const key = `${r.object_type}\u0000${r.record_id}`;
    const text = texts.get(key);
    const vid = state.get(key)?.vector_id ?? (await vectorId(r.object_type, r.record_id));
    if (!text) {
      toDelete.push({ object: r.object_type, id: r.record_id, vectorId: vid });
      continue;
    }
    const hash = await sha256(`${model}\n${text}`);
    if (state.get(key)?.text_hash === hash) {
      result.unchanged += 1;
      continue;
    }
    toEmbed.push({ key, object: r.object_type, id: r.record_id, text, hash, vectorId: vid });
  }

  const statements: Statement[] = [];
  const inUnit = deps.vectors.statements;
  const dequeue = (
    list: readonly { object_type: string; record_id: string; queued_at: string }[],
  ) => {
    if (!list.length) return;
    // Only rows not re-queued meanwhile (queued_at unchanged).
    statements.push(
      sql`DELETE FROM core_embedding_queue WHERE (object_type, record_id, queued_at) IN
        (SELECT j.value ->> 0, j.value ->> 1, ${sql`CAST(j.value ->> 2 AS timestamptz)`}
         FROM ${jsonRows(
           db.query,
           list.map((r) => [r.object_type, r.record_id, r.queued_at]),
         )})`.compile(db.query),
    );
  };
  try {
    if (toDelete.length) {
      const ids = toDelete.map((d) => d.vectorId);
      // A store in the client's database deletes in this unit of work, with the bookkeeping rows.
      if (inUnit) statements.push(...inUnit.deleteByIds(ids));
      else await deps.vectors.deleteByIds(ids);
      result.deleted = toDelete.length;
      statements.push(
        sql`DELETE FROM core_embedding WHERE (object_type, record_id) IN
          (SELECT j.value ->> 0, j.value ->> 1
           FROM ${jsonRows(
             db.query,
             toDelete.map((d) => [d.object, d.id]),
           )})`.compile(db.query),
      );
    }
    for (let i = 0; i < toEmbed.length; i += EMBED_BATCH) {
      const batch = toEmbed.slice(i, i + EMBED_BATCH);
      if (!deps.models.embed) throw new Error("The model runner cannot embed");
      const { vectors } = await deps.models.embed(batch.map((b) => b.text));
      const upserts = batch.map((b, j) => ({
        id: b.vectorId,
        values: vectors[j] ?? [],
        metadata: { object: b.object, id: b.id },
      }));
      if (inUnit) statements.push(...inUnit.upsert(upserts));
      else await deps.vectors.upsert(upserts);
      result.embedded += batch.length;
      // One JSON parameter, so a batch of any size stays under the 100 bound variables.
      const json = JSON.stringify(batch.map((b) => [b.object, b.id, b.vectorId, b.hash]));
      statements.push(
        sql`INSERT INTO core_embedding (object_type, record_id, vector_id, text_hash, model, embedded_at)
          SELECT j.value ->> 0, j.value ->> 1, j.value ->> 2, j.value ->> 3, ${model},
            ${typed(db.query, now, "timestamptz")}
          FROM ${jsonRows(db.query, json)} WHERE true
          ON CONFLICT (object_type, record_id) DO UPDATE SET text_hash = excluded.text_hash,
            vector_id = excluded.vector_id, model = excluded.model, embedded_at = excluded.embedded_at`.compile(
          db.query,
        ),
      );
    }
    if (source === "queue") dequeue(rows);
  } catch (error) {
    console.error("embedding drain failed", error);
    result.failed = rows.length - result.embedded - result.deleted - result.unchanged;
    // What succeeded before the failure is kept: each vector with its bookkeeping row.
    statements.push(...failed());
  }
  if (!statements.length) return result;
  try {
    await db.batch(statements);
  } catch (error) {
    // Only a store in this unit of work fails here for its vectors: nothing was written, so the
    // rows are left as a failed round leaves them.
    if (!inUnit) throw error;
    console.error("embedding drain failed", error);
    result.failed = rows.length - result.unchanged;
    result.embedded = 0;
    result.deleted = 0;
    const retry = failed();
    if (retry.length) await db.batch(retry);
  }
  return result;

  /** What a failed round writes: the rows queued again (direct) or one attempt more (queue). */
  function failed(): Statement[] {
    if (source === "direct") {
      // Straight from events: queue the batch so the cron retries it.
      const retry = enqueueEmbeddings(
        db.query,
        rows.map((r) => ({ object: r.object_type, id: r.record_id })),
        now,
      );
      return retry ? [retry] : [];
    }
    return [
      sql`UPDATE core_embedding_queue SET attempts = attempts + 1 WHERE (object_type, record_id) IN
        (SELECT j.value ->> 0, j.value ->> 1
         FROM ${jsonRows(
           db.query,
           rows.map((r) => [r.object_type, r.record_id]),
         )})`.compile(db.query),
    ];
  }
}

/** Drains until the queue is empty or `maxRounds` is reached (cron catch-up). */
export async function drainAllEmbeddings(
  deps: EmbeddingDeps,
  maxRounds = 20,
): Promise<DrainResult & { rounds: number }> {
  const total = {
    taken: 0,
    embedded: 0,
    unchanged: 0,
    deleted: 0,
    failed: 0,
    more: false,
    rounds: 0,
  };
  for (let round = 0; round < maxRounds; round++) {
    const r = await drainEmbeddingQueue(deps);
    total.rounds += 1;
    total.taken += r.taken;
    total.embedded += r.embedded;
    total.unchanged += r.unchanged;
    total.deleted += r.deleted;
    total.failed += r.failed;
    total.more = r.more;
    if (!r.more || r.failed) break;
  }
  return total;
}

/** core_settings key: how far the one-time backfill has got through core_search_docs. */
export const EMBEDDING_BACKFILL_SETTING = "embedding_backfill";
const BACKFILL_PAGE = 500;

/**
 * Queues records that have never been embedded (existing data at upgrade time), one page of
 * core_search_docs per call, by rowid cursor, until it reaches the end. Later changes arrive
 * through the queue, so this is a one-time walk, not a recurring scan.
 */
export async function backfillEmbeddingQueue(
  db: CrmDb,
  now: string,
): Promise<{ queued: number; done: boolean }> {
  const setting = await db.query
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", EMBEDDING_BACKFILL_SETTING)
    .executeTakeFirst();
  const state = setting
    ? jsonColumnOf<{ after: number; done: boolean }>(db.query, setting.value)
    : { after: 0, done: false };
  if (state.done) return { queued: 0, done: true };
  const objects = listObjects()
    .map((o) => o.name)
    .filter(isEmbeddable);
  const docs = await db.query
    .selectFrom("core_search_docs as d")
    .leftJoin("core_embedding as e", (j) =>
      j.onRef("e.object_type", "=", "d.object_type").onRef("e.record_id", "=", "d.record_id"),
    )
    .select(["d.id", "d.object_type", "d.record_id", "e.record_id as embedded"])
    .where("d.id", ">", state.after)
    .orderBy("d.id")
    .limit(BACKFILL_PAGE)
    .execute();
  const refs = docs
    .filter((d) => d.embedded === null && objects.includes(d.object_type))
    .map((d) => ({ object: d.object_type, id: d.record_id }));
  const next = {
    after: docs.at(-1)?.id ?? state.after,
    done: docs.length < BACKFILL_PAGE,
  };
  const value = JSON.stringify(next);
  const statements: Statement[] = [
    db.query
      .insertInto("core_settings")
      .values({ key: EMBEDDING_BACKFILL_SETTING, value, updated_at: now, updated_by: null })
      .onConflict((oc) => oc.column("key").doUpdateSet({ value, updated_at: now })),
  ];
  const enqueue = enqueueEmbeddings(db.query, refs, now);
  if (enqueue) statements.unshift(enqueue);
  await db.batch(statements);
  return { queued: refs.length, done: next.done };
}
