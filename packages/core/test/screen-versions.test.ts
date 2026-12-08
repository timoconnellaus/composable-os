// Stage 75 step 3 (ADR 0961): the screen version store. A build is stored as a version that
// cannot be changed and a changed file is refused (criterion 2); every check of the manifest; a
// sealed version fixed against every operation and every SQL path the host has; the retention
// rule and the sweep of unsealed uploads; and one client's versions out of another's reach
// (criterion 7, as far as versions go). Against real D1 and a real local R2 bucket.
import { env } from "cloudflare:workers";
import { jsonRows, onPostgres, typed } from "@composable-os/db";
import { databaseFailure } from "@composable-os/db/errors";
import {
  repositoryProblem,
  SCREEN_VERSION_LIMITS,
  type ScreenVersionManifest,
  screenPathProblem,
  screenVersionManifestOf,
  screenVersionManifestProblems,
  screenVersionManifestSchema,
  sha256OfBytes,
} from "@composable-os/sdk";
import { sql } from "kysely";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  clientScopesHeld,
  coreInvoker,
  DAILY_BYTES,
  DAILY_VERSIONS,
  drainAllBlobDeletions,
  handleScreenVersions,
  invoke,
  KEPT_VERSIONS,
  MAX_OPEN_VERSIONS,
  type MediaStore,
  screenVersionFile,
  sweepScreenVersions,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db } from "./helpers.ts";
import { otherClient, otherDb, otherRawSql } from "./other-client.ts";

/**
 * `n` claims on a version's uploads in one statement (hashes `offset`…, as hex), at `size` bytes
 * each: what the limits are checked against.
 */
async function uploadRows(versionId: string, n: number, size: number, offset = 0): Promise<void> {
  const hashes = Array.from({ length: n }, (_, i) => ({
    h: (i + offset).toString(16).padStart(64, "0"),
  }));
  await sql`INSERT INTO core_screen_version_upload (version_id, sha256, size, received_at)
    SELECT ${versionId}, j.value ->> 'h', ${size}, ${typed(db.query, new Date().toISOString(), "timestamptz")}
    FROM ${jsonRows(db.query, hashes)}`.execute(db.query);
}

const bucket = (env as unknown as { MEDIA_TEST: R2Bucket }).MEDIA_TEST;
const store: MediaStore = {
  put: async (key, bytes, type) => {
    await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
  },
  get: async (key) => {
    const object = await bucket.get(key);
    return object ? { body: object.body, size: object.size } : null;
  },
  delete: async (keys) => {
    if (keys.length) await bucket.delete(keys);
  },
};
const blobs = {
  get: async (key: string) => (await bucket.get(key))?.text() ?? null,
  put: async (key: string, value: string) => {
    await bucket.put(key, value);
  },
  delete: (keys: string[]) => store.delete(keys),
  list: async (prefix: string, cursor?: string) => {
    const page = await bucket.list({ prefix, ...(cursor ? { cursor } : {}) });
    return {
      keys: page.objects.map((o) => o.key),
      ...(page.truncated ? { cursor: page.cursor } : {}),
    };
  },
};

const text = (s: string) => new TextEncoder().encode(s);
let admin: ActingUser;
let member: ActingUser;
const clock = () => new Date();

const asStaff = (extra: Record<string, unknown> = {}, user = admin) =>
  context(user, { media: store, clock: () => clock(), ...extra } as never);

async function attempt(promise: Promise<unknown>) {
  try {
    return { ok: true as const, value: await promise };
  } catch (error) {
    return {
      ok: false as const,
      error: error as { code: string; message: string; details?: Record<string, unknown> },
    };
  }
}

async function begin(sha256: string[] = [], extra: Record<string, unknown> = {}) {
  return (await invoke("screens.versionBegin", { sha256 }, asStaff(extra))) as {
    id: string;
    held: string[];
    expiresAt: string;
  };
}

async function put(version: string, bytes: Uint8Array, sha256?: string) {
  return invoke(
    "screens.versionPut",
    { version, sha256: sha256 ?? (await sha256OfBytes(bytes)) },
    asStaff({ upload: { bytes } }),
  ) as Promise<{ sha256: string; size: number; stored: boolean }>;
}

async function seal(version: string, manifest: unknown) {
  return invoke(
    "screens.versionSeal",
    { version, manifest: manifest as never },
    asStaff(),
  ) as Promise<{
    id: string;
    state: string;
    manifestSha256: string;
    unused: string[];
  }>;
}

/** A small build: an entry, a script, a stylesheet. */
function build(tag: string) {
  return [
    {
      path: "index.html",
      bytes: text(`<!doctype html><script src="assets/app.js"></script>${tag}`),
    },
    { path: "assets/app.js", bytes: text(`console.log(${JSON.stringify(tag)})`) },
    { path: "assets/app.css", bytes: text(`body{color:red}/*${tag}*/`) },
  ];
}

