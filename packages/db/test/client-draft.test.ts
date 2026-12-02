// The builder's preview copy and its draft scope (stage 87 step 2, ADR 1091): a copy filled from
// live is a database of its own both ways until it is filled again; a live proof never opens it,
// nor its proof live; every store a draft scope reaches is the draft's own part, reading live's
// where the draft has none; and nothing sends from a draft.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { keepBucketApart, keepKeyValueApart } from "../src/client-bindings.ts";
import { type ClientDb, type ClientDbSnapshot, clientDatabase } from "../src/client-db.ts";
import type { ClientDbService } from "../src/client-db-service.ts";
import {
  buildDraftEnvironment,
  copyObjectName,
  draftBucket,
  draftKeyValue,
  draftMessageOf,
  draftParamsOf,
  draftQueue,
  draftVectors,
  draftWorkflow,
  fillCopyFromSnapshot,
  isDraftScope,
  previewCopyOf,
  type SnapshotSource,
  WouldHaveSentError,
  wouldHaveSent,
} from "../src/client-draft.ts";
import {
  buildClientEnvironment,
  clientOf,
  clientStampOf,
} from "../src/client-environment-build.ts";
import { applyMigrations, CORE_SCHEMA_VERSION } from "../src/migrate.ts";
import type { ClientId, ClientRecord } from "../src/registry.ts";
import { emptyDatabase } from "../src/sql-export.ts";

const real = env as unknown as {
  DB: D1Database;
  DB2: D1Database;
  DRAFT_DB: D1Database;
  REGISTRY: D1Database;
  BLOBS: R2Bucket;
  OAUTH_KV: KVNamespace;
  CLIENT_DB: DurableObjectNamespace<ClientDb>;
  CLIENT_DB_QUERIES: ClientDbService;
  TEST_PROPS_KEY: string;
  TEST_MIGRATIONS: Parameters<typeof applyMigrations>[1];
};

const gym: ClientRecord = {
  id: "draft-gym" as ClientId,
  environment: "live",
  status: "active",
  tier: "standard",
  repository: null,
  locationHint: null,
  schemaVersion: CORE_SCHEMA_VERSION,
  secretGeneration: "0123456789abcdef0123456789abcdef",
  imported: false,
};

/** A host of many clients' `env`, as the app's looks. */
function hostEnv() {
  return {
    DB: real.DB,
    REGISTRY: real.REGISTRY,
    CLIENT_DB_QUERIES: real.CLIENT_DB_QUERIES,
    COS_PROPS_KEY: real.TEST_PROPS_KEY,
    COS_HOST_ENVIRONMENT: "live",
    BLOBS: real.BLOBS,
    OAUTH_KV: real.OAUTH_KV,
  };
}

const note = async (db: D1Database, key: string, value: string) =>
  db.prepare("INSERT OR REPLACE INTO core_meta (key, value) VALUES (?, ?)").bind(key, value).run();
const noteOf = async (db: D1Database, key: string) =>
  (
    await db
      .prepare("SELECT value FROM core_meta WHERE key = ?")
      .bind(key)
      .first<{ value: string }>()
  )?.value ?? null;

beforeAll(async () => {
  // The client's live database, migrated as `cos client add` migrates it.
  await real.CLIENT_DB.get(real.CLIENT_DB.idFromName(gym.id)).migrate(real.TEST_MIGRATIONS);
  await applyMigrations(real.DB2, real.TEST_MIGRATIONS);
});

describe("a client's preview copy on a host of many clients", () => {
  it("is a second ClientDb object, filled from live, apart both ways until it is filled again", async () => {
    const live = buildClientEnvironment(hostEnv(), { client: gym, settings: {} }) as unknown as {
      DB: D1Database;
    };
    await note(live.DB, "draft-test", "live before");
    const copy = previewCopyOf(live);
    if (!copy) throw new Error("no copy");
    const filled = await copy.fill();
    expect(filled.parts).toBeGreaterThan(0);
    expect(filled.heldMs).toBeGreaterThanOrEqual(0);
    expect(filled.heldMs).toBeLessThanOrEqual(filled.tookMs);
    // Local workerd has no point-in-time recovery: no bookmark, and Undo fills anew.
    expect(filled.bookmark).toBeNull();
    expect(await copy.restore("0000000000000000-0000-0000")).toBe(false);

    const draft = copy.environment<{ DB: D1Database }>();
    expect(isDraftScope(draft)).toBe(true);
    expect(isDraftScope(live)).toBe(false);
    expect(clientOf(draft)).toBe(gym.id);
    expect(clientStampOf(draft)).toBe(`live:${gym.id}/draft`);
    expect(Object.isFrozen(draft)).toBe(true);
    // The same draft scope for every request of the client's environment.
    expect(copy.environment()).toBe(draft);
    // A draft never fills or throws away its own copy.
    expect(previewCopyOf(draft)).toBeNull();

    expect(await noteOf(draft.DB, "draft-test")).toBe("live before");
    await note(draft.DB, "draft-test", "written on the copy");
    expect(await noteOf(live.DB, "draft-test")).toBe("live before");
    await note(live.DB, "draft-test", "written on live");
    expect(await noteOf(draft.DB, "draft-test")).toBe("written on the copy");

    // Refresh: a new copy from live.
    await copy.fill();
    expect(await noteOf(draft.DB, "draft-test")).toBe("written on live");

    // Discard: the copy holds nothing; live is untouched.
    await copy.discard();
    const { results } = await draft.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'core_%'",
    ).all();
    expect(results).toEqual([]);
    expect(await noteOf(live.DB, "draft-test")).toBe("written on live");
  });

  it("names the copy's object apart from every client's", () => {
    expect(copyObjectName(gym.id)).toBe(`draft:${gym.id}`);
  });
});

