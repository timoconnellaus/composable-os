// The builder's preview copy and its draft scope (stage 87 step 2, ADR 1091).
//
// A business's builder runs its app on a copy of its own data. The copy is a second database: on a
// host of many clients a second `ClientDb` object for the client, named apart from its live one
// (`draft:<client>`), opened only through cos-client-db's `ClientDbQueries` with a proof of the
// copy; on a single-client deployment a second D1 database bound as `DRAFT_DB`. Either way it is
// filled from live by ADR 0614's export and import, and thrown away at Publish and Discard. On a
// host of many clients the export is a snapshot taken in one pass inside live's object
// (`ClientDb.snapshot`, `fillCopyFromSnapshot`: live's calls wait only for the read), or for a
// database too large for one, the export under live's hold (`fillCopy`).
//
// A **draft scope** is the client's environment with the copy as its `DB` and every other store
// the scope reaches given the draft's own part:
// - files (BLOBS) and key-value (OAUTH_KV): written under `draft/`, read from there and then, where
//   the draft has none, from live's;
// - search (VECTORIZE): its own namespace, a query answered from it and from live's;
// - queues and Workflows: each message and instance stamped as the draft's, so its consumer and
//   its run act on the copy again (`draftMessageOf`, `draftParamsOf`);
// - live-update rooms and the code gate: objects named under `draft/`;
// - Worker Loader: ids under `draft:`, so no warm isolate is shared with live;
// - the runner: called as the draft (`callAsDraft`, `callDraft`), so its work is in a draft scope
//   too.
// Durable Objects that hold a client's work (the Assistant, agent jobs, the builder) and the video
// host are not in a draft scope at all. **Nothing sends from a draft**: every gatekeeper, and the
// integration host that holds each connection's account, is replaced by one that refuses every
// call and records it in the copy (`core_build_would_send`), so the preview can say "would have
// sent: …" where it happened.
//
// Exported as `@composable-os/db/client-draft`.
import { sql } from "kysely";
import { keepVectorsApart, RUNNER_METHODS } from "./client-bindings.ts";
import type { ClientDbSnapshot } from "./client-db.ts";
import type { ClientDbTarget } from "./client-db-service.ts";
import { ENV_NAME_PATTERNS, ENV_NAMES } from "./client-env-names.ts";
import { type CrmDb, createCrmDb } from "./handle.ts";
import { createPostgresCrmDb, type PostgresConnection, postgresPlaceOf } from "./postgres.ts";
import { copySchema, dropSchemaCopy, singleClientDraftSchema } from "./postgres-draft.ts";
import { type ClientId, validateClientId } from "./registry.ts";
import {
  type ExportHold,
  type ExportPart,
  emptyDatabase,
  exportDatabase,
  importDatabase,
  SqlExportError,
  schemaRows,
} from "./sql-export.ts";

// --- The copy ----------------------------------------------------------------------------------

/** What a client's copy's object is named: never a client id, which holds no `:`. */
export const COPY_NAME_PREFIX = "draft:";

/** The name of `client`'s preview copy's `ClientDb` object. */
export function copyObjectName(client: string): string {
  return `${COPY_NAME_PREFIX}${validateClientId(client)}`;
}

/** What filling a copy took: what ADR 1091 records for the demo gym and a 50 MB database. */
export interface CopyFilled {
  /** When the copy was filled. */
  filledAt: string;
  /** How long live refused writes while it was read: 0 where nothing held it. */
  heldMs: number;
  /** How long the whole fill took, emptying the old copy included. */
  tookMs: number;
  /** How many parts the export was taken in. */
  parts: number;
  /** How many times it was taken (a fill whose import failed its checks is taken again). */
  attempts: number;
  /**
   * How live was read: `snapshot`, in one pass inside its object while its other calls wait
   * (`ClientDb.snapshot`); `export`, ADR 0614's export under its hold (a database too large for a
   * snapshot); `unheld`, a single-client deployment's D1; `schema`, on Postgres, a copy of the
   * client's schema made inside the database under the client's lock (`copySchema`, stage 67).
   */
  method: "snapshot" | "export" | "unheld" | "schema";
  /** The copy's bookmark once filled (Undo restores it), or null where there is none. */
  bookmark: string | null;
}

/**
 * A client's preview copy, as the client's own environment holds it (`previewCopyOf`): fill it
 * from live, throw it away, put it back to a bookmark, and the draft scope's environment over it.
 */
export interface PreviewCopy {
  /** Empties the copy, then fills it from live. */
  fill(): Promise<CopyFilled>;
  /** Throws the copy away: its tables, and its object's own records. */
  discard(): Promise<void>;
  /**
   * Puts the copy back to `bookmark` (point-in-time recovery). False where that is not available
   * (local workerd, D1 through its binding): the caller fills a new copy instead.
   */
  restore(bookmark: string): Promise<boolean>;
  /** The draft scope: the client's environment with the copy as its database. */
  environment<E extends object>(): E;
}

/** How a fill holds live still: a client database's hold, or nothing (single-client D1). */
export type CopyHold = ExportHold | "unheld";

/** How many times an unheld fill is taken before it gives up. */
export const UNHELD_FILL_ATTEMPTS = 3;