async function manifestOf(files: { path: string; bytes: Uint8Array }[]) {
  return screenVersionManifestOf(files, {
    entry: "index.html",
    contract: "v1",
    build: {
      tool: "vite 8",
      from: { repository: "https://example.test/screens", commit: "abc1234" },
    },
  });
}

/** Begins, puts every file and seals: the stored version. */
async function store3(tag: string) {
  const files = build(tag);
  const version = await begin();
  for (const f of files) await put(version.id, f.bytes);
  const manifest = await manifestOf(files);
  return { ...(await seal(version.id, manifest)), manifest, files };
}

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
});

// Each test starts with no upload open (MAX_OPEN_VERSIONS bounds them) and a fresh day's counts
// (DAILY_VERSIONS and DAILY_BYTES bound them).
beforeEach(async () => {
  await rawSql.batch([
    rawSql.statement("DELETE FROM core_screen_day"),
    rawSql.statement(
      "DELETE FROM core_screen_version_upload WHERE version_id IN (SELECT id FROM core_screen_version WHERE state = 'open')",
    ),
    rawSql.statement("DELETE FROM core_screen_version WHERE state = 'open'"),
  ]);
});

describe("a build stored as a version (criterion 2)", () => {
  it("is begun, sent file by file, sealed, and then is exactly its manifest's files", async () => {
    const { id, state, manifestSha256, manifest } = await store3("first");
    expect(state).toBe("sealed");
    expect(manifestSha256).toMatch(/^[0-9a-f]{64}$/);
    const got = (await invoke("screens.versionGet", { version: id }, asStaff())) as {
      files: { path: string; contentType: string }[];
      contract: string;
      sealedBy: string;
      manifest: ScreenVersionManifest;
    };
    expect(got.contract).toBe("v1");
    expect(got.sealedBy).toBe(admin.id);
    expect(got.files.map((f) => [f.path, f.contentType])).toEqual([
      ["assets/app.css", "text/css; charset=utf-8"],
      ["assets/app.js", "text/javascript; charset=utf-8"],
      ["index.html", "text/html; charset=utf-8"],
    ]);
    expect(got.manifest.files).toHaveLength(manifest.files.length);
    // A target finds the file through the store, and its bytes are the ones sent.
    const entry = await screenVersionFile(db.query, id, "index.html");
    expect(entry?.contentType).toBe("text/html; charset=utf-8");
    const object = await bucket.get(entry?.objectKey ?? "");
    expect(await object?.text()).toContain("first");
    expect(await screenVersionFile(db.query, id, "assets/missing.js")).toBeNull();
    // An open version's file is no file of a version yet, even were a row there.
    const open = await begin();
    await rawSql.run(
      "INSERT INTO core_screen_version_file (version_id, path, sha256, size, content_type) SELECT ?, 'index.html', sha256, size, 'text/html' FROM core_screen_blob LIMIT 1",
      open.id,
    );
    expect(await screenVersionFile(db.query, open.id, "index.html")).toBeNull();
  });

  it("stores a file once whatever number of versions name it", async () => {
    const files = build("shared");
    const first = await begin();
    for (const f of files) await put(first.id, f.bytes);
    await seal(first.id, await manifestOf(files));
    const hashes = await Promise.all(files.map((f) => sha256OfBytes(f.bytes)));
    const second = await begin(hashes);
    expect(second.held).toEqual([...hashes].sort());
    // Sent again anyway: nothing is stored twice.
    expect((await put(second.id, files[0]?.bytes as Uint8Array)).stored).toBe(false);
    await seal(second.id, await manifestOf(files));
    const objects = await bucket.list({ prefix: `screens/${hashes[0]}/` });
    expect(objects.objects).toHaveLength(1);
  });

  it("refuses a file that is not the one named: its bytes are hashed on arrival", async () => {
    const version = await begin();
    const named = await sha256OfBytes(text("the real file"));
    const result = await attempt(put(version.id, text("a changed file"), named));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.details?.reason).toBe("hash_mismatch");
    const row = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_screen_blob WHERE sha256 = ?",
      named,
    );
    expect(row?.n).toBe(0);
  });

  it("refuses a manifest whose size for a file is not the size sent with that hash", async () => {
    const files = build("sizes");
    const version = await begin();
    for (const f of files) await put(version.id, f.bytes);
    const manifest = await manifestOf(files);
    const lying = {
      ...manifest,
      files: manifest.files.map((f, i) => (i === 0 ? { ...f, size: f.size + 1 } : f)),
    };
    const result = await attempt(seal(version.id, lying));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.details?.reason).toBe("size_mismatch");
  });

  it("refuses a manifest naming a file never sent", async () => {
    const files = build("missing");
    const version = await begin();
    await put(version.id, files[0]?.bytes as Uint8Array);
    const result = await attempt(seal(version.id, await manifestOf(files)));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.details?.reason).toBe("missing_files");
      expect((result.error.details?.missing as unknown[] | undefined)?.length).toBe(2);
    }
  });

  it("leaves out a file sent that the manifest does not name, and the sweep removes it", async () => {
    const files = build("extra");
    const extra = text("not part of the build");
    const version = await begin();
    for (const f of files) await put(version.id, f.bytes);
    const extraSha = (await put(version.id, extra)).sha256;
    const sealed = await seal(version.id, await manifestOf(files));
    expect(sealed.unused).toEqual([extraSha]);
    expect(await screenVersionFile(db.query, version.id, "extra.txt")).toBeNull();
    const got = (await invoke("screens.versionGet", { version: version.id }, asStaff())) as {
      files: { sha256: string }[];
    };
    expect(got.files.map((f) => f.sha256)).not.toContain(extraSha);
    await sweepScreenVersions(db, new Date(), blobs);
    const left = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_screen_blob WHERE sha256 = ?",
      extraSha,
    );
    expect(left?.n).toBe(0);
    await drainAllBlobDeletions(db.query, blobs, 20);
    expect((await bucket.list({ prefix: `screens/${extraSha}/` })).objects).toHaveLength(0);
  });

  it("takes no file through an operation's input, and needs the upload route for one", async () => {
    const version = await begin();
    const result = await attempt(
      invoke(
        "screens.versionPut",
        { version: version.id, sha256: await sha256OfBytes(text("x")) },
        asStaff(),
      ),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.details?.reason).toBe("no_file");
  });
});

