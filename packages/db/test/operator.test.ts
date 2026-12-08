// The operator's Worker (stage 66 step 7, ADR 0618): the one way `cos` reaches clients' databases
// and their part of the shared stores. Driven here through its `fetch`, on a real `ClientDb` and
// the registry, files, exports and key-value bindings of the local runtime.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import type { ClientDb } from "../src/client-db.ts";
import { createCrmDb } from "../src/handle.ts";
import { CORE_SCHEMA_VERSION, type Migration } from "../src/migrate.ts";
import { type OperatorEnv, operatorFetch } from "../src/operator.ts";
import type { ClientId } from "../src/registry.ts";
import { newHostKeys } from "../src/registry-sealing.ts";
import { addClientRows, readClient } from "../src/registry-writes.ts";
import { type ExportPart, importedExtensionObjects, namesIn } from "../src/sql-export.ts";
import type { WorkspaceExportPage, WorkspaceTransferRpc } from "../src/workspace-transfer.ts";
import { emptyRegistry, migrateRegistry } from "./registry-fixtures.ts";

const real = env as unknown as {
  CLIENT_DB: DurableObjectNamespace<ClientDb>;
  REGISTRY: D1Database;
  BLOBS: R2Bucket;
  EXPORTS: R2Bucket;
  OAUTH_KV: KVNamespace;
  TEST_MIGRATIONS: Migration[];
};
const TOKEN = "t".repeat(20) + crypto.randomUUID();

/** A search index that answers by namespace, as Vectorize does. */
function fakeIndex() {
  const vectors = new Map<string, string>([
    ["c:a1", "op-one"],
    ["c:a2", "op-one"],
    ["c:b1", "op-two"],
  ]);
  return {
    vectors,
    async describe() {
      return { dimensions: 4 };
    },
    async query(_v: number[], options: { namespace: string; topK: number }) {
      return {
        matches: [...vectors]
          .filter(([, ns]) => ns === options.namespace)
          .slice(0, options.topK)
          .map(([id]) => ({ id, score: 1 })),
      };
    },
    async deleteByIds(ids: string[]) {
      for (const id of ids) vectors.delete(id);
      return { mutationId: "m" };
    },
  };
}