/**
 * Fills `copy` from `live`: empties it, then exports live and imports each part as it comes, so
 * no more than one part is held in memory. The schema the import must arrive at is live's own,
 * read once the export is in (a migration between the two refuses the import, which is taken
 * again). With a hold, live refuses writes from the first part to the last; unheld (a
 * single-client deployment's D1, which the host cannot hold), an import that fails its checks is
 * taken again, up to `attempts` times.
 */
export async function fillCopy(
  live: D1Database,
  copy: D1Database,
  options: { hold: CopyHold; attempts?: number; maxBytes?: number; now?: () => number },
): Promise<Omit<CopyFilled, "bookmark">> {
  const now = options.now ?? Date.now;
  const attempts = options.hold === "unheld" ? (options.attempts ?? UNHELD_FILL_ATTEMPTS) : 1;
  const started = now();
  let last: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    await emptyDatabase(copy);
    const held = { from: 0, until: 0 };
    const hold: ExportHold | "unheld" =
      options.hold === "unheld" ? "unheld" : timedHold(options.hold, now, held);
    try {
      const { parts } = await importDatabase(
        copy,
        exportDatabase(live, {
          hold,
          ...(options.maxBytes !== undefined ? { maxBytes: options.maxBytes } : {}),
        }),
        { expectedSchema: () => schemaRows(live) },
      );
      return {
        filledAt: new Date(now()).toISOString(),
        heldMs: held.from ? (held.until || now()) - held.from : 0,
        tookMs: now() - started,
        parts,
        attempts: attempt,
        method: options.hold === "unheld" ? "unheld" : "export",
      };
    } catch (error) {
      last = error;
      if (!(error instanceof SqlExportError)) break;
    }
  }
  await emptyDatabase(copy).catch(() => {});
  throw last instanceof Error ? last : new Error(String(last));
}

/** What a live client database offers a copy's fill: a snapshot, a part at a time. */
export interface SnapshotSource {
  snapshot(): Promise<ClientDbSnapshot>;
  snapshotPart(
    id: string,
    index: number,
  ): Promise<{ ok: true; part: ExportPart } | { ok: false; error: string }>;
}

/**
 * Fills `copy` from a snapshot of live taken in one pass inside its object (`ClientDb.snapshot`,
 * the spec's in-object copy): live's other calls wait only while it is read, and the copy is
 * written afterwards, a part at a time. Null when live refuses a snapshot (its export is larger
 * than a snapshot holds): the caller then fills it with ADR 0614's export under a hold. The
 * schema the import must arrive at is live's, read in the same pass.
 */
export async function fillCopyFromSnapshot(
  copy: D1Database,
  source: SnapshotSource,
  now: () => number = Date.now,
): Promise<Omit<CopyFilled, "bookmark"> | null> {
  const started = now();
  await emptyDatabase(copy);
  const snapshot = await source.snapshot();
  if (!snapshot.ok) return null;
  async function* parts(id: string, count: number) {
    for (let index = 0; index < count; index += 1) {
      const got = await source.snapshotPart(id, index);
      if (!got.ok) throw new SqlExportError(got.error);
      yield got.part;
    }
  }
  try {
    await importDatabase(copy, parts(snapshot.id, snapshot.parts), {
      expectedSchema: async () => snapshot.schema,
    });
  } catch (error) {
    await emptyDatabase(copy).catch(() => {});
    throw error;
  }
  return {
    filledAt: new Date(now()).toISOString(),
    heldMs: snapshot.heldMs,
    tookMs: now() - started,
    parts: snapshot.parts,
    attempts: 1,
    method: "snapshot",
  };
}

/** `hold`, with when it was taken and when it was let go written to `held`. */
function timedHold(
  hold: ExportHold,
  now: () => number,
  held: { from: number; until: number },
): ExportHold {
  return {
    async begin() {
      const token = await hold.begin();
      held.from = now();
      return token;
    },
    renew: (token) => hold.renew(token),
    async end(token) {
      await hold.end(token);
      held.until = now();
    },
  };
}

/** A bookmark that is no bookmark: what local workerd answers `getCurrentBookmark()` with. */
export function isEmptyBookmark(bookmark: string | null | undefined): boolean {
  return !bookmark || /^0+(?:-0+)*$/.test(bookmark.replaceAll(/[^0-9a-f-]/gi, ""));
}

// --- Which environments are draft scopes ---------------------------------------------------------

/** Each draft scope's environment, and the client's live environment it was made over. */
const liveOfDraft = new WeakMap<object, object>();

/** Whether `env` is a draft scope's environment: the preview's copy is its database. */
export function isDraftScope(env: object): boolean {
  return liveOfDraft.has(env);
}

/** Marks `copy` (a copy of `env` with something added) as the draft scope `env` is, if it is. */
export function adoptDraftMark(copy: object, env: object): void {
  const live = liveOfDraft.get(env);
  if (live) liveOfDraft.set(copy, live);
}

/** The live environment a draft scope's was made over, or null when `env` is none. */
export function liveEnvironmentOf(env: object): object | null {
  return liveOfDraft.get(env) ?? null;
}

/** What a client's environment holds its preview copy under, on a host of many clients. */
export const PREVIEW_COPY_NAME = "COS_PREVIEW_COPY";

/** The single-client deployment's copy on D1: a second D1 database. */
export const DRAFT_DB_NAME = "DRAFT_DB";

const singleClientCopies = new WeakMap<object, PreviewCopy>();