describe("a build of many files (review M1: a statement takes at most 100 parameters)", () => {
  it("is stored and sealed with 120 files, and a second build of 300 hashes is told the 120 it holds", async () => {
    const files = [
      { path: "index.html", bytes: text("<!doctype html>many") },
      ...Array.from({ length: 119 }, (_, i) => ({
        path: `assets/chunk-${i}.js`,
        bytes: text(`export const n = ${i}; // many`),
      })),
    ];
    const first = await begin();
    for (const f of files) await put(first.id, f.bytes);
    const sealed = await seal(first.id, await manifestOf(files));
    expect(sealed.state).toBe("sealed");
    const hashes = await Promise.all(files.map((f) => sha256OfBytes(f.bytes)));
    const fresh = Array.from({ length: 180 }, (_, i) => i.toString(16).padStart(64, "c"));
    const second = await begin([...hashes, ...fresh]);
    expect(second.held).toEqual([...hashes].sort());
    // Each held file is claimed for the open version, in one statement.
    const claimed = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_screen_version_upload WHERE version_id = ?",
      second.id,
    );
    expect(claimed?.n).toBe(120);
    expect((await seal(second.id, await manifestOf(files))).state).toBe("sealed");
  });
});

describe("a version's kind", () => {
  it("is web, the only kind there is: another is refused by the operation and the database", async () => {
    const version = await begin();
    const got = (await invoke("screens.versionGet", { version: version.id }, asStaff())) as {
      kind: string;
    };
    expect(got.kind).toBe("web");
    const refused = await attempt(
      invoke("screens.versionBegin", { kind: "admin" as never }, asStaff()),
    );
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error.code).toBe("invalid_input");
    const raw = await attempt(
      rawSql.run(
        "INSERT INTO core_screen_version (id, kind, state, created_at, created_by, expires_at) VALUES ('scv_kind', 'admin', 'open', '2026-01-01T00:00:00.000Z', 'u', '2999-01-01T00:00:00.000Z')",
      ),
    );
    expect(raw.ok).toBe(false);
    if (!raw.ok) expect(databaseFailure(raw.error).kind).toBe("check");
  });
});