describe("the in-object snapshot (the spec's copy taken inside the object)", () => {
  it("makes other calls wait while it reads, never refuses them, and falls back when refused", async () => {
    const ns = real.CLIENT_DB;
    const stub = ns.get(ns.idFromName(gym.id));
    const live = clientDatabase(ns, gym.id);
    await note(live, "snap", "before");
    const copy = clientDatabase(ns, copyObjectName(gym.id));
    // A write sent while the snapshot is taken waits for it and goes in after: the copy has the
    // value from before, live the one after, and nothing was refused.
    const [filled] = await Promise.all([
      fillCopyFromSnapshot(copy, {
        snapshot: () => stub.snapshot() as Promise<ClientDbSnapshot>,
        snapshotPart: (id, index) =>
          stub.snapshotPart(id, index) as ReturnType<SnapshotSource["snapshotPart"]>,
      }),
      note(live, "snap", "after"),
    ]);
    expect(filled?.method).toBe("snapshot");
    expect(await noteOf(live, "snap")).toBe("after");
    expect(["before", "after"]).toContain(await noteOf(copy, "snap"));
    // Each part once; then the snapshot is gone.
    const taken = (await stub.snapshot()) as ClientDbSnapshot;
    if (!taken.ok) throw new Error(taken.error);
    for (let i = 0; i < taken.parts; i += 1) {
      expect((await stub.snapshotPart(taken.id, i)).ok).toBe(true);
    }
    expect((await stub.snapshotPart(taken.id, 0)).ok).toBe(false);
    // A database too large for a snapshot: null, and the caller takes the export under a hold.
    expect(
      await fillCopyFromSnapshot(copy, {
        snapshot: async () => ({ ok: false, error: "too large" }),
        snapshotPart: async () => ({ ok: false, error: "none" }),
      }),
    ).toBeNull();
  });
});

describe("a single-client deployment's preview copy", () => {
  it("is DRAFT_DB, filled unheld from DB, and apart both ways", async () => {
    const single = { DB: real.DB2, DRAFT_DB: real.DRAFT_DB, BLOBS: real.BLOBS };
    await note(real.DB2, "single", "live");
    const copy = previewCopyOf(single);
    if (!copy) throw new Error("no copy");
    expect(previewCopyOf(single)).toBe(copy);
    const filled = await copy.fill();
    expect(filled.heldMs).toBe(0);
    expect(filled.bookmark).toBeNull();
    expect(await copy.restore("anything")).toBe(false);
    const draft = copy.environment<{ DB: D1Database; DRAFT_DB?: unknown }>();
    expect(draft.DB).toBe(real.DRAFT_DB);
    expect(draft.DRAFT_DB).toBeUndefined();
    expect(clientOf(draft)).toBeNull();
    expect(isDraftScope(draft)).toBe(true);
    expect(await noteOf(draft.DB, "single")).toBe("live");
    await note(draft.DB, "single", "copy");
    expect(await noteOf(real.DB2, "single")).toBe("live");
    await copy.discard();
    expect(previewCopyOf({ DB: real.DB2 })).toBeNull();
  });
});