/**
 * The preview copy of `env`'s client: the one its environment holds on a host of many clients,
 * a single-client deployment's (the `DRAFT_DB` on D1; on Postgres a schema beside its own,
 * `singleClientDraftSchema`), or null (no copy can be made here, or `env` is itself a draft
 * scope: a draft never fills or throws away its own copy).
 */
export function previewCopyOf(env: object): PreviewCopy | null {
  if (isDraftScope(env)) return null;
  const own = (env as Record<string, unknown>)[PREVIEW_COPY_NAME];
  if (own && typeof own === "object") return own as PreviewCopy;
  // A client's environment on a host of many clients holds its copy, or has none.
  if ((env as { COS_CLIENT_ID?: unknown }).COS_CLIENT_ID !== undefined) return null;
  const bindings = env as { DB?: D1Database | CrmDb; DRAFT_DB?: D1Database };
  if (!bindings.DB) return null;
  const place = postgresPlaceOf(bindings.DB);
  if (!place && !bindings.DRAFT_DB) return null;
  let copy = singleClientCopies.get(env);
  if (!copy) {
    copy = place
      ? previewCopyOverSchema(
          {
            connection: place.connection,
            source: place.schema,
            draft: singleClientDraftSchema(place.schema),
          },
          (database) => buildDraftEnvironment(env, { database, client: null }),
        )
      : singleClientCopy(env, bindings.DB as D1Database, bindings.DRAFT_DB as D1Database);
    singleClientCopies.set(env, copy);
  }
  return copy;
}

/** A preview copy on Postgres: the schema it is made in, beside the schema it copies. */
export interface SchemaCopyPart {
  connection: PostgresConnection;
  /** The client's own schema (a single-client deployment's, or `c_<client id>` on a fleet). */
  source: string;
  /** The copy's schema (`d_<client id>`, `draftSchemaName`; `singleClientDraftSchema`). */
  draft: string;
}

/**
 * A client's preview copy on Postgres (stage 67 step 11's `copySchema`): filled by copying the
 * client's schema inside the database in one unit holding the client's lock (an old copy is
 * replaced in the same unit), thrown away by dropping it, never restored to a bookmark (there is
 * none per schema: the caller fills a new copy). `scope` makes the draft scope over the copy's
 * handle, the first time it is asked for.
 */
export function previewCopyOverSchema(
  part: SchemaCopyPart,
  scope: (database: CrmDb) => object,
): PreviewCopy {
  const { connection, source, draft } = part;
  let made: object | null = null;
  return Object.freeze({
    async fill(): Promise<CopyFilled> {
      const copied = await copySchema(connection, source, draft);
      return {
        filledAt: copied.filledAt,
        heldMs: copied.heldMs,
        tookMs: copied.tookMs,
        parts: 1,
        attempts: copied.attempts,
        method: "schema",
        bookmark: null,
      };
    },
    discard: () => dropSchemaCopy(connection, draft),
    restore: async () => false,
    environment<E extends object>(): E {
      made ??= scope(createPostgresCrmDb({ connection, schema: draft }));
      return made as E;
    },
  });
}

/** A single-client deployment's copy: `DRAFT_DB`, filled unheld, with no bookmarks. */
function singleClientCopy(env: object, live: D1Database, draft: D1Database): PreviewCopy {
  let scope: object | null = null;
  return Object.freeze({
    async fill() {
      const filled = await fillCopy(live, draft, { hold: "unheld" });
      return { ...filled, bookmark: null };
    },
    async discard() {
      await emptyDatabase(draft);
    },
    // D1's point-in-time recovery is its REST API's, not the binding's: a new copy instead.
    restore: async () => false,
    environment<E extends object>(): E {
      scope ??= buildDraftEnvironment(env, { database: draft, client: null });
      return scope as E;
    },
  });
}

// --- Refusing what sends -------------------------------------------------------------------------

/** What a gatekeeper call made in a draft scope throws: nothing sends from a draft. */
export class WouldHaveSentError extends Error {
  override name = "WouldHaveSentError";
}

/** A gatekeeper call refused in a draft scope, as `core_build_would_send` records it. */
export interface WouldHaveSent {
  target: string;
  method: string;
  words: string;
}

/** The words for a refused call: `would have sent: send to sam@example.com`. */
export function wouldHaveSentWords(method: string, args: readonly unknown[]): string {
  const first = (args[0] ?? null) as Record<string, unknown> | null;
  // An integration host's `call` names the gatekeeper's own method and its arguments.
  const inner = typeof first?.method === "string" ? first.method : null;
  const innerArgs = Array.isArray(first?.args) ? (first?.args as unknown[]) : [];
  const detail = (innerArgs[0] ?? first ?? null) as Record<string, unknown> | null;
  const to = detail && typeof detail === "object" ? detail.to : undefined;
  const subject = detail && typeof detail === "object" ? detail.subject : undefined;
  const addressees = Array.isArray(to) ? to.filter((t) => typeof t === "string").join(", ") : to;
  const what = inner ?? method;
  return [
    `would have sent: ${what}`,
    typeof addressees === "string" && addressees ? ` to ${addressees}` : "",
    typeof subject === "string" && subject ? ` ("${subject.slice(0, 120)}")` : "",
  ]
    .join("")
    .slice(0, 500);
}