describe("the manifest's checks", () => {
  it("bounds a manifest's files and their bytes together", async () => {
    const one = { path: "index.html", sha256: "a".repeat(64), size: 1 };
    const base = {
      format: "cos-screens/1",
      entry: "index.html",
      contract: "v1",
      build: { tool: "t" },
    };
    const many = Array.from({ length: SCREEN_VERSION_LIMITS.maxFiles + 1 }, (_, i) =>
      i === 0 ? one : { ...one, path: `f${i}.js` },
    );
    expect(screenVersionManifestSchema.safeParse({ ...base, files: many }).success).toBe(false);
    const big = SCREEN_VERSION_LIMITS.maxFileBytes;
    const heavy = [one, ...[1, 2, 3].map((i) => ({ ...one, path: `b${i}.js`, size: big }))];
    expect(screenVersionManifestProblems({ entry: "index.html", files: heavy })).toEqual([
      expect.objectContaining({ message: expect.stringMatching(/together/) }),
    ]);
  });

  it("refuses a repository address that carries a token, a password, a query or a fragment (review S3)", async () => {
    for (const bad of [
      "https://gitlab-ci-token:glcbt-secret@gitlab.example/org/screens.git",
      "https://user@github.com/org/screens",
      "https://github.com/org/screens?token=x",
      "https://github.com/org/screens#x",
      "https://github.com/org/ screens",
    ]) {
      expect(repositoryProblem(bad), bad).not.toBeNull();
      const files = build("repo");
      await expect(
        screenVersionManifestOf(files, {
          entry: "index.html",
          contract: "v1",
          build: { tool: "t", from: { repository: bad } },
        }),
      ).rejects.toThrow();
    }
    for (const good of ["https://github.com/org/screens.git", "git@github.com:org/screens.git"]) {
      expect(repositoryProblem(good), good).toBeNull();
    }
  });

  it("takes an entry whose extension is in capitals, as its content type does (review F7)", () => {
    const file = { path: "INDEX.HTML", sha256: "a".repeat(64), size: 1 };
    expect(screenVersionManifestProblems({ entry: "INDEX.HTML", files: [file] })).toEqual([]);
  });

  it("refuses paths that leave the version, are absolute, hold a NUL or are too long", () => {
    for (const bad of [
      "../index.html",
      "assets/../../x.js",
      "/index.html",
      "assets//app.js",
      "assets/./app.js",
      "assets\\app.js",
      "a\u0000.js",
      "a b.js",
      "C:/x.js",
      "%2e%2e/x.js",
      `${"a".repeat(SCREEN_VERSION_LIMITS.maxPathLength)}.js`,
      `${"d/".repeat(SCREEN_VERSION_LIMITS.maxPathDepth)}x.js`,
      "script.php",
      "noextension",
      "",
    ]) {
      expect(screenPathProblem(bad), JSON.stringify(bad)).not.toBeNull();
    }
    expect(screenPathProblem("/index.html")).toMatch(/relative/);
    // Long by its parts, each under a part's limit.
    expect(screenPathProblem(`${`${"a".repeat(60)}/`.repeat(3)}${"b".repeat(30)}.js`)).toMatch(
      /at most 200/,
    );
    for (const good of [
      "index.html",
      "assets/index-BwX3k_9a.js",
      ".well-known/x.json",
      "a@2x.png",
    ]) {
      expect(screenPathProblem(good), good).toBeNull();
    }
  });

  it("refuses at seal a traversal, two names differing only in case, a file that is a folder, an entry not among the files, a content type and too many files", async () => {
    const files = build("checks");
    const version = await begin();
    for (const f of files) await put(version.id, f.bytes);
    const manifest = await manifestOf(files);
    const [first] = manifest.files as [ScreenVersionManifest["files"][number]];
    const cases: [string, unknown][] = [
      ["traversal", { ...manifest, files: [...manifest.files, { ...first, path: "../x.html" }] }],
      ["case", { ...manifest, files: [...manifest.files, { ...first, path: "INDEX.html" }] }],
      [
        "folder",
        { ...manifest, files: [...manifest.files, { ...first, path: "index.html/x.html" }] },
      ],
      ["entry", { ...manifest, entry: "other.html" }],
      ["entry not html", { ...manifest, entry: "assets/app.js" }],
      [
        "content type",
        { ...manifest, files: manifest.files.map((f) => ({ ...f, contentType: "text/html" })) },
      ],
      ["contract", { ...manifest, contract: "1" }],
      [
        "count",
        {
          ...manifest,
          files: Array.from({ length: SCREEN_VERSION_LIMITS.maxFiles + 1 }, (_, i) => ({
            ...first,
            path: `f${i}.js`,
          })),
        },
      ],
      [
        "total",
        {
          ...manifest,
          files: Array.from({ length: 3 }, (_, i) => ({
            ...first,
            path: `big${i}.js`,
            size: SCREEN_VERSION_LIMITS.maxFileBytes,
          })),
        },
      ],
      ["a person's name", { ...manifest, build: { ...manifest.build, by: "Ada Lovelace" } }],
    ];
    for (const [name, bad] of cases) {
      const result = await attempt(seal(version.id, bad));
      expect(result.ok, name).toBe(false);
      if (!result.ok) expect(result.error.code, name).toBe("invalid_input");
    }
    // Still open, and seals with the right manifest.
    expect((await seal(version.id, manifest)).state).toBe("sealed");
  });

  it("refuses a file larger than a version's largest", async () => {
    const version = await begin();
    const big = new Uint8Array(SCREEN_VERSION_LIMITS.maxFileBytes + 1);
    const result = await attempt(put(version.id, big, "0".repeat(64)));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.details?.reason).toBe("too_large");
  });

  it("bounds what one unsealed version may be sent", async () => {
    const version = await begin();
    // Near the total: fill the version's claims, then one more is refused.
    await rawSql.run(
      "INSERT INTO core_screen_version_upload (version_id, sha256, size, received_at) VALUES (?, ?, ?, ?)",
      version.id,
      "f".repeat(64),
      SCREEN_VERSION_LIMITS.maxTotalBytes - 4,
      new Date().toISOString(),
    );
    const bytes = text("12345");
    const result = await attempt(put(version.id, bytes));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.details?.reason).toBe("too_large");
    // Refused before its bytes were stored.
    const sha = await sha256OfBytes(bytes);
    expect((await bucket.list({ prefix: `screens/${sha}/` })).objects).toHaveLength(0);
  });

  it("refuses a version's file past its 1000th, before its bytes are stored", async () => {
    const version = await begin();
    await uploadRows(version.id, SCREEN_VERSION_LIMITS.maxFiles, 0, 4096);
    const bytes = text(`one too many ${version.id}`);
    const result = await attempt(put(version.id, bytes));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.details?.reason).toBe("too_many_files");
    const sha = await sha256OfBytes(bytes);
    expect((await bucket.list({ prefix: `screens/${sha}/` })).objects).toHaveLength(0);
  });
});

