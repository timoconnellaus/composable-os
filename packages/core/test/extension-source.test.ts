// Extension source as rows (stage 68 step 3, ADR 1310 decision 15; acceptance criterion 11 in the
// store): versions, the working copy, eject, the shipped record and the build and summary caches,
// in the client's schema, in place of the ExtensionWorkspace Durable Object. Two handles on two
// pools stand for two processes: their commits to one extension run one after the other, each on
// the version the other made.
import { createPostgresCrmDb, createPostgresPool } from "@composable-os/db/postgres";
import { env } from "@composable-os/db/testing/env";
import { afterAll, describe, expect, it } from "vitest";
import { contentHash, EXTENSION_BUILDS_KEPT, extensionSource } from "../src/extensions/source.ts";
import { db, rawSql } from "./database.ts";
import { schema } from "./postgres/schema.ts";

const author = { name: "Ada", email: "ada@example.com" };
const source = extensionSource(db);

// A second process: its own pool and handle on the same schema.
const otherPool = createPostgresPool(env.HYPERDRIVE.connectionString, { max: 4 });
const other = extensionSource(createPostgresCrmDb({ connection: otherPool, schema }));

afterAll(async () => {
  await otherPool.end();
});

describe("versions", () => {
  it("commits a set of files as a version, lists versions newest first and reads files at each", async () => {
    const first = await source.commit({
      id: "notes",
      files: { "index.ts": "export const a = 1;\n", "lib/util.ts": "export {};\n" },
      message: "First",
      author,
    });
    expect(first.changed).toBe(true);
    expect(first.commit).toMatch(/^[0-9a-f]{40}$/);
    const second = await source.commit({
      id: "notes",
      files: { "index.ts": "export const a = 2;\n" },
      message: "Second",
      author,
    });
    expect(second.changed).toBe(true);
    expect(second.commit).not.toBe(first.commit);

    const versions = await source.versions("notes");
    expect(versions.map((v) => [v.commit, v.message])).toEqual([
      [second.commit, "Second"],
      [first.commit, "First"],
    ]);
    expect(Number.isNaN(Date.parse(versions[0]?.at ?? ""))).toBe(false);
    // Rolling back reinstalls an earlier version: its files are all still there.
    expect(await source.files("notes", first.commit)).toEqual({
      "index.ts": "export const a = 1;\n",
      "lib/util.ts": "export {};\n",
    });
    expect(await source.files("notes", second.commit)).toEqual({
      "index.ts": "export const a = 2;\n",
    });
    // A file's text is kept once, however many versions hold it.
    const blobs = await rawSql.first<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_extension_blob WHERE text = ?",
      "export {};\n",
    );
    expect(blobs?.n).toBe(1);
  });

  it("returns the head unchanged when the files are the head's", async () => {
    const files = { "index.ts": "export const same = true;\n" };
    const made = await source.commit({ id: "same", files, message: "One", author });
    const again = await source.commit({ id: "same", files, message: "Two", author });
    expect(again).toEqual({ commit: made.commit, changed: false });
    expect((await source.versions("same")).length).toBe(1);
  });

  it("refuses a bad extension id, a bad path and an unknown version", async () => {
    await expect(
      source.commit({ id: "Bad-Id", files: { "a.ts": "" }, message: "m", author }),
    ).rejects.toThrow(/Invalid extension id/);
    await expect(
      source.commit({ id: "paths", files: { "../a.ts": "" }, message: "m", author }),
    ).rejects.toThrow(/Invalid file path/);
    await expect(source.files("notes", "0".repeat(40))).rejects.toThrow(/No version/);
    expect(await source.versions("never")).toEqual([]);
  });
});

describe("the working copy", () => {
  it("is written, shows what differs from its head, and is committed", async () => {
    expect(await source.workingCopy("draft")).toEqual({
      id: "draft",
      exists: false,
      head: null,
      files: {},
      changed: [],
      ejected: false,
    });
    const written = await source.writeFiles({
      id: "draft",
      files: { "index.ts": "one\n", "b.ts": "b\n" },
      replace: false,
    });
    expect(written).toEqual({
      id: "draft",
      head: null,
      paths: ["b.ts", "index.ts"],
      changed: true,
      ejected: false,
    });
    expect(await source.listWorkspace()).toContainEqual({
      id: "draft",
      changed: true,
      ejected: false,
    });

    const committed = await source.commitWorkingCopy({ id: "draft", message: "Draft", author });
    expect(committed.changed).toBe(true);
    expect(await source.listWorkspace()).toContainEqual({
      id: "draft",
      changed: false,
      ejected: false,
    });

    // An edit, a deletion and a new file.
    await source.writeFiles({
      id: "draft",
      files: { "index.ts": "two\n", "b.ts": null, "c/d.ts": "d\n" },
      replace: false,
    });
    const copy = await source.workingCopy("draft");
    expect(copy).toEqual({
      id: "draft",
      exists: true,
      head: committed.commit,
      files: { "c/d.ts": "d\n", "index.ts": "two\n" },
      changed: ["b.ts", "c/d.ts", "index.ts"],
      ejected: false,
    });
    expect(await source.workingCopy("draft", { paths: ["index.ts"], status: false })).toEqual({
      ...copy,
      files: { "index.ts": "two\n" },
      changed: [],
    });
    expect((await source.workingCopy("draft", { paths: [] })).files).toEqual({});

    // `replace` leaves only the files given.
    const replaced = await source.writeFiles({
      id: "draft",
      files: { "only.ts": "x\n" },
      replace: true,
    });
    expect(replaced.paths).toEqual(["only.ts"]);
  });

  it("commit replaces the working copy with the files committed", async () => {
    await source.writeFiles({ id: "wc", files: { "stale.ts": "s\n" }, replace: false });
    await source.commit({ id: "wc", files: { "index.ts": "i\n" }, message: "m", author });
    const copy = await source.workingCopy("wc");
    expect(copy.files).toEqual({ "index.ts": "i\n" });
    expect(copy.changed).toEqual([]);
  });

  it("refuses to commit an empty working copy", async () => {
    await expect(source.commitWorkingCopy({ id: "nothing", message: "m", author })).rejects.toThrow(
      /no files to commit/,
    );
  });
});