describe("a draft's own files", () => {
  it("are written under draft/, and read from live where the draft has none", async () => {
    const live = keepBucketApart(real.BLOBS, "files-gym" as ClientId);
    const draft = draftBucket(live);
    await live.put("notes/a.txt", "live a");
    await live.put("notes/b.txt", "live b");
    expect(await (await draft.get("notes/a.txt"))?.text()).toBe("live a");
    await draft.put("notes/a.txt", "draft a");
    await draft.put("notes/c.txt", "draft c");
    expect(await (await draft.get("notes/a.txt"))?.text()).toBe("draft a");
    expect((await draft.head("notes/a.txt"))?.key).toBe("notes/a.txt");
    expect(await (await live.get("notes/a.txt"))?.text()).toBe("live a");
    expect(await live.get("notes/c.txt")).toBeNull();
    // Where it is stored: under the client's part, then the draft's.
    expect(await real.BLOBS.head("clients/files-gym/draft/notes/c.txt")).not.toBeNull();
    const listed = await draft.list({ prefix: "notes/" });
    expect(listed.objects.map((o) => o.key)).toEqual(["notes/a.txt", "notes/b.txt", "notes/c.txt"]);
    // A page at a time, by the draft's own cursor.
    const first = await draft.list({ prefix: "notes/", limit: 2 });
    expect(first.truncated).toBe(true);
    const second = await draft.list({
      prefix: "notes/",
      limit: 2,
      cursor: first.truncated ? first.cursor : "",
    });
    expect(second.objects.map((o) => o.key)).toEqual(["notes/c.txt"]);
    // A delete deletes only the draft's own; live's shows through again.
    await draft.delete("notes/a.txt");
    expect(await (await draft.get("notes/a.txt"))?.text()).toBe("live a");
    await expect(draft.list({ cursor: "someone-elses" })).rejects.toThrow(/draft/);
  });
});

describe("a draft's own key-value", () => {
  it("is written under draft/, read from live where the draft has none, and listed both", async () => {
    const live = keepKeyValueApart(real.OAUTH_KV, "kv-gym" as ClientId);
    const draft = draftKeyValue(live);
    await live.put("grant:1", "live 1");
    await live.put("grant:2", "live 2");
    expect(await draft.get("grant:1")).toBe("live 1");
    await draft.put("grant:1", "draft 1");
    expect(await draft.get("grant:1")).toBe("draft 1");
    expect(await live.get("grant:1")).toBe("live 1");
    expect(await real.OAUTH_KV.get("clients/kv-gym/draft/grant:1")).toBe("draft 1");
    const many = (await draft.get(["grant:1", "grant:2"])) as unknown as Map<string, string>;
    expect([...many]).toEqual([
      ["grant:1", "draft 1"],
      ["grant:2", "live 2"],
    ]);
    const names: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page += 1) {
      const listed = await draft.list({ prefix: "grant:", ...(cursor ? { cursor } : {}) });
      names.push(...listed.keys.map((k) => k.name));
      if (listed.list_complete) break;
      cursor = listed.cursor;
    }
    expect(names.sort()).toEqual(["grant:1", "grant:1", "grant:2"]);
    await draft.delete("grant:1");
    expect(await draft.get("grant:1")).toBe("live 1");
  });
});