describe("a sealed version never changes", () => {
  it("is refused by every operation that writes a version", async () => {
    const { id, files, manifest } = await store3("fixed");
    for (const result of [
      await attempt(put(id, text("one more file"))),
      await attempt(seal(id, manifest)),
      await attempt(put(id, files[0]?.bytes as Uint8Array)),
    ]) {
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.details?.reason).toBe("sealed");
    }
  });

  it("is refused by the database whatever writes it", async () => {
    const { id } = await store3("sql");
    const refusals = [
      "UPDATE core_screen_version SET entry = 'other.html' WHERE id = ?1",
      "UPDATE core_screen_version SET kind = 'web' WHERE id = ?1",
      "UPDATE core_screen_version SET state = 'open', expires_at = '2999-01-01' WHERE id = ?1",
      "UPDATE core_screen_version_file SET sha256 = 'x' WHERE version_id = ?1",
      "DELETE FROM core_screen_version_file WHERE version_id = ?1",
      "INSERT INTO core_screen_version_file (version_id, path, sha256, size, content_type) SELECT ?1, 'more.js', sha256, size, 'text/javascript' FROM core_screen_blob LIMIT 1",
      "UPDATE core_screen_blob SET size = size + 1 WHERE sha256 IN (SELECT sha256 FROM core_screen_version_file WHERE version_id = ?1)",
      "UPDATE core_screen_blob SET object_key = 'elsewhere' WHERE sha256 IN (SELECT sha256 FROM core_screen_version_file WHERE version_id = ?1)",
      "DELETE FROM core_screen_blob WHERE sha256 IN (SELECT sha256 FROM core_screen_version_file WHERE version_id = ?1)",
      // One of the last ten: kept.
      "DELETE FROM core_screen_version WHERE id = ?1",
      "INSERT INTO core_screen_version (id, kind, state, created_at, created_by, sealed_at, sealed_by, manifest, manifest_sha256, entry, contract, build_tool, file_count, total_bytes) VALUES (?1 || 'x', 'web', 'sealed', '2026-01-01T00:00:00.000Z', 'u', '2026-01-01T00:00:00.000Z', 'u', '{}', 'x', 'index.html', 'v1', 't', 0, 0)",
    ];
    for (const statement of refusals) {
      const result = await attempt(rawSql.run(statement, id));
      expect(result.ok, statement).toBe(false);
      if (!result.ok) expect(result.error.message, statement).toMatch(/core_screen_/);
    }
    const files = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_screen_version_file WHERE version_id = ?",
      id,
    );
    expect(files?.n).toBe(3);
  });

  // INSERT OR REPLACE is SQLite's own statement: Postgres has none, so the case is SQLite's.
  it.skipIf(onPostgres(db.query))(
    "is not replaced by INSERT OR REPLACE, which fires no delete trigger (review M2)",
    async () => {
      const { id } = await store3("replace");
      const replaced = await attempt(
        rawSql.run(
          "INSERT OR REPLACE INTO core_screen_version (id, kind, state, created_at, created_by, expires_at) VALUES (?, 'web', 'open', ?, 'u', '2999-01-01')",
          id,
          new Date().toISOString(),
        ),
      );
      expect(replaced.ok).toBe(false);
      if (!replaced.ok) expect(replaced.error.message).toMatch(/core_screen_version_open_first/);
      const file = await screenVersionFile(db.query, id, "index.html");
      const before = await rawSql.first(
        "SELECT * FROM core_screen_blob WHERE sha256 = ?",
        file?.sha256,
      );
      // A held file's row is kept as it is: the replace is ignored, not applied.
      await rawSql.run(
        "INSERT OR REPLACE INTO core_screen_blob (sha256, size, object_key, stored_at, last_put_at) VALUES (?, 999, ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
        file?.sha256,
        `screens/${file?.sha256}/scv_${"Z".repeat(26)}`,
      );
      expect(
        await rawSql.first("SELECT * FROM core_screen_blob WHERE sha256 = ?", file?.sha256),
      ).toEqual(before);
      // Nor is another file's row taken out by reusing its key.
      const other = await screenVersionFile(db.query, id, "assets/app.js");
      await rawSql.run(
        "INSERT OR REPLACE INTO core_screen_blob (sha256, size, object_key, stored_at, last_put_at) VALUES (?, 1, ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
        "d".repeat(64),
        other?.objectKey,
      );
      expect(await screenVersionFile(db.query, id, "assets/app.js")).toEqual(other);
      const versionRow = await rawSql.first(
        "SELECT state, manifest IS NOT NULL AS m FROM core_screen_version WHERE id = ?",
        id,
      );
      expect(versionRow).toEqual({ state: "sealed", m: 1 });
    },
  );

  it("keeps a file's key to its own hash and version, whatever inserts the row (review B1)", async () => {
    for (const key of [
      "media/private-thing",
      `screens/${"b".repeat(64)}/scv_${"0".repeat(26)}`,
      `screens/${"a".repeat(64)}/not-a-version`,
      `screens/${"a".repeat(64)}/scv_${"0".repeat(25)}%`,
    ]) {
      const result = await attempt(
        rawSql.run(
          "INSERT INTO core_screen_blob (sha256, size, object_key, stored_at, last_put_at) VALUES (?, 1, ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
          "a".repeat(64),
          key,
        ),
      );
      expect(result.ok, key).toBe(false);
      if (!result.ok) expect(databaseFailure(result.error).kind, key).toBe("check");
    }
  });

  it("is out of reach of query.sql, which refuses core tables", async () => {
    for (const sql of [
      "SELECT * FROM core_screen_version",
      "UPDATE core_screen_version SET entry = 'x'",
    ]) {
      const result = await attempt(invoke("query.sql", { sql }, asStaff()));
      expect(result.ok, sql).toBe(false);
    }
  });
});