/**
 * Records a refused call in the copy (a D1 binding, or the copy's handle on Postgres); a failure to
 * record never hides the refusal.
 */
export async function recordWouldHaveSent(
  db: D1Database | CrmDb,
  refused: WouldHaveSent,
): Promise<void> {
  try {
    await sql`INSERT INTO core_build_would_send (id, at, target, method, words)
      VALUES (${crypto.randomUUID()}, ${new Date().toISOString()}, ${refused.target},
        ${refused.method}, ${refused.words})`.execute(createCrmDb(db).query);
  } catch (error) {
    console.warn("cos.draft.would_send_unrecorded", String(error).slice(0, 200));
  }
}

/** The calls a draft scope made that it was refused, newest first (the preview shows them). */
export async function wouldHaveSent(
  db: D1Database | CrmDb,
  limit = 50,
): Promise<(WouldHaveSent & { id: string; at: string })[]> {
  const { rows } = await sql<WouldHaveSent & { id: string; at: string }>`
    SELECT id, at, target, method, words FROM core_build_would_send
    ORDER BY at DESC, id LIMIT ${Math.max(1, Math.min(500, Math.floor(limit)))}`.execute(
    createCrmDb(db).query,
  );
  return [...rows];
}

type Recorder = (refused: WouldHaveSent) => Promise<void>;

/**
 * A stub every method of which refuses: it records the call and throws `WouldHaveSentError`. It
 * passes nothing through to anything; it is not thenable, so awaiting it is not a call.
 */
function refusingStub(target: string, record: Recorder): object {
  return new Proxy(Object.freeze({}), {
    get(_object, property) {
      if (typeof property !== "string" || property === "then") return undefined;
      return async (...args: unknown[]) => {
        const words = wouldHaveSentWords(property, args);
        await record({ target, method: property, words });
        throw new WouldHaveSentError(words);
      };
    },
    has: () => false,
    set: () => false,
    defineProperty: () => false,
  });
}

/** A Durable Object namespace whose every object refuses (the integration host in a draft). */
function refusingNamespace(target: string, record: Recorder): DurableObjectNamespace {
  const ids = new WeakMap<object, string>();
  const id = (name: unknown) => {
    const token = Object.freeze({ toString: () => `draft:${String(name)}` });
    ids.set(token, String(name));
    return token as unknown as DurableObjectId;
  };
  return Object.freeze({
    idFromName: (name: string) => id(name),
    idFromString: () => {
      throw new WouldHaveSentError("would have sent: nothing is reached from a draft");
    },
    newUniqueId: () => {
      throw new WouldHaveSentError("would have sent: nothing is reached from a draft");
    },
    get: (object: DurableObjectId) =>
      refusingStub(`${target}:${ids.get(object as unknown as object) ?? "?"}`, record),
    getByName: (name: string) => refusingStub(`${target}:${name}`, record),
  }) as unknown as DurableObjectNamespace;
}

// --- The draft's own part of each store ----------------------------------------------------------

/** Where a draft's own files and keys are, under the live part's. */
export const DRAFT_PREFIX = "draft/";

function ownKey(key: unknown): string {
  if (typeof key !== "string" || key.length === 0)
    throw new RangeError("A key is a non-empty string");
  if (key.startsWith("/")) throw new RangeError("A key is relative: no leading /");
  return key;
}

/** A merged listing's cursor: the last key given, opaque to the caller. */
const encodeAfter = (key: string) => `draft~${btoa(encodeURIComponent(key))}`;
function decodeAfter(cursor: unknown): string | undefined {
  if (cursor === undefined || cursor === null || cursor === "") return undefined;
  if (typeof cursor !== "string" || !cursor.startsWith("draft~")) {
    throw new RangeError("This cursor was not made by this draft's listing");
  }
  return decodeURIComponent(atob(cursor.slice("draft~".length)));
}