/** An index that keeps vectors by namespace, as Vectorize does. */
function memoryIndex() {
  const stored = new Map<string, VectorizeVector>();
  const score = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * (b[i] ?? 0), 0);
  return {
    stored,
    insert: async (vectors: VectorizeVector[]) => {
      for (const v of vectors) stored.set(v.id, v);
      return { mutationId: "m" };
    },
    upsert: async (vectors: VectorizeVector[]) => {
      for (const v of vectors) stored.set(v.id, v);
      return { mutationId: "m" };
    },
    deleteByIds: async (ids: string[]) => {
      for (const id of ids) stored.delete(id);
      return { mutationId: "m" };
    },
    getByIds: async (ids: string[]) =>
      ids.flatMap((id) => (stored.has(id) ? [stored.get(id)] : [])),
    query: async (vector: number[], options?: VectorizeQueryOptions) => {
      const matches = [...stored.values()]
        .filter((v) => (options?.namespace ? v.namespace === options.namespace : true))
        .map((v) => ({
          id: v.id,
          score: score(vector, [...(v.values as number[])]),
          namespace: v.namespace,
          metadata: v.metadata,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, options?.topK ?? 5);
      return { matches, count: matches.length };
    },
  };
}

describe("a draft's own search", () => {
  it("writes to the draft's namespace and answers from it and from live's", async () => {
    const { keepVectorsApart } = await import("../src/client-bindings.ts");
    const index = memoryIndex();
    const live = keepVectorsApart(index as unknown as VectorizeIndex, "search-gym" as ClientId);
    const own = keepVectorsApart(
      index as unknown as VectorizeIndex,
      "search-gym~draft" as ClientId,
    );
    const draft = draftVectors(own, live, "search-gym~draft");
    await live.insert([{ id: "per_1", values: [1, 0] }]);
    await live.insert([{ id: "per_2", values: [0, 1] }]);
    await draft.upsert([{ id: "per_2", values: [1, 0.5] }]);
    await draft.insert([{ id: "per_3", values: [0.5, 0] }]);
    // Live sees only its own.
    const fromLive = await live.query([1, 0], { topK: 5 });
    expect(fromLive.matches.map((m) => m.id).sort()).toEqual(["per_1", "per_2"]);
    // The draft sees both, its own winning for an id.
    const fromDraft = await draft.query([1, 0], { topK: 5 });
    expect(fromDraft.matches.map((m) => m.id).sort()).toEqual(["per_1", "per_2", "per_3"]);
    expect(fromDraft.matches.find((m) => m.id === "per_2")?.score).toBe(1);
    await expect(draft.describe()).rejects.toThrow();
  });
});

describe("a draft's queues, Workflows and objects", () => {
  it("stamps every message and instance as the draft's, and names objects under draft/", async () => {
    const sent: unknown[] = [];
    const queue = { send: async (body: unknown) => void sent.push(body) } as unknown as Queue;
    await draftQueue(queue).send({ kind: "record.created" });
    expect(sent).toEqual([{ cosDraft: 1, body: { kind: "record.created" } }]);
    expect(draftMessageOf(sent[0])).toEqual({ body: { kind: "record.created" } });
    expect(draftMessageOf({ kind: "record.created" })).toBeNull();

    const created: { id: string; params: unknown }[] = [];
    const workflow = {
      create: async (input: { id: string; params: unknown }) => {
        created.push(input);
        return { id: input.id };
      },
    } as unknown as Workflow;
    const instance = await draftWorkflow(workflow).create({ id: "run-1", params: { a: 1 } });
    expect(instance.id).toBe("run-1");
    expect(created).toEqual([{ id: "draft-run-1", params: { cosDraft: 1, params: { a: 1 } } }]);
    expect(draftParamsOf("draft-run-1", created[0]?.params)).toEqual({ params: { a: 1 } });
    expect(draftParamsOf("run-1", { a: 1 })).toBeNull();

    const names: string[] = [];
    const rooms = {
      idFromName: (name: string) => {
        names.push(name);
        return { name };
      },
      getByName: (name: string) => {
        names.push(name);
        return { name };
      },
      get: (id: unknown) => id,
    };
    const draft = buildDraftEnvironment(
      { DB: real.DB2, LIVE_ROOM: rooms, ASSISTANT: rooms, AGENT_JOB: rooms },
      { database: real.DRAFT_DB, client: null },
    ) as unknown as Record<string, DurableObjectNamespace>;
    draft.LIVE_ROOM?.getByName("live");
    expect(names).toEqual(["draft/live"]);
    // What holds the client's work is never opened from a draft.
    expect(draft.ASSISTANT).toBeUndefined();
    expect(draft.AGENT_JOB).toBeUndefined();
  });
});

describe("nothing sends from a draft", () => {
  it("refuses every gatekeeper and integration host call, and records it in the copy", async () => {
    await emptyDatabase(real.DRAFT_DB);
    await applyMigrations(real.DRAFT_DB, real.TEST_MIGRATIONS);
    let reached = 0;
    const send = async () => {
      reached += 1;
      return "sent";
    };
    const gatekeeper = { fetch: send };
    const hosts = {
      getByName: () => ({ call: send }),
      idFromName: () => ({}),
      get: () => ({ call: send }),
    };
    const draft = buildDraftEnvironment(
      { DB: real.DB2, GATEKEEPER_EMAIL_SEND: gatekeeper, INTEGRATION_HOST: hosts },
      { database: real.DRAFT_DB, client: null },
    ) as unknown as {
      GATEKEEPER_EMAIL_SEND: Fetcher;
      INTEGRATION_HOST: DurableObjectNamespace;
    };
    const host = draft.INTEGRATION_HOST.getByName("con_mail") as unknown as {
      call(input: unknown): Promise<unknown>;
    };
    await expect(
      host.call({
        resource: "email://example.com",
        method: "send",
        args: [{ to: "sam@example.com", subject: "Welcome" }],
      }),
    ).rejects.toThrow(WouldHaveSentError);
    await expect(draft.GATEKEEPER_EMAIL_SEND.fetch("https://x/")).rejects.toThrow(
      /would have sent/,
    );
    expect(reached).toBe(0);
    const refused = await wouldHaveSent(real.DRAFT_DB);
    expect(refused.map((r) => r.words).sort()).toEqual([
      "would have sent: fetch",
      'would have sent: send to sam@example.com ("Welcome")',
    ]);
    expect(refused.find((r) => r.method === "call")?.target).toBe("INTEGRATION_HOST:con_mail");
  });
});