describe("who may store a version", () => {
  it("needs screens:upload: a member without it is refused", async () => {
    const result = await attempt(invoke("screens.versionBegin", {}, asStaff({}, member)));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("forbidden");
  });

  it("is a person: an assistant or MCP caller is refused", async () => {
    for (const actor of ["assistant", "mcp"] as const) {
      const result = await attempt(invoke("screens.versionBegin", {}, asStaff({ actor })));
      expect(result.ok, actor).toBe(false);
    }
  });

  it("is staff: a customer or the public is told no such operation exists", async () => {
    for (const principal of [{ kind: "public" as const }]) {
      const result = await attempt(
        coreInvoker.invokeByName("screens.versionList", {}, { principal, db } as never),
      );
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("unknown_operation");
    }
  });

  it("is sent files only with a staff device token, never a cookie", async () => {
    const version = await begin();
    const bytes = text("by route");
    const sha = await sha256OfBytes(bytes);
    const response = await handleScreenVersions(
      new Request(`https://host.test/api/v1/screens/versions/${version.id}/files/${sha}`, {
        method: "PUT",
        headers: { cookie: "session=whatever" },
        body: bytes,
      }),
      {
        invoker: { invokeByName: () => Promise.reject(new Error("never reached")) },
        context: async () => asStaff(),
        media: store,
      },
    );
    expect(response.status).toBe(401);
  });
});