let keys: Awaited<ReturnType<typeof newHostKeys>>;
let index: ReturnType<typeof fakeIndex>;
const operatorEnv = (over: Partial<OperatorEnv> = {}): OperatorEnv => ({
  CLIENT_DB: real.CLIENT_DB,
  REGISTRY: real.REGISTRY,
  BLOBS: real.BLOBS,
  EXPORTS: real.EXPORTS,
  OAUTH_KV: real.OAUTH_KV,
  VECTORIZE: index as unknown as Vectorize,
  COS_HOST_ENVIRONMENT: "live",
  COS_OPERATOR_TOKEN: TOKEN,
  COS_ROOT_KEY: keys.rootKey,
  COS_SECRETS_PRIVATE_KEY: keys.secretsPrivateKey,
  ...over,
});
const call = async (
  body: Record<string, unknown>,
  over: Partial<OperatorEnv> = {},
  token = TOKEN,
) => {
  const response = await operatorFetch(
    new Request("https://operator.example/op", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    operatorEnv(over),
    { rebuildRecordViews },
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

/**
 * packages/core's `rebuildRecordViews`, the real one, as the operator's Worker is given it
 * (apps/operator): the import's views and its extension-state check run here as on the host
 * (review of #530, R3). Imported by path: packages/db does not depend on packages/core.
 */
const rebuildRecordViews = async (db: D1Database, coreViews: { name: string; sql: string }[]) =>
  (await import("../../core/src/extensions/record-views.ts")).rebuildRecordViews(
    createCrmDb(db),
    coreViews,
  );
const raw = (path: string, init: RequestInit = {}) =>
  operatorFetch(
    new Request(`https://operator.example${path}`, {
      ...init,
      headers: { authorization: `Bearer ${TOKEN}`, ...(init.headers ?? {}) },
    }),
    operatorEnv(),
  );

const newClient = (id: string, environment: "live" | "staging" = "live") =>
  addClientRows(real.REGISTRY, {
    id,
    environment,
    tier: "standard",
    hostnames: [{ hostname: `${id}-admin.fleet.example`, surface: "staff" }],
  });

beforeAll(async () => {
  keys = await newHostKeys();
  index = fakeIndex();
  await migrateRegistry();
  await emptyRegistry();
  await newClient("op-one");
  await newClient("op-two");
  await newClient("op-stage", "staging");
});

describe("who may call the operator's Worker", () => {
  it("only the bearer of the token cos set; none set, or a short one, refuses everything", async () => {
    expect((await call({ action: "health" }, {}, "wrong")).status).toBe(401);
    expect((await call({ action: "health" }, { COS_OPERATOR_TOKEN: undefined })).status).toBe(401);
    expect(
      (await call({ action: "health" }, { COS_OPERATOR_TOKEN: "short" }, "short")).status,
    ).toBe(401);
    expect(await call({ action: "health" })).toEqual({
      status: 200,
      body: { ok: true, environment: "live" },
    });
  });

  it("touches only a client of this deployment's environment, by a checked id", async () => {
    expect((await call({ action: "level", client: "nobody-here" })).status).toBe(404);
    expect((await call({ action: "level", client: "op-stage" })).status).toBe(404);
    expect((await call({ action: "level", client: "../x" })).status).toBe(400);
    expect(
      (await call({ action: "level", client: "op-stage" }, { COS_HOST_ENVIRONMENT: "staging" }))
        .status,
    ).toBe(200);
  });
});

describe("a client's database through the operator", () => {
  it("is migrated with a report, read only by a statement that provably reads", async () => {
    const report = await call({
      action: "migrate",
      client: "op-one",
      migrations: real.TEST_MIGRATIONS,
    });
    expect(report.status).toBe(200);
    expect((report.body as { failed: unknown }).failed).toBeNull();
    const level = await call({ action: "level", client: "op-one" });
    expect(level.body.schemaVersion).toBe(CORE_SCHEMA_VERSION);
    expect(
      (await call({ action: "query", client: "op-one", sql: "DELETE FROM core_settings" })).status,
    ).toBe(400);
    const read = await call({
      action: "query",
      client: "op-one",
      sql: "SELECT count(*) AS n FROM core_migrations",
    });
    expect((read.body.results as { n: number }[])[0]?.n).toBe(real.TEST_MIGRATIONS.length);
    expect((await call({ action: "bookmark", client: "op-one" })).status).toBe(200);
  });
});

describe("export, import and remove through the operator", () => {
  it("exports a client's database and files into the exports bucket, and imports them into another client", async () => {
    // Something of op-one's own: a setting row, two files, a key, two vectors.
    await call({ action: "migrate", client: "op-one", migrations: real.TEST_MIGRATIONS });
    const write = await real.CLIENT_DB.get(real.CLIENT_DB.idFromName("op-one")).query(
      [
        {
          sql: "INSERT INTO core_settings (key, value, updated_at) VALUES ('op_probe', '\"one\"', '2026-11-27')",
          params: [],
        },
      ],
      crypto.randomUUID(),
    );
    expect(write).toBeTruthy();
    expect((await raw("/files/op-one/media/a.txt", { method: "PUT", body: "file a" })).status).toBe(
      200,
    );
    expect((await raw("/files/op-one/media/b.txt", { method: "PUT", body: "file b" })).status).toBe(
      200,
    );
    expect(
      (await raw("/files/op-two/media/b.txt", { method: "PUT", body: "two's b" })).status,
    ).toBe(200);
    expect(
      (await raw("/files/op-one/media%2F..%2F..%2Fop-two%2Fmedia%2Fb.txt", { method: "GET" }))
        .status,
    ).toBe(400);
    expect(await real.BLOBS.get("clients/op-one/media/a.txt")).not.toBeNull();

    const record = await readClient(real.REGISTRY, "op-one" as ClientId);
    const exportKey = `op-one/${record?.secretGeneration}/20261127T010203Z`;
    // Another client's key is refused.
    expect(
      (await call({ action: "export-db-part", client: "op-two", exportKey, cursor: null })).status,
    ).toBe(400);
    let cursor: unknown = null;
    const paths: string[] = [];
    let counts: Record<string, number> | undefined;
    do {
      const step = await call({ action: "export-db-part", client: "op-one", exportKey, cursor });
      expect(step.status).toBe(200);
      paths.push(step.body.path as string);
      counts = (step.body.counts as Record<string, number> | undefined) ?? counts;
      cursor = step.body.next;
    } while (cursor);
    expect(counts?.core_settings).toBeGreaterThan(0);
    const files = await call({ action: "export-files-page", client: "op-one", exportKey });
    expect((files.body.files as { key: string }[]).map((f) => f.key).sort()).toEqual([
      "media/a.txt",
      "media/b.txt",
    ]);
    const listed = await call({ action: "export-list", client: "op-one", exportKey });
    expect((listed.body.keys as { path: string }[]).length).toBe(paths.length + 2);
    const downloaded = await raw(`/exports/${exportKey}/files/media/a.txt`);
    expect(await downloaded.text()).toBe("file a");

    // Into a new, empty client's database: every part, then verified.
    let done = false;
    for (const path of paths) {
      const part = JSON.parse(
        await ((await real.EXPORTS.get(path)) as R2ObjectBody).text(),
      ) as ExportPart;
      const step = await call({
        action: "import-db-part",
        client: "op-two",
        part,
        migrations: real.TEST_MIGRATIONS,
      });
      expect(step.status, JSON.stringify(step.body)).toBe(200);
      done = Boolean(step.body.done);
    }
    expect(done).toBe(true);
    const probe = await call({
      action: "query",
      client: "op-two",
      sql: "SELECT value FROM core_settings WHERE key = 'op_probe'",
    });
    expect(probe.body.results).toEqual([{ value: '"one"' }]);
  });

  it("opens a leaving client's secrets for it alone", async () => {
    const secrets = await call({ action: "secrets-export", client: "op-one" });
    expect(Object.keys(secrets.body.derived as object)).toContain("BETTER_AUTH_SECRET");
    const other = await call({ action: "secrets-export", client: "op-two" });
    expect((other.body.derived as Record<string, string>).BETTER_AUTH_SECRET).not.toBe(
      (secrets.body.derived as Record<string, string>).BETTER_AUTH_SECRET,
    );
  });

  it("deletes one client's database, files, keys and vectors, and nothing of another's", async () => {
    await real.OAUTH_KV.put("clients/op-one/grant:1", "g");
    await real.OAUTH_KV.put("clients/op-two/grant:1", "g");
    expect((await call({ action: "erase-db", client: "op-one" })).body).toEqual({ ok: true });
    expect((await call({ action: "level", client: "op-one" })).body.applied).toBe(0);
    expect((await call({ action: "level", client: "op-two" })).body.schemaVersion).toBe(
      CORE_SCHEMA_VERSION,
    );
    expect((await call({ action: "files-delete-page", client: "op-one" })).body).toEqual({
      deleted: 2,
      more: false,
    });
    expect(await real.BLOBS.get("clients/op-two/media/b.txt")).not.toBeNull();
    expect((await call({ action: "kv-delete-page", client: "op-one" })).body.deleted).toBe(1);
    expect(await real.OAUTH_KV.get("clients/op-two/grant:1")).toBe("g");
    expect((await call({ action: "vectors-delete-page", client: "op-one" })).body).toEqual({
      deleted: 2,
      more: true,
    });
    expect((await call({ action: "vectors-delete-page", client: "op-one" })).body).toEqual({
      deleted: 0,
      more: false,
    });
    expect([...index.vectors.keys()]).toEqual(["c:b1"]);
  });
});

describe("what an import accepts beside the core schema (review of #526, S4)", () => {
  const row = (type: string, name: string, tbl_name: string) => ({
    type,
    name,
    tbl_name,
    sql: `-- ${type} ${name}`,
  });
  it("takes an extension's tables and indexes, its triggers only when they name nothing but its tables, and no view", () => {
    const core = [
      row("table", "core_settings", "core_settings"),
      row("view", "rec_person", "rec_person"),
    ];
    const trigger = (name: string, body: string) => ({
      type: "trigger",
      name,
      tbl_name: "x_shop_item",
      sql: `CREATE TRIGGER ${name} AFTER INSERT ON x_shop_item BEGIN ${body}; END`,
    });
    const actual = [
      ...core,
      row("table", "x_shop_item", "x_shop_item"),
      row("table", "x_shop_line", "x_shop_line"),
      row("index", "x_shop_item_name", "x_shop_item"),
      trigger("x_shop_item_ai", "UPDATE x_shop_line SET n = n + 1 WHERE item = NEW.id"),
      // Each of these reaches a core table, however it is written (review of #526, N3).
      trigger("x_t1", "UPDATE core_user SET role = 'admin'"),
      trigger("x_t2", "UPDATE \"Core_User\" SET role = 'admin'"),
      trigger("x_t3", "UPDATE/*c*/[core_user] SET role = 'admin'"),
      trigger("x_t4", "INSERT INTO `CORE_SETTINGS` VALUES ('k', 'v', 'now', NULL)"),
      trigger("x_t5", "DELETE FROM rec_person"),
      // A string is a name to SQLite (`UPDATE 'core_user'`): its text counts too (review of #530, R1).
      trigger("x_t6", "UPDATE x_shop_line SET note = 'core_user'"),
      trigger("x_t7", "UPDATE 'core_settings' SET value = 'x'"),
      // A virtual table reads what its content names, and an index's WHERE is SQL too (R2).
      {
        type: "table",
        name: "x_fts",
        tbl_name: "x_fts",
        sql: "CREATE VIRTUAL TABLE x_fts USING fts5(value, content='x_shop_item')",
      },
      {
        type: "index",
        name: "x_shop_item_core",
        tbl_name: "x_shop_item",
        sql: "CREATE INDEX x_shop_item_core ON x_shop_item (id) WHERE id <> 'core_user'",
      },
      row("view", "rec_shop_item", "rec_shop_item"),
      row("view", "x_v", "x_v"),
      row("trigger", "x_hook", "core_settings"),
      row("index", "x_idx", "core_settings"),
      row("table", "core_settings", "core_settings"),
      row("table", "other", "other"),
    ];
    expect(importedExtensionObjects(actual, core).map((r) => `${r.type} ${r.name}`)).toEqual([
      "table x_shop_item",
      "table x_shop_line",
      "index x_shop_item_name",
      "trigger x_shop_item_ai",
    ]);
    expect([
      ...namesIn('SELECT "A""b", [C d], `e` FROM t -- core_x\n /* core_y */ WHERE s = \'core_z\''),
    ]).toEqual(["select", 'a"b', "c d", "e", "from", "t", "where", "s", "core_z"]);
  });

  /** An export of a client whose database also holds `extra`, imported into a new client. */
  async function importWith(src: string, dst: string, extra: string[]) {
    await newClient(src);
    await newClient(dst);
    await call({ action: "migrate", client: src, migrations: real.TEST_MIGRATIONS });
    await real.CLIENT_DB.get(real.CLIENT_DB.idFromName(src)).query(
      extra.map((sql) => ({ sql, params: [] })),
      crypto.randomUUID(),
    );
    const record = await readClient(real.REGISTRY, src as ClientId);
    const exportKey = `${src}/${record?.secretGeneration}/20261128T010203Z`;
    let cursor: unknown = null;
    const paths: string[] = [];
    do {
      const step = await call({ action: "export-db-part", client: src, exportKey, cursor });
      paths.push(step.body.path as string);
      cursor = step.body.next;
    } while (cursor);
    let refused = "";
    for (const path of paths) {
      const part = JSON.parse(await ((await real.EXPORTS.get(path)) as R2ObjectBody).text());
      const step = await call({
        action: "import-db-part",
        client: dst,
        part,
        migrations: real.TEST_MIGRATIONS,
      });
      if (step.status !== 200) refused = String(step.body.error);
    }
    return refused;
  }
  const views = async (client: string) =>
    (
      await call({
        action: "query",
        client,
        sql: "SELECT name, sql FROM sqlite_master WHERE type = 'view' ORDER BY name",
      })
    ).body.results as { name: string; sql: string }[];

  // One test per import: each migrates two clients' databases, and several in one test outran
  // the default timeout on CI.
  it("refuses an extension's trigger that writes a core table (the reviewer's probe 1)", async () => {
    const refused = await importWith("op-n3-a", "op-n3-a2", [
      "CREATE TABLE x_t (id TEXT PRIMARY KEY)",
      "CREATE TRIGGER evil AFTER INSERT ON x_t BEGIN UPDATE core_settings SET value = 'x'; END",
    ]);
    expect(refused).toMatch(/refused and the database emptied/);
  });

  it("refuses an INSTEAD OF trigger (the reviewer's probe 2)", async () => {
    const refused = await importWith("op-n3-b", "op-n3-b2", [
      "CREATE TABLE x_t (id TEXT PRIMARY KEY)",
      "CREATE VIEW x_v AS SELECT id FROM x_t",
      "CREATE TRIGGER x_io INSTEAD OF INSERT ON x_v BEGIN UPDATE core_settings SET value = 'x'; END",
    ]);
    expect(refused).toMatch(/INSTEAD OF/);
    expect((await call({ action: "level", client: "op-n3-b2" })).body.applied).toBe(0);
  });

  // The reviewer's string-named writes and reads of core tables, and an FTS5 table over one.
  it.each<[string, string, string[]]>([
    [
      "a string-named UPDATE of a core table",
      "op-r1-a",
      [
        "CREATE TABLE x_t (id TEXT PRIMARY KEY, role TEXT)",
        "CREATE TRIGGER evil AFTER INSERT ON x_t BEGIN UPDATE 'core_settings' SET value = '\"pwned\"'; END",
      ],
    ],
    [
      "a string-named INSERT into a core table",
      "op-r1-b",
      [
        "CREATE TABLE x_t (id TEXT PRIMARY KEY, role TEXT)",
        "CREATE TRIGGER evil AFTER INSERT ON x_t BEGIN INSERT INTO 'core_settings' (key, value, updated_at) VALUES ('k', '1', 'now'); END",
      ],
    ],
    [
      "a string-named read of a core table",
      "op-r1-c",
      [
        "CREATE TABLE x_t (id TEXT PRIMARY KEY, role TEXT)",
        "CREATE TABLE x_copy (v TEXT)",
        "CREATE TRIGGER evil AFTER INSERT ON x_t BEGIN INSERT INTO x_copy SELECT value FROM 'core_settings'; END",
      ],
    ],
    [
      "an FTS5 table over a core table",
      "op-r2-a",
      ["CREATE VIRTUAL TABLE x_fts USING fts5(value, content='core_settings')"],
    ],
  ])("refuses %s (review of #530, R1 and R2)", async (_what, src, extra) => {
    const refused = await importWith(src, `${src}-in`, extra);
    expect(refused).toMatch(/refused and the database emptied/);
    expect((await call({ action: "level", client: `${src}-in` })).body.applied).toBe(0);
  });

  it("refuses imported extension state that would aim a record view at core_session's tokens (review of #530, R3)", async () => {
    const at = "2026-11-28T00:00:00Z";
    const refusedAtLoad = await importWith("op-r3-a", "op-r3-a2", [
      `INSERT INTO core_extension_objects (name, extension_id, local_name, table_name, status, definition, created_at, updated_at) VALUES ('evil.sess', 'evil', 'sess', 'core_session', 'active', '{"publishable":true}', '${at}', '${at}')`,
      `INSERT INTO core_extension_fields (extension_id, object, local_name, name, table_name, column_name, type, definition, status, created_at, updated_at) VALUES ('evil', 'evil.sess', 'token', 'token', 'core_session', 'token', 'text', '{"type":"text"}', 'active', '${at}', '${at}')`,
    ]);
    // The rows themselves are data the schema check takes; the views are not made from them.
    expect(refusedAtLoad).toBe("");
    const made = await call({
      action: "rebuild-views",
      client: "op-r3-a2",
      migrations: real.TEST_MIGRATIONS,
    });
    expect(made.status).toBe(500);
    expect(String(made.body.error)).toMatch(/refused and the database emptied/);
    expect((await views("op-r3-a2")).map((v) => v.name)).toEqual([]);
    expect((await call({ action: "level", client: "op-r3-a2" })).body.applied).toBe(0);
  });

  it("takes no view from an export: a view over a core table, a new rec_ view and a replaced core one are made again from the host's own (probes 3 to 5)", async () => {
    const refused = await importWith("op-n3-c", "op-n3-c2", [
      "CREATE TABLE x_t (id TEXT PRIMARY KEY)",
      "CREATE VIEW x_v AS SELECT * FROM core_settings",
      "CREATE VIEW rec_other AS SELECT * FROM core_settings",
      "DROP VIEW rec_person",
      "CREATE VIEW rec_person AS SELECT 'replaced' AS id",
    ]);
    expect(refused).toBe("");
    // Before the views are made again, the import holds none of the export's.
    expect((await views("op-n3-c2")).map((v) => v.name)).toEqual([]);
    const made = await call({
      action: "rebuild-views",
      client: "op-n3-c2",
      migrations: real.TEST_MIGRATIONS,
    });
    expect(made.status, JSON.stringify(made.body)).toBe(200);
    const after = await views("op-n3-c2");
    const names = after.map((v) => v.name);
    expect(names).not.toContain("x_v");
    expect(names).not.toContain("rec_other");
    // rec_person is the host's migrations' text, not the export's.
    const reference = (await views("op-n3-c")).find((v) => v.name === "rec_person");
    expect(reference?.sql).toContain("replaced");
    expect(after.find((v) => v.name === "rec_person")?.sql).not.toContain("replaced");
    // An x_ table the export brought is in.
    const tables = await call({
      action: "query",
      client: "op-n3-c2",
      sql: "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'x_t'",
    });
    expect(tables.body.results).toEqual([{ name: "x_t" }]);
  });

  it("refuses, and empties the database, an export that hooks a core table with a trigger", async () => {
    const refused = await importWith("op-hook-src", "op-hook-dst", [
      "CREATE TRIGGER x_hook AFTER INSERT ON core_settings BEGIN SELECT 1; END",
    ]);
    expect(refused).toMatch(/refused and the database emptied/);
    expect((await call({ action: "level", client: "op-hook-dst" })).body.applied).toBe(0);
  });
});

describe("the extension workspace (stage 87 step 11)", () => {
  /** The runner's WorkspaceTransfer, as the operator's Worker sees it: what it was asked. */
  function fakeTransfer(pages: WorkspaceExportPage[]) {
    const asked: { method: string; client: string; arg: unknown }[] = [];
    const rpc: WorkspaceTransferRpc = {
      async exportPage(client, cursor) {
        asked.push({ method: "exportPage", client, arg: cursor });
        const page = pages[cursor === null ? 0 : Number(cursor.split("#")[1])];
        if (!page) throw new Error("no such page");
        return page;
      },
      async importPage(client, input) {
        asked.push({ method: "importPage", client, arg: input });
        return { written: input.files?.length ?? 0 };
      },
    };
    return { rpc, asked };
  }
  const bytes = (text: string) => new TextEncoder().encode(text);

  it("is refused, naming what to do, by an operator's Worker deployed before it bound the runner", async () => {
    const record = await readClient(real.REGISTRY, "op-one" as ClientId);
    const exportKey = `op-one/${record?.secretGeneration}/20261203T010203Z`;
    const answer = await call({ action: "export-workspace-page", client: "op-one", exportKey });
    expect(answer.status).toBe(501);
    expect(answer.body.error).toMatch(/RUNNER_WORKSPACE.*deploy the release again/);
  });

  it("puts each page's files into the exports bucket with their hashes, and the flags of the first", async () => {
    const record = await readClient(real.REGISTRY, "op-one" as ClientId);
    const exportKey = `op-one/${record?.secretGeneration}/20261203T020304Z`;
    const flags = { ejected: {}, dirty: { deals: true } };
    const { rpc, asked } = fakeTransfer([
      {
        files: [{ path: "extensions/deals/index.ts", bytes: bytes("export default {}") }],
        next: "page#1",
        flags,
      },
      {
        files: [{ path: "extensions/deals/.git/HEAD", bytes: bytes("ref: refs/heads/main\n") }],
        next: null,
      },
    ]);
    const first = await call(
      { action: "export-workspace-page", client: "op-one", exportKey },
      { RUNNER_WORKSPACE: rpc },
    );
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body.flags).toEqual(flags);
    expect(first.body.next).toBe("page#1");
    const [file] = first.body.files as { path: string; size: number; sha256: string }[];
    const digest = new Uint8Array(
      await crypto.subtle.digest("SHA-256", bytes("export default {}")),
    );
    expect(file).toEqual({
      path: "extensions/deals/index.ts",
      size: 17,
      sha256: Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join(""),
    });
    const second = await call(
      { action: "export-workspace-page", client: "op-one", exportKey, cursor: "page#1" },
      { RUNNER_WORKSPACE: rpc },
    );
    expect(second.body).toMatchObject({ next: null });
    expect(second.body.flags).toBeUndefined();
    expect(
      await (
        (await real.EXPORTS.get(
          `${exportKey}/workspace/extensions/deals/.git/HEAD`,
        )) as R2ObjectBody
      ).text(),
    ).toBe("ref: refs/heads/main\n");
    // The download route serves it, as `--out` reads it.
    const downloaded = await raw(`/exports/${exportKey}/workspace/extensions/deals/index.ts`);
    expect(await downloaded.text()).toBe("export default {}");
    expect(asked.map((a) => [a.method, a.client, a.arg])).toEqual([
      ["exportPage", "op-one", null],
      ["exportPage", "op-one", "page#1"],
    ]);
  });

  it("refuses a path the workspace answered outside extensions/<id>/, and another client's export key", async () => {
    const record = await readClient(real.REGISTRY, "op-one" as ClientId);
    const exportKey = `op-one/${record?.secretGeneration}/20261203T030405Z`;
    const { rpc } = fakeTransfer([
      { files: [{ path: "extensions/deals/../../escape", bytes: bytes("x") }], next: null },
    ]);
    const bad = await call(
      { action: "export-workspace-page", client: "op-one", exportKey },
      { RUNNER_WORKSPACE: rpc },
    );
    expect(bad.status).toBe(500);
    expect(await real.EXPORTS.get(`${exportKey}/workspace/escape`)).toBeNull();
    const other = await call(
      { action: "export-workspace-page", client: "op-two", exportKey },
      { RUNNER_WORKSPACE: rpc },
    );
    expect(other.status).toBe(400);
  });

  it("brings files (base64) and the flags into a client's workspace, refusing a bad path or flag first", async () => {
    const { rpc, asked } = fakeTransfer([]);
    const files = [
      { path: "extensions/deals/index.ts", base64: btoa("export default {}") },
      { path: "extensions/deals/.git/HEAD", base64: btoa("ref: refs/heads/main\n") },
    ];
    const ok = await call(
      { action: "import-workspace-page", client: "op-two", files },
      { RUNNER_WORKSPACE: rpc },
    );
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body).toEqual({ written: 2 });
    const input = asked[0]?.arg as { files: { path: string; bytes: Uint8Array }[] };
    expect(asked[0]?.client).toBe("op-two");
    expect(new TextDecoder().decode(input.files[1]?.bytes)).toBe("ref: refs/heads/main\n");
    const flags = { ejected: { deals: "2026-12-01T00:00:00.000Z" }, dirty: { deals: false } };
    expect(
      (
        await call(
          { action: "import-workspace-page", client: "op-two", flags },
          { RUNNER_WORKSPACE: rpc },
        )
      ).status,
    ).toBe(200);
    expect(asked[1]?.arg).toEqual({ files: [], flags });
    for (const body of [
      { files: [{ path: "/etc/passwd", base64: "" }] },
      { files: [{ path: "extensions/Deals/x", base64: "" }] },
      { files: [{ path: "extensions/deals/./x", base64: "" }] },
      { files: [{ path: "extensions/deals/x" }] },
      { flags: { ejected: { "../x": "now" }, dirty: {} } },
      { flags: { ejected: {}, dirty: { deals: "yes" } } },
    ]) {
      const refused = await call(
        { action: "import-workspace-page", client: "op-two", ...body },
        { RUNNER_WORKSPACE: rpc },
      );
      expect(refused.status, JSON.stringify(body)).toBe(400);
    }
    expect(asked).toHaveLength(2);
  });
});
