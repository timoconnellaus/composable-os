// The builder's preview copy and its draft scope (stage 87 step 2, ADR 1091).
//
// A business's builder runs its app on a copy of its own data. The copy is a schema beside the
// client's, filled by copying the client's schema (postgres-draft.ts, postgres-preview.ts) and
// thrown away at Publish and Discard.
//
// A **draft scope** is the client's environment with the copy as its `DB` and every other store
// the scope reaches given the draft's own part:
// - files (BLOBS): written under `draft/`, read from there and then, where the draft has none,
//   from live's;
// - search (VECTORIZE): its own namespace, a query answered from it and from live's;
// - jobs and workflow instances: rows in the copy's own schema, so the worker runs them on the
//   copy (`@composable-os/db/job-scopes`, stage 68 step 8);
// - live-update rooms: objects named under `draft/`;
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
import type { Bucket, BucketListOptions, BucketObject } from "./bucket.ts";
import { keepVectorsApart, RUNNER_METHODS } from "./client-bindings.ts";
import { ENV_NAME_PATTERNS, ENV_NAMES } from "./client-env-names.ts";
import type { CrmDb } from "./handle.ts";
import { type ClientId, validateClientId } from "./registry.ts";
import type { Sandbox } from "./sandbox.ts";

// --- The copy ----------------------------------------------------------------------------------

/** What a client's copy's object is named: never a client id, which holds no `:`. */
export const COPY_NAME_PREFIX = "draft:";

/** The name of `client`'s preview copy. */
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
   * How live was read: `schema`, a copy of the client's schema made inside the database under
   * the client's lock (`copySchema`, stage 67).
   */
  method: "schema";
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
   * Puts the copy back to `bookmark` (point-in-time recovery). False where that is not available:
   * the caller fills a new copy instead.
   */
  restore(bookmark: string): Promise<boolean>;
  /** The draft scope: the client's environment with the copy as its database. */
  environment<E extends object>(): E;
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

/**
 * The preview copy of `env`'s client: the one its environment holds (a schema beside its own,
 * on a host of many clients and on a single-client deployment, `singleClientEnv`), or null (no
 * copy can be made here, or `env` is itself a draft scope: a draft never fills or throws away its
 * own copy).
 */
export function previewCopyOf(env: object): PreviewCopy | null {
  if (isDraftScope(env)) return null;
  const own = (env as Record<string, unknown>)[PREVIEW_COPY_NAME];
  return own && typeof own === "object" ? (own as PreviewCopy) : null;
}

/**
 * How a client's environment on Postgres makes its preview copy (`previewCopyOverSchema`,
 * postgres-preview.ts): given how to make the draft scope over the copy's handle.
 */
export type SchemaPreviewCopy = (scope: (database: CrmDb) => object) => PreviewCopy;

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
 * Records a refused call in the copy (the copy's handle); a failure to
 * record never hides the refusal.
 */
export async function recordWouldHaveSent(db: CrmDb, refused: WouldHaveSent): Promise<void> {
  try {
    await sql`INSERT INTO core_build_would_send (id, at, target, method, words)
      VALUES (${crypto.randomUUID()}, ${new Date().toISOString()}, ${refused.target},
        ${refused.method}, ${refused.words})`.execute(db.query);
  } catch (error) {
    console.warn("cos.draft.would_send_unrecorded", String(error).slice(0, 200));
  }
}

/** The calls a draft scope made that it was refused, newest first (the preview shows them). */
export async function wouldHaveSent(
  db: CrmDb,
  limit = 50,
): Promise<(WouldHaveSent & { id: string; at: string })[]> {
  const { rows } = await sql<WouldHaveSent & { id: string; at: string }>`
    SELECT id, at, target, method, words FROM core_build_would_send
    ORDER BY at DESC, id LIMIT ${Math.max(1, Math.min(500, Math.floor(limit)))}`.execute(db.query);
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

/**
 * The connections process from a draft (stage 73): which gatekeepers are offered is read from the
 * live one; every other call is refused and recorded, as the integration host's were.
 */
function draftConnections(live: object, record: Recorder): object {
  const refusing = refusingStub("CONNECTIONS", record) as Record<string, unknown>;
  return new Proxy(Object.freeze({}), {
    get(_object, property) {
      if (property === "availableVendors") {
        const own = (live as Record<string, unknown>).availableVendors;
        return typeof own === "function" ? own.bind(live) : undefined;
      }
      return refusing[property as string];
    },
    has: () => false,
    set: () => false,
    defineProperty: () => false,
  });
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

function viewOf<T extends BucketObject>(object: T, key: string): T {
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
export function draftBucket(live: Bucket): Bucket {
  const own = (k: unknown) => `${DRAFT_PREFIX}${ownKey(k)}`;
  const strip = (key: string) =>
    key.startsWith(DRAFT_PREFIX) ? key.slice(DRAFT_PREFIX.length) : key;
  const shown = <T extends BucketObject>(object: T | null): T | null =>
    object ? viewOf(object, strip(object.key)) : null;
  const bucket: Bucket = {
    head: async (k: string) => shown(await live.head(own(k))) ?? (await live.head(ownKey(k))),
    get: async (k: string) => shown(await live.get(own(k))) ?? (await live.get(ownKey(k))),
    put: async (k: string, value, options) => shown(await live.put(own(k), value, options)),
    delete: async (keys: string | string[]) =>
      live.delete(Array.isArray(keys) ? keys.map(own) : own(keys)),
    list: async (options?: BucketListOptions) => {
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
      const byKey = new Map<string, BucketObject>();
      for (const object of theirs.objects) {
        if (!object.key.startsWith(DRAFT_PREFIX)) byKey.set(object.key, object);
      }
      for (const object of mine.objects)
        byKey.set(strip(object.key), viewOf(object, strip(object.key)));
      const keys = [...byKey.keys()].sort();
      const objects = keys.slice(0, limit).map((key) => byKey.get(key) as BucketObject);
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
  };
  return Object.freeze(bucket);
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
function draftLoader(live: Sandbox): Sandbox {
  return Object.freeze({
    get: (id: string | null, getCode: Parameters<Sandbox["get"]>[1]) =>
      live.get(id === null ? null : `draft:${id}`, getCode),
    load: (code: Parameters<Sandbox["load"]>[0]) => live.load(code),
  });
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
  /** The copy: its schema's handle. */
  database: CrmDb;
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
  "STREAM_API_TOKEN",
  "STREAM_SIGNING_JWK",
  "STREAM_SIGNING_KEY_ID",
  PREVIEW_COPY_NAME,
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
        out[name] = draftBucket(value as Bucket);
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
      case "LIVE_ROOM":
        out[name] = draftObjects(value as DurableObjectNamespace);
        continue;
      case "INTEGRATION_HOST":
        out[name] = refusingNamespace(name, record);
        continue;
      case "CONNECTIONS":
        out[name] = draftConnections(value as object, record);
        continue;
      case "RUNNER":
        out[name] = draftRunner((parts.runner ?? value) as DraftRunnerEntry, parts.client);
        continue;
      case "LOADER":
        out[name] = draftLoader(value as Sandbox);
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