describe("the retention rule and the sweep", () => {
  it("sweeps an upload never sealed after its time, with the files only it was sent", async () => {
    const version = await begin();
    const lone = await put(version.id, text(`only in an abandoned upload ${version.id}`));
    await sweepScreenVersions(db, new Date(Date.now() + 25 * 3_600_000), blobs);
    const row = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_screen_version WHERE id = ?",
      version.id,
    );
    expect(row?.n).toBe(0);
    const blob = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_screen_blob WHERE sha256 = ?",
      lone.sha256,
    );
    expect(blob?.n).toBe(0);
    await drainAllBlobDeletions(db.query, blobs, 20);
    expect((await bucket.list({ prefix: `screens/${lone.sha256}/` })).objects).toHaveLength(0);
  });

  it("keeps a file only an open version was sent while it is open (review F1)", async () => {
    const version = await begin();
    const sent = await put(version.id, text(`sent to an open version ${version.id}`));
    await sweepScreenVersions(db, new Date(), blobs);
    const row = await rawSql.first<{ object_key: string }>(
      "SELECT object_key FROM core_screen_blob WHERE sha256 = ?",
      sent.sha256,
    );
    expect(row).not.toBeNull();
    expect(await bucket.get(row?.object_key ?? "")).not.toBeNull();
  });

  it("leaves an object an open version is being sent, before its row commits (review S1, F1)", async () => {
    const version = await begin();
    const sha = "9".repeat(64);
    const key = `screens/${sha}/${version.id}`;
    await bucket.put(key, "in flight");
    await sweepScreenVersions(db, new Date(), blobs);
    expect(await bucket.get(key)).not.toBeNull();
  });

  it("leaves an upload begun and stored while the sweep lists the bucket (review S1)", async () => {
    let raced: { id: string; sha256: string } | null = null;
    const racing = {
      ...blobs,
      list: async (prefix: string, cursor?: string) => {
        if (!raced) {
          const version = await begin();
          const bytes = text(`stored while listed ${version.id}`);
          const sent = await put(version.id, bytes);
          raced = { id: version.id, sha256: sent.sha256 };
        }
        return blobs.list(prefix, cursor);
      },
    };
    await sweepScreenVersions(db, new Date(), racing);
    const got = raced as { id: string; sha256: string } | null;
    const row = await rawSql.first<{ object_key: string }>(
      "SELECT object_key FROM core_screen_blob WHERE sha256 = ?",
      got?.sha256,
    );
    expect(await bucket.get(row?.object_key ?? "")).not.toBeNull();
  });

  it("deletes a stray object no row names once its version is no longer open", async () => {
    await bucket.put("screens/".concat("e".repeat(64), "/scv_00000000000000000000000000"), "stray");
    const result = await sweepScreenVersions(db, new Date(), blobs);
    expect(result.strays).toBeGreaterThanOrEqual(1);
    expect(await bucket.get(`screens/${"e".repeat(64)}/scv_00000000000000000000000000`)).toBeNull();
  });

  it("holds the bounds against calls at once (review S2)", async () => {
    // Five begins at once: three open.
    const begun = await Promise.all(Array.from({ length: 5 }, () => attempt(begin())));
    expect(begun.filter((r) => r.ok)).toHaveLength(MAX_OPEN_VERSIONS);
    const [open] = begun.filter((r) => r.ok).map((r) => (r as { value: { id: string } }).value);
    // Three 20 MB files at once into one version: no more than its 50 MB.
    const big = (n: number) => {
      const bytes = new Uint8Array(20 * 1024 * 1024);
      bytes[0] = n;
      return bytes;
    };
    const puts = await Promise.all([1, 2, 3].map((n) => attempt(put(open?.id as string, big(n)))));
    expect(puts.filter((r) => r.ok).length).toBeLessThanOrEqual(2);
    const total = await rawSql.first<{ n: number }>(
      "SELECT coalesce(sum(size), 0) AS n FROM core_screen_version_upload WHERE version_id = ?",
      open?.id,
    );
    expect(total?.n).toBeLessThanOrEqual(SCREEN_VERSION_LIMITS.maxTotalBytes);
  });

  it("counts a version's files and bytes in the write, at the SDK's limits", async () => {
    const version = await begin();
    await uploadRows(version.id, SCREEN_VERSION_LIMITS.maxFiles, 0);
    const many = await attempt(
      rawSql.run(
        "INSERT INTO core_screen_version_upload (version_id, sha256, size, received_at) VALUES (?, ?, 0, '2026-01-01T00:00:00.000Z')",
        version.id,
        "e".repeat(64),
      ),
    );
    expect(many.ok).toBe(false);
    if (!many.ok) expect(many.error.message).toMatch(/core_screen_version_too_many_files/);
    const other = await begin();
    await rawSql.run(
      "INSERT INTO core_screen_version_upload (version_id, sha256, size, received_at) VALUES (?, ?, ?, '2026-01-01T00:00:00.000Z')",
      other.id,
      "e".repeat(64),
      SCREEN_VERSION_LIMITS.maxTotalBytes,
    );
    const over = await attempt(
      rawSql.run(
        "INSERT INTO core_screen_version_upload (version_id, sha256, size, received_at) VALUES (?, ?, 1, '2026-01-01T00:00:00.000Z')",
        other.id,
        "f".repeat(64),
      ),
    );
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.error.message).toMatch(/core_screen_version_too_large/);
  });

  it("bounds the versions begun and the bytes newly stored a day (review S2)", async () => {
    const today = new Date().toISOString().slice(0, 10);
    await rawSql.run(
      "INSERT INTO core_screen_day (day, versions, bytes) VALUES (?, ?, ?)",
      today,
      DAILY_VERSIONS - 1,
      DAILY_BYTES - 4,
    );
    const version = await begin();
    const result = await attempt(put(version.id, text("12345 new today")));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.details?.reason).toBe("day_full");
    const more = await attempt(begin());
    expect(more.ok).toBe(false);
    if (!more.ok) expect(more.error.details?.reason).toBe("day_full");
  });

  it("bounds how many uploads are open at once", async () => {
    // Earlier tests left some open: sweep them as if a day had passed.
    await sweepScreenVersions(db, new Date(Date.now() + 25 * 3_600_000), blobs);
    for (let i = 0; i < MAX_OPEN_VERSIONS; i++) await begin();
    const result = await attempt(begin());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.details?.reason).toBe("too_many_open");
    await sweepScreenVersions(db, new Date(Date.now() + 25 * 3_600_000), blobs);
  });

  it("keeps the last ten sealed versions and any held, and removes the rest", async () => {
    const made: string[] = [];
    for (let i = 0; i < KEPT_VERSIONS + 2; i++) made.push((await store3(`kept ${i}`)).id);
    const sealed = (
      await rawSql.all<{ id: string }>(
        "SELECT id FROM core_screen_version WHERE state = 'sealed' ORDER BY sealed_at DESC, id DESC",
      )
    ).map((r) => r.id);
    const kept = sealed.slice(0, KEPT_VERSIONS);
    const oldest = sealed[sealed.length - 1] as string;
    // Step 4's seam: a held version stays whatever its age.
    await rawSql.run(
      "INSERT INTO core_screen_version_hold (version_id, reason, until, created_at) VALUES (?, 'published', NULL, ?)",
      oldest,
      new Date().toISOString(),
    );
    await sweepScreenVersions(db, new Date(), blobs);
    const after = (
      await rawSql.all<{
        id: string;
      }>("SELECT id FROM core_screen_version WHERE state = 'sealed'")
    ).map((r) => r.id);
    expect(after.sort()).toEqual([...kept, oldest].sort());
    // A removed version's files are gone with it; a kept one's are all still served.
    for (const id of kept) {
      expect(await screenVersionFile(db.query, id, "index.html"), id).not.toBeNull();
    }
    // The hold ends, and the next sweep lets it go.
    await rawSql.run(
      "UPDATE core_screen_version_hold SET until = ? WHERE version_id = ?",
      new Date(Date.now() - 1000).toISOString(),
      oldest,
    );
    await sweepScreenVersions(db, new Date(), blobs);
    const gone = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_screen_version WHERE id = ?",
      oldest,
    );
    expect(gone?.n).toBe(0);
    // Every file a kept version names is still in the bucket after the deletions drain.
    await drainAllBlobDeletions(db.query, blobs, 50);
    for (const id of kept) {
      const file = await screenVersionFile(db.query, id, "assets/app.js");
      expect(await bucket.get(file?.objectKey ?? ""), id).not.toBeNull();
    }
    expect(made).toHaveLength(KEPT_VERSIONS + 2);
  });
});