describe("eject and the shipped record", () => {
  const shipped = { "index.ts": "export const shipped = 1;\n" };

  it("commits shipped source once, says whether it holds it, and stops after an eject", async () => {
    const first = await source.commitShipped({ id: "pack", files: shipped, version: "1.0.0" });
    expect(first.changed).toBe(true);
    expect(await source.commitShipped({ id: "pack", files: shipped, version: "1.0.0" })).toEqual({
      commit: first.commit,
      changed: false,
    });
    expect((await source.versions("pack"))[0]?.message).toBe("Shipped pack 1.0.0");
    expect(await source.holdsShipped([{ id: "pack", commit: first.commit }])).toBe(true);
    expect(await source.holdsShipped([{ id: "pack", commit: "f".repeat(40) }])).toBe(false);
    expect(await source.holdsShipped([{ id: "absent", commit: first.commit }])).toBe(false);

    const ejected = await source.eject({ id: "pack", files: shipped });
    expect(ejected).toMatchObject({ id: "pack", head: first.commit, changed: true, ejected: true });
    expect(await source.listWorkspace()).toContainEqual({
      id: "pack",
      changed: true,
      ejected: true,
    });
    await expect(
      source.commitShipped({ id: "pack", files: shipped, version: "1.0.1" }),
    ).rejects.toThrow(/was ejected/);
  });
});

describe("the caches", () => {
  it("knows each version's source hash", async () => {
    const files = { "index.ts": "export const h = 1;\n" };
    const { commit } = await source.commit({ id: "hashed", files, message: "m", author });
    expect(await source.sourceHashOf("hashed", commit)).toBe(await contentHash(files));
  });

  it("keeps builds by key, the newest EXTENSION_BUILDS_KEPT", async () => {
    expect(await source.cachedBuild("k-missing")).toBeNull();
    for (let i = 0; i < EXTENSION_BUILDS_KEPT + 3; i += 1) {
      await source.storeBuild(`k-${i}`, { ok: true, modules: { "index.js": `// ${i}` } });
    }
    expect(await source.cachedBuild(`k-${EXTENSION_BUILDS_KEPT + 2}`)).toEqual({
      ok: true,
      modules: { "index.js": `// ${EXTENSION_BUILDS_KEPT + 2}` },
    });
    expect(await source.cachedBuild("k-0")).toBeNull();
    const kept = await rawSql.first<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_extension_build",
    );
    expect(kept?.n).toBe(EXTENSION_BUILDS_KEPT);
  });

  it("keeps a proposal's summary by version and base", async () => {
    expect(await source.cachedSummary("notes", "c1", null)).toBeUndefined();
    await source.storeSummary("notes", "c1", null, { text: "first", model: "m" });
    await source.storeSummary("notes", "c1", "c0", { text: "against c0", model: "m" });
    await source.storeSummary("notes", "c1", null, { text: "again", model: "m2" });
    expect(await source.cachedSummary("notes", "c1", null)).toEqual({ text: "again", model: "m2" });
    expect(await source.cachedSummary("notes", "c1", "c0")).toEqual({
      text: "against c0",
      model: "m",
    });
  });
});

describe("one writer per extension", () => {
  it("runs commits to one extension from two processes one after the other", async () => {
    const commits = await Promise.all(
      [0, 1, 2, 3, 4, 5].map((i) =>
        (i % 2 === 0 ? source : other).commit({
          id: "race",
          files: { "index.ts": `export const n = ${i};\n` },
          message: `Commit ${i}`,
          author,
        }),
      ),
    );
    expect(commits.every((c) => c.changed)).toBe(true);
    expect(new Set(commits.map((c) => c.commit)).size).toBe(6);
    // One line of six versions, each on the one before it.
    const rows = await rawSql.all<{ version_id: string; parent: string | null; seq: number }>(
      "SELECT version_id, parent, seq FROM core_extension_version WHERE extension_id = 'race' ORDER BY seq",
    );
    expect(rows.map((r) => Number(r.seq))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(rows[0]?.parent).toBeNull();
    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i]?.parent).toBe(rows[i - 1]?.version_id);
    }
    const head = await source.workingCopy("race", { paths: [], status: false });
    expect(head.head).toBe(rows.at(-1)?.version_id);
  });

  it("does not lose an edit written while a working copy is committed", async () => {
    await source.writeFiles({ id: "edits", files: { "a.ts": "a\n" }, replace: false });
    await Promise.all([
      source.commitWorkingCopy({ id: "edits", message: "m", author }),
      other.writeFiles({ id: "edits", files: { "b.ts": "b\n" }, replace: false }),
    ]);
    const copy = await source.workingCopy("edits");
    expect(copy.files).toEqual({ "a.ts": "a\n", "b.ts": "b\n" });
    // Whichever ran first, the flag says whether b.ts is in the head.
    const headFiles = copy.head ? await source.files("edits", copy.head) : {};
    const inHead = "b.ts" in headFiles;
    expect((await source.listWorkspace()).find((e) => e.id === "edits")?.changed).toBe(!inHead);
  });
});