function viewOf<T extends R2Object>(object: T, key: string): T {
  return new Proxy(object, {
    get(target, property, receiver) {
      if (property === "key") return key;
      const value = Reflect.get(target, property, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/**
 * Files in a draft scope: written under `draft/` of the live part (`live` is the client's own
 * view of the bucket, or a single-client deployment's bucket), read from there and, where the
 * draft has none, from live's. A delete deletes only the draft's own; a listing is the two merged,
 * the draft's own winning, live's `draft/` never shown.
 */
export function draftBucket(live: R2Bucket): R2Bucket {
  const own = (k: unknown) => `${DRAFT_PREFIX}${ownKey(k)}`;
  const strip = (key: string) =>
    key.startsWith(DRAFT_PREFIX) ? key.slice(DRAFT_PREFIX.length) : key;
  const shown = <T extends R2Object>(object: T | null): T | null =>
    object ? viewOf(object, strip(object.key)) : null;
  const ownUpload = (upload: R2MultipartUpload): R2MultipartUpload => ({
    key: strip(upload.key),
    uploadId: upload.uploadId,
    uploadPart: (n, value, options) => upload.uploadPart(n, value, options),
    abort: () => upload.abort(),
    complete: async (parts) => viewOf(await upload.complete(parts), strip(upload.key)),
  });
  return Object.freeze({
    head: async (k: string) => shown(await live.head(own(k))) ?? (await live.head(ownKey(k))),
    get: (async (k: string, options?: R2GetOptions) =>
      shown(await live.get(own(k), options)) ??
      (await live.get(ownKey(k), options))) as R2Bucket["get"],
    put: (async (
      k: string,
      value: Parameters<R2Bucket["put"]>[1],
      options?: Parameters<R2Bucket["put"]>[2],
    ) => shown(await live.put(own(k), value, options))) as R2Bucket["put"],
    createMultipartUpload: async (k: string, options?: R2MultipartOptions) =>
      ownUpload(await live.createMultipartUpload(own(k), options)),
    resumeMultipartUpload: (k: string, uploadId: string) =>
      ownUpload(live.resumeMultipartUpload(own(k), uploadId)),
    delete: async (keys: string | string[]) =>
      live.delete(Array.isArray(keys) ? keys.map(own) : own(keys)),
    list: async (options?: R2ListOptions) => {
      const limit = Math.max(1, Math.min(1000, options?.limit ?? 1000));
      const after = decodeAfter(options?.cursor) ?? options?.startAfter;
      const prefix = options?.prefix ?? "";
      const base = {
        limit,
        ...(options?.delimiter !== undefined ? { delimiter: options.delimiter } : {}),
        ...(options?.include !== undefined ? { include: options.include } : {}),
      };
      const [mine, theirs] = await Promise.all([
        live.list({
          ...base,
          prefix: `${DRAFT_PREFIX}${prefix}`,
          ...(after !== undefined ? { startAfter: `${DRAFT_PREFIX}${after}` } : {}),
        }),
        live.list({
          ...base,
          ...(prefix ? { prefix } : {}),
          ...(after !== undefined ? { startAfter: after } : {}),
        }),
      ]);
      const byKey = new Map<string, R2Object>();
      for (const object of theirs.objects) {
        if (!object.key.startsWith(DRAFT_PREFIX)) byKey.set(object.key, object);
      }
      for (const object of mine.objects)
        byKey.set(strip(object.key), viewOf(object, strip(object.key)));
      const keys = [...byKey.keys()].sort();
      const objects = keys.slice(0, limit).map((key) => byKey.get(key) as R2Object);
      const prefixes = [
        ...new Set([
          ...mine.delimitedPrefixes.map(strip),
          ...theirs.delimitedPrefixes.filter((p) => !p.startsWith(DRAFT_PREFIX)),
        ]),
      ].sort();
      const more = keys.length > limit || mine.truncated || theirs.truncated;
      const last = objects.at(-1)?.key;
      return more && last !== undefined
        ? { objects, delimitedPrefixes: prefixes, truncated: true, cursor: encodeAfter(last) }
        : { objects, delimitedPrefixes: prefixes, truncated: false };
    },
  }) as unknown as R2Bucket;
}

/**
 * Key-value in a draft scope: written under `draft/`, read from there and then from live's. A
 * listing is the draft's own then live's, each page by its own cursor.
 */
export function draftKeyValue(live: KVNamespace): KVNamespace {
  const own = (k: unknown) => `${DRAFT_PREFIX}${ownKey(k)}`;
  const read =
    (method: "get" | "getWithMetadata") =>
    async (k: string | string[], options?: unknown): Promise<unknown> => {
      const call = live[method] as (k: string | string[], o?: unknown) => Promise<unknown>;
      const empty = (value: unknown) =>
        value === null ||
        (method === "getWithMetadata" && (value as { value: unknown } | null)?.value === null);
      if (Array.isArray(k)) {
        const keys = k.map(ownKey);
        const mine = (await call.call(live, keys.map(own), options)) as Map<string, unknown>;
        const missing = keys.filter((key) => empty(mine.get(own(key)) ?? null));
        const theirs = missing.length
          ? ((await call.call(live, missing, options)) as Map<string, unknown>)
          : new Map<string, unknown>();
        return new Map(
          keys.map((key) => {
            const value = mine.get(own(key)) ?? null;
            return [key, empty(value) ? (theirs.get(key) ?? null) : value];
          }),
        );
      }
      const value = await call.call(live, own(k), options);
      return empty(value) ? call.call(live, ownKey(k), options) : value;
    };
  return Object.freeze({
    get: read("get"),
    getWithMetadata: read("getWithMetadata"),
    put: (k: string, value: Parameters<KVNamespace["put"]>[1], options?: KVNamespacePutOptions) =>
      live.put(own(k), value, options),
    delete: (k: string) => live.delete(own(k)),
    list: async (options?: KVNamespaceListOptions) => {
      const cursor = decodeKvCursor(options?.cursor);
      const prefix = options?.prefix ?? "";
      const limit = options?.limit;
      if (cursor.phase === "own") {
        const page = await live.list({
          prefix: `${DRAFT_PREFIX}${prefix}`,
          ...(limit !== undefined ? { limit } : {}),
          ...(cursor.cursor ? { cursor: cursor.cursor } : {}),
        });
        const keys = page.keys.map((key) => ({
          ...key,
          name: key.name.slice(DRAFT_PREFIX.length),
        }));
        const next = page.list_complete
          ? encodeKvCursor({ phase: "live" })
          : encodeKvCursor({ phase: "own", cursor: page.cursor });
        return { keys, list_complete: false, cursor: next, cacheStatus: null };
      }
      const page = await live.list({
        ...(prefix ? { prefix } : {}),
        ...(limit !== undefined ? { limit } : {}),
        ...(cursor.cursor ? { cursor: cursor.cursor } : {}),
      });
      const keys = page.keys.filter((key) => !key.name.startsWith(DRAFT_PREFIX));
      return page.list_complete
        ? { keys, list_complete: true, cacheStatus: null }
        : {
            keys,
            list_complete: false,
            cursor: encodeKvCursor({ phase: "live", cursor: page.cursor }),
            cacheStatus: null,
          };
    },
  }) as unknown as KVNamespace;
}

interface KvCursor {
  phase: "own" | "live";
  cursor?: string;
}
const encodeKvCursor = (cursor: KvCursor) => `draft~${btoa(JSON.stringify(cursor))}`;
function decodeKvCursor(cursor: unknown): KvCursor {
  if (cursor === undefined || cursor === null || cursor === "") return { phase: "own" };
  if (typeof cursor !== "string" || !cursor.startsWith("draft~")) {
    throw new RangeError("This cursor was not made by this draft's listing");
  }
  const parsed = JSON.parse(atob(cursor.slice("draft~".length))) as KvCursor;
  if (parsed.phase !== "own" && parsed.phase !== "live") throw new RangeError("Not a draft cursor");
  return parsed;
}

type VectorIndex = VectorizeIndex | Vectorize;

/**
 * Search in a draft scope: `own` is the draft's own namespace (`keepVectorsApart` over the raw
 * index with the draft's part), `live` the client's view. Writes go to the draft's; a query is
 * answered from both, the draft's own match winning for an id, highest score first.
 */
export function draftVectors<V extends VectorIndex>(own: V, live: V, ownNamespace: string): V {
  const merge = (mine: VectorizeMatches, theirs: VectorizeMatches, topK: number) => {
    const ids = new Set(mine.matches.map((m) => m.id));
    const others = theirs.matches.filter(
      (m) => !ids.has(m.id) && m.namespace !== ownNamespace && !m.id.startsWith("c:"),
    );
    const matches = [...mine.matches, ...others].sort((a, b) => b.score - a.score).slice(0, topK);
    return { matches, count: matches.length };
  };
  return Object.freeze({
    describe: async () => {
      throw new RangeError("describe() is not for one client's draft");
    },
    query: async (vector: VectorFloatArray | number[], options?: VectorizeQueryOptions) =>
      merge(
        await own.query(vector, options),
        await live.query(vector, options),
        options?.topK ?? 5,
      ),
    queryById: async (id: string, options?: VectorizeQueryOptions) => {
      const byId = (index: V) => (index as Vectorize).queryById?.bind(index);
      const mine = byId(own);
      const theirs = byId(live);
      if (!mine || !theirs) throw new RangeError("This index has no queryById");
      return merge(await mine(id, options), await theirs(id, options), options?.topK ?? 5);
    },
    insert: (vectors: VectorizeVector[]) => own.insert(vectors),
    upsert: (vectors: VectorizeVector[]) => own.upsert(vectors),
    deleteByIds: (ids: string[]) => own.deleteByIds(ids),
    getByIds: async (ids: string[]) => {
      const mine = await own.getByIds(ids);
      const found = new Set(mine.map((v) => v.id));
      const missing = ids.filter((id) => !found.has(id));
      return missing.length ? [...mine, ...(await live.getByIds(missing))] : mine;
    },
  }) as unknown as V;
}

/** What a message a draft scope sends carries around its body. */
export interface DraftMessage<Body = unknown> {
  cosDraft: 1;
  body: Body;
}

/**
 * A queue in a draft scope: every message goes as `{ cosDraft: 1, body }` through the client's
 * own queue (which stamps the client around it), so its consumer acts on the copy
 * (`draftMessageOf`). A body shaped like a draft's message is only a body, wrapped again.
 */
export function draftQueue<Body>(live: Queue<Body>): Queue<Body> {
  const raw = live as unknown as Queue<DraftMessage<Body>>;
  const wrap = (body: Body): DraftMessage<Body> => ({ cosDraft: 1, body });
  return Object.freeze({
    metrics: async () => {
      throw new RangeError("metrics() is not for one client's draft");
    },
    send: (body: Body, options?: QueueSendOptions) => raw.send(wrap(body), options),
    sendBatch: (messages: Iterable<MessageSendRequest<Body>>, options?: QueueSendBatchOptions) =>
      raw.sendBatch(
        [...messages].map((message) => ({ ...message, body: wrap(message.body) })),
        options,
      ),
  }) as unknown as Queue<Body>;
}

/** A message's draft body, or null when it is not a draft's message. */
export function draftMessageOf<Body>(body: unknown): { body: Body } | null {
  if (!body || typeof body !== "object") return null;
  const message = body as Partial<DraftMessage<Body>>;
  return message.cosDraft === 1 && "body" in message ? { body: message.body as Body } : null;
}

/** What a Workflow instance a draft scope makes carries around its params. */
export interface DraftParams<Params = unknown> {
  cosDraft: 1;
  params: Params;
}

/** A draft's Workflow instances are `draft-<id>` under the client's own. */
export const DRAFT_INSTANCE_PREFIX = "draft-";

/**
 * A Workflow in a draft scope: each instance's id is `draft-<id>` and its params `{ cosDraft: 1,
 * params }`, through the client's own Workflow, so its run acts on the copy (`draftParamsOf`).
 */
export function draftWorkflow<Params>(live: Workflow<Params>): Workflow<Params> {
  const raw = live as unknown as Workflow<DraftParams<Params>>;
  const id = (value: unknown) => {
    if (typeof value !== "string" || value.length === 0) {
      throw new RangeError("A Workflow instance id is a non-empty string");
    }
    return `${DRAFT_INSTANCE_PREFIX}${value}`;
  };
  const shown = (instance: WorkflowInstance): WorkflowInstance => {
    if (!instance.id.startsWith(DRAFT_INSTANCE_PREFIX)) {
      throw new RangeError("The Workflow answered with an instance that is not the draft's");
    }
    return {
      id: instance.id.slice(DRAFT_INSTANCE_PREFIX.length),
      pause: () => instance.pause(),
      resume: () => instance.resume(),
      terminate: (o?: WorkflowInstanceTerminateOptions) => instance.terminate(o),
      restart: (o?: WorkflowInstanceRestartOptions) => instance.restart(o),
      delete: () => instance.delete(),
      status: () => instance.status(),
      sendEvent: (event: { type: string; payload: unknown }) => instance.sendEvent(event),
      subscribe: (o?: WorkflowInstanceSubscribeOptions) => instance.subscribe(o),
    } as WorkflowInstance;
  };
  const options = (input?: WorkflowInstanceCreateOptions<Params>) => {
    const { params, id: asked, ...rest } = input ?? {};
    return {
      ...rest,
      id: id(asked ?? crypto.randomUUID()),
      params: { cosDraft: 1 as const, params: params as Params },
    };
  };
  return Object.freeze({
    get: async (value: string) => shown(await raw.get(id(value))),
    create: async (input?: WorkflowInstanceCreateOptions<Params>) =>
      shown(await raw.create(options(input))),
    createBatch: async (input: WorkflowInstanceCreateOptions<Params>[]) => {
      if (!Array.isArray(input)) throw new RangeError("A draft's Workflow batch is a list");
      return (await raw.createBatch(input.map(options))).map(shown);
    },
    deleteBatch: async () => {
      throw new RangeError("deleteBatch is not offered to a draft");
    },
  }) as unknown as Workflow<Params>;
}

/** A Workflow run's draft params, or null when it is not a draft's instance. */
export function draftParamsOf<Params>(
  instanceId: string,
  params: unknown,
): { params: Params } | null {
  if (!params || typeof params !== "object") return null;
  const stamped = params as Partial<DraftParams<Params>>;
  if (stamped.cosDraft !== 1 || !("params" in stamped)) return null;
  // The id says so too: `draft-` after the client's part, or at the start on a single client.
  if (!instanceId.includes(DRAFT_INSTANCE_PREFIX)) return null;
  return { params: stamped.params as Params };
}

/** The draft's own objects: every name under `draft/` of the client's. */
function draftObjects(live: DurableObjectNamespace): DurableObjectNamespace {
  const named = (name: unknown) => {
    if (typeof name !== "string" || name.length === 0) {
      throw new RangeError("A Durable Object name is a non-empty string");
    }
    return `${DRAFT_PREFIX}${name}`;
  };
  return Object.freeze({
    idFromName: (name: string) => live.idFromName(named(name)),
    idFromString: () => {
      throw new RangeError("idFromString cannot be kept to the draft: name the object instead");
    },
    newUniqueId: () => {
      throw new RangeError("newUniqueId makes an object with no name, which is no draft's");
    },
    get: (id: DurableObjectId, options?: DurableObjectNamespaceGetDurableObjectOptions) =>
      live.get(id, options),
    getByName: (name: string, options?: DurableObjectNamespaceGetDurableObjectOptions) =>
      live.getByName(named(name), options),
  }) as unknown as DurableObjectNamespace;
}

/** Worker Loader in a draft: every id under `draft:`, so no warm isolate is live's. */
function draftLoader(live: WorkerLoader): WorkerLoader {
  return Object.freeze({
    get: (id: string | null, getCode: Parameters<WorkerLoader["get"]>[1]) =>
      live.get(id === null ? null : `draft:${id}`, getCode),
    load: (code: Parameters<WorkerLoader["load"]>[0]) => live.load(code),
  }) as WorkerLoader;
}

/** What the runner offers for a draft: its methods, as the draft of a client or of the one. */
export interface DraftRunnerEntry {
  /** A host of many clients: one of `RUNNER_METHODS` in `client`'s draft scope. */
  callAsDraft?(client: string, method: string, args: unknown[]): unknown;
  /** A single-client deployment: one of `RUNNER_METHODS` in the draft scope. */
  callDraft?(method: string, args: unknown[]): unknown;
}

/** The runner as a draft scope calls it: every method in the draft scope there too. */
function draftRunner(raw: DraftRunnerEntry, client: ClientId | null): unknown {
  const methods: Record<string, (...args: unknown[]) => unknown> = {};
  for (const method of RUNNER_METHODS) {
    methods[method] = (...args: unknown[]) => {
      if (client) {
        if (!raw.callAsDraft) throw new RangeError("This runner has no draft scope");
        return raw.callAsDraft(client, method, args);
      }
      if (!raw.callDraft) throw new RangeError("This runner has no draft scope");
      return raw.callDraft(method, args);
    };
  }
  return Object.freeze(methods);
}

// --- The draft scope's environment ---------------------------------------------------------------

/** What a draft scope is built from beside the client's live environment. */
export interface DraftParts {
  /** The copy: a D1 database (or cos-client-db's), or the copy's schema's handle on Postgres. */
  database: D1Database | CrmDb;
  /** The client, on a host of many clients; null on a single-client deployment. */
  client: ClientId | null;
  /** The raw search index (the draft's own namespace is made over it); live's when absent. */
  vectors?: VectorIndex;
  /** The raw runner entry (`callAsDraft`); the live environment's `RUNNER` when absent. */
  runner?: DraftRunnerEntry;
}

/** Names left out of a draft scope: what holds the client's work, and the video host. */
const LEFT_OUT = new Set([
  "ASSISTANT",
  "AGENT_JOB",
  "BUILDER",
  "FAKE_ACCOUNT",
  "FAKE_PROVIDER",
  "ROUTINE_DELIVERY",
  "STREAM_API_TOKEN",
  "STREAM_SIGNING_JWK",
  "STREAM_SIGNING_KEY_ID",
  PREVIEW_COPY_NAME,
  DRAFT_DB_NAME,
]);

/**
 * The draft scope over a client's live environment (`live`): a new, frozen object shaped like it,
 * with the copy as `DB` and each store the draft's own part (see the top of this file). A name
 * whose use is a kept-apart binding this does not know is left out: a new store reaches a draft
 * only once it is given a draft's part here.
 */
export function buildDraftEnvironment<E extends object>(live: E, parts: DraftParts): E {
  const source = live as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const namespace = parts.client ? `${parts.client}~draft` : "draft";
  const record: Recorder = (refused) => recordWouldHaveSent(parts.database, refused);
  for (const name of Object.keys(source)) {
    const value = source[name];
    if (LEFT_OUT.has(name) || value === undefined || value === null) continue;
    if (name === "DB") continue;
    if (/^GATEKEEPER_[A-Z0-9_]+$/.test(name)) {
      out[name] = refusingStub(name, record);
      continue;
    }
    switch (name) {
      case "BLOBS":
        out[name] = draftBucket(value as R2Bucket);
        continue;
      case "OAUTH_KV":
        out[name] = draftKeyValue(value as KVNamespace);
        continue;
      case "VECTORIZE": {
        const raw = (parts.vectors ?? value) as VectorIndex;
        out[name] = draftVectors(
          keepVectorsApart(raw, namespace as ClientId),
          value as VectorIndex,
          namespace,
        );
        continue;
      }
      case "AUTOMATION_EVENTS":
        out[name] = draftQueue(value as Queue);
        continue;
      case "AUTOMATION_WORKFLOW":
      case "HELLO_WORKFLOW":
        out[name] = draftWorkflow(value as Workflow);
        continue;
      case "LIVE_ROOM":
      case "CODE_MODE_GATE":
        out[name] = draftObjects(value as DurableObjectNamespace);
        continue;
      // The working copies are the business's code, not its data: one for live and the draft,
      // each database holding its own install of a commit.
      case "EXTENSION_WORKSPACE":
        out[name] = value;
        continue;
      case "INTEGRATION_HOST":
        out[name] = refusingNamespace(name, record);
        continue;
      case "RUNNER":
        out[name] = draftRunner((parts.runner ?? value) as DraftRunnerEntry, parts.client);
        continue;
      case "LOADER":
        out[name] = draftLoader(value as WorkerLoader);
        continue;
    }
    // A kept-apart binding with no draft's part above is left out (rate limits are the client's
    // own either way).
    if (isKeptApart(name) && !/_RATE_LIMIT$/.test(name)) continue;
    out[name] = value;
  }
  out.DB = parts.database;
  Object.freeze(out);
  liveOfDraft.set(out, live);
  return out as E;
}

/** Whether `name` is a binding the host keeps apart per client (`ENV_NAMES`, its patterns). */
function isKeptApart(name: string): boolean {
  const listed = Object.hasOwn(ENV_NAMES, name) ? ENV_NAMES[name] : undefined;
  if (listed) return listed.use === "kept-apart";
  return ENV_NAME_PATTERNS.some(
    ({ pattern, use }) => pattern.test(name) && use.use === "kept-apart",
  );
}

// --- A host of many clients: the copy through cos-client-db ----------------------------------------

/** What cos-client-db's `ClientDbQueries` offers for a client's copy (client-db-service.ts). */
export interface CopyService {
  fillCopy(target: ClientDbTarget): Promise<CopyFilled>;
  discardCopy(target: ClientDbTarget): Promise<void>;
  restoreCopy(target: ClientDbTarget, bookmark: string): Promise<boolean>;
}

/**
 * A client's preview copy on a host of many clients: its fill, discard and restore are
 * cos-client-db's (which alone holds the namespace, and so the live database's hold), each call
 * carrying the host's proof of the client's copy; `scope` makes the draft scope's environment.
 */
export function previewCopyOverService(
  service: CopyService,
  target: ClientDbTarget,
  scope: () => object,
): PreviewCopy {
  const fixed = Object.freeze({ ...target });
  let made: object | null = null;
  return Object.freeze({
    fill: () => service.fillCopy(fixed),
    discard: () => service.discardCopy(fixed),
    restore: (bookmark: string) => service.restoreCopy(fixed, bookmark),
    environment<E extends object>(): E {
      made ??= scope();
      return made as E;
    },
  });
}