describe.skipIf(clientScopesHeld())("another client (criterion 7, as far as versions go)", () => {
  let otherAdmin: ActingUser;
  beforeAll(async () => {
    otherAdmin = await otherClient();
  });
  const asOther = (extra: Record<string, unknown> = {}) =>
    ({ ...context(otherAdmin), db: otherDb, media: store, ...extra }) as never;

  it("cannot list, read or reference a version or a file of this client's, even by its hash", async () => {
    const { id, files } = await store3("only ours");
    const hashes = await Promise.all(files.map((f) => sha256OfBytes(f.bytes)));
    const listed = (await invoke("screens.versionList", {}, asOther())) as {
      versions: { id: string }[];
    };
    expect(listed.versions.map((v) => v.id)).not.toContain(id);
    const got = await attempt(invoke("screens.versionGet", { version: id }, asOther()));
    expect(got.ok).toBe(false);
    if (!got.ok) expect(got.error.code).toBe("not_found");
    expect(await screenVersionFile(otherDb.query, id, "index.html")).toBeNull();
    // Its own upload, naming our files by hash: it holds none of them.
    const mine = (await invoke("screens.versionBegin", { sha256: hashes }, asOther())) as {
      id: string;
      held: string[];
    };
    expect(mine.held).toEqual([]);
    const sealed = await attempt(
      invoke(
        "screens.versionSeal",
        { version: mine.id, manifest: await manifestOf(files) },
        asOther(),
      ),
    );
    expect(sealed.ok).toBe(false);
    if (!sealed.ok) expect(sealed.error.details?.reason).toBe("missing_files");
    // Nor can it put into ours.
    const into = await attempt(
      invoke(
        "screens.versionPut",
        { version: id, sha256: hashes[0] as string },
        asOther({ upload: { bytes: files[0]?.bytes } }),
      ),
    );
    expect(into.ok).toBe(false);
    if (!into.ok) expect(into.error.code).toBe("not_found");
    const count = await otherRawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_screen_version_file",
    );
    expect(count?.n).toBe(0);
  });
});
