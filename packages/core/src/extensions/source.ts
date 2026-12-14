// Extension source as rows in the client's schema (stage 68 step 3, ADR 1310 decision 15), in
// place of the ExtensionWorkspace Durable Object and its git repositories (migration 1750).
//
// What the host asks of it is narrower than git: commit a whole set of files with a message and an
// author, list versions newest first, read the files at a version, keep one working copy per
// extension, and the caches the executor reads (builds by build key, summaries of proposals). A
// version id is opaque to everything above this module (`core_extensions.commit_oid`, run history,
// proposals, the sandbox's ids): here it is 40 hex characters of a SHA-256 of the parent, the
// files, the message, the author and the time.
//
// **One writer per extension.** A write reads what it needs, plans its statements, and runs them as
// one batch whose first statement moves the extension's `revision` from the value it read; when
// another write moved it first, that statement fails the table's check
// (`core_extension_source_moved`), nothing of the batch is kept, and the write reads and plans
// again. Batches of one client already run one at a time under its lock (stage 67), so a commit
// always lands on the version before it, from any process. This replaces the Durable Object's
// promise chain, which held in one object only.
//
// Builds and summaries are caches by content: any writer may store one, and the last one stays.
import type { CrmDb } from "@composable-os/db";
import { databaseFailure } from "@composable-os/db/errors";
import { type Compilable, type CompiledQuery, sql } from "kysely";
import { sha256Hex } from "../digest.ts";
import type {
  ExtensionVersion,
  WorkingCopy,
  WorkingCopyOptions,
  WorkspaceEntry,
  WorkspaceWrite,
} from "./host.ts";

/** Builds kept in the cache; the oldest are dropped beyond this (as the workspace kept them). */
export const EXTENSION_BUILDS_KEPT = 200;
/** Builds above this size (JSON) are not cached, as the workspace's 2 MB value limit had it. */
export const MAX_CACHED_BUILD = 1_800_000;
/** Times a write reads and plans again after another write to the extension moved it first. */
const ATTEMPTS = 20;

const EXTENSION_ID = /^[a-z][a-z0-9]{1,29}$/;

/** Who the workspace commits shipped source as. */
export const WORKSPACE_IDENTITY = {
  name: "CRM extension workspace",
  email: "workspace@crm.invalid",
};

export interface Author {
  name: string;
  email: string;
}

/** A content hash of source files (path order independent): what builds are cached by. */
export function contentHash(files: Record<string, string>): Promise<string> {
  return sha256Hex(JSON.stringify(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))));
}

function assertExtensionId(id: string): void {
  if (!EXTENSION_ID.test(id)) throw new Error(`Invalid extension id ${id}`);
}

function assertPath(path: string): void {
  if (
    !path ||
    path.startsWith("/") ||
    path.split("/").some((part) => part === ".." || part === "." || part === "" || part === ".git")
  ) {
    throw new Error(`Invalid file path ${path}`);
  }
}

interface SourceRow {
  head: string | null;
  changed: boolean;
  ejected: boolean;
  shippedHash: string | null;
  shippedCommit: string | null;
  revision: number;
}

/** Whether `error` is the guard's: another write to the extension moved it first. */
function moved(error: unknown): boolean {
  const failure = databaseFailure(error);
  return failure.kind === "check" && failure.constraint === "core_extension_source_moved";
}

export interface ExtensionSource {
  commit(input: {
    id: string;
    files: Record<string, string>;
    message: string;
    author: Author;
  }): Promise<{ commit: string; changed: boolean }>;
  commitWorkingCopy(input: {
    id: string;
    message: string;
    author: Author;
  }): Promise<{ commit: string; changed: boolean }>;
  /**
   * Commits shipped source unless it is the source last committed so and still the head: what
   * installShipped and `extension.install` of a shipped extension call. Refused once ejected.
   */
  commitShipped(input: {
    id: string;
    files: Record<string, string>;
    version: string;
  }): Promise<{ commit: string; changed: boolean }>;
  /** Whether each shipped extension was last committed by `commitShipped` at the commit given. */
  holdsShipped(commits: { id: string; commit: string }[]): Promise<boolean>;
  versions(id: string): Promise<ExtensionVersion[]>;
  files(id: string, commit: string): Promise<Record<string, string>>;
  workingCopy(id: string, options?: WorkingCopyOptions): Promise<WorkingCopy>;
  listWorkspace(): Promise<WorkspaceEntry[]>;
  writeFiles(input: {
    id: string;
    files: Record<string, string | null>;
    replace: boolean;
  }): Promise<WorkspaceWrite>;
  /** Marks a shipped extension ejected and makes `files` its working copy. */
  eject(input: { id: string; files: Record<string, string> }): Promise<WorkspaceWrite>;
  /** The source hash of a version's files. */
  sourceHashOf(id: string, commit: string): Promise<string>;
  cachedBuild(key: string): Promise<unknown | null>;
  storeBuild(key: string, build: unknown): Promise<void>;
  cachedSummary(
    id: string,
    commit: string,
    base: string | null,
  ): Promise<{ text: string; model: string } | undefined>;
  storeSummary(
    id: string,
    commit: string,
    base: string | null,
    summary: { text: string; model: string },
  ): Promise<void>;
}

/** The extension source of the client whose database `db` is. */
export function extensionSource(db: CrmDb, options: { now?: () => Date } = {}): ExtensionSource {
  const q = db.query;
  const now = options.now ?? (() => new Date());

  async function row(id: string): Promise<SourceRow | null> {
    const found = await q
      .selectFrom("core_extension_source")
      .select(["head", "changed", "ejected_at", "shipped_hash", "shipped_commit", "revision"])
      .where("extension_id", "=", id)
      .executeTakeFirst();
    if (!found) return null;
    return {
      head: found.head,
      changed: found.changed === true,
      ejected: found.ejected_at !== null,
      shippedHash: found.shipped_hash,
      shippedCommit: found.shipped_commit,
      revision: Number(found.revision),
    };
  }

  /** The statement that claims the extension for a write planned on `read` (see the header). */
  function claim(id: string, read: SourceRow | null): CompiledQuery {
    const expected = read?.revision ?? 0;
    return sql`INSERT INTO core_extension_source (extension_id) VALUES (${id})
      ON CONFLICT (extension_id) DO UPDATE SET revision = CASE
        WHEN core_extension_source.revision = ${expected} THEN core_extension_source.revision + 1
        ELSE -1 END`.compile(q);
  }

  /**
   * Plans a write on what is there now and runs it after the claim, again from the start when
   * another write to the extension moved it first.
   */
  async function write<T>(
    id: string,
    plan: (read: SourceRow | null) => Promise<{ statements: Compilable[]; result: T }>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      const read = await row(id);
      const { statements, result } = await plan(read);
      try {
        await db.batch([claim(id, read), ...statements]);
        return result;
      } catch (error) {
        if (!moved(error) || attempt >= ATTEMPTS) throw error;
      }
    }
  }

  async function working(id: string, paths?: readonly string[]): Promise<Record<string, string>> {
    if (paths && paths.length === 0) return {};
    let query = q
      .selectFrom("core_extension_working")
      .select(["path", "text"])
      .where("extension_id", "=", id);
    if (paths) query = query.where("path", "in", [...paths]);
    const rows = await query.orderBy("path").execute();
    return Object.fromEntries(rows.map((r) => [r.path, r.text]));
  }

  async function workingPaths(id: string): Promise<string[]> {
    const rows = await q
      .selectFrom("core_extension_working")
      .select("path")
      .where("extension_id", "=", id)
      .orderBy("path")
      .execute();
    return rows.map((r) => r.path);
  }

  /** A version's files as path to content hash, or null when there is no such version. */
  async function versionHashes(id: string, commit: string): Promise<Record<string, string> | null> {
    const found = await q
      .selectFrom("core_extension_version")
      .select("files")
      .where("extension_id", "=", id)
      .where("version_id", "=", commit)
      .executeTakeFirst();
    if (!found) return null;
    const files = found.files as unknown;
    return (typeof files === "string" ? JSON.parse(files) : files) as Record<string, string>;
  }

  async function hashes(files: Record<string, string>): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const [path, text] of Object.entries(files)) out[path] = await sha256Hex(text);
    return out;
  }

  const sameFiles = (a: Record<string, string>, b: Record<string, string>) => {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => b[k] === a[k]);
  };

  /** The working copy's statements: every file of `files`, and nothing else. */
  function replaceWorking(id: string, files: Record<string, string>): Compilable[] {
    const statements: Compilable[] = [
      q.deleteFrom("core_extension_working").where("extension_id", "=", id),
    ];
    const entries = Object.entries(files);
    if (entries.length) {
      statements.push(
        q
          .insertInto("core_extension_working")
          .values(entries.map(([path, text]) => ({ extension_id: id, path, text }))),
      );
    }
    return statements;
  }

  /** Plans a commit of `files` on `read`: a new version, unless they are the head's. */
  async function planCommit(
    id: string,
    read: SourceRow | null,
    files: Record<string, string>,
    message: string,
    author: Author,
  ): Promise<{ statements: Compilable[]; result: { commit: string; changed: boolean } }> {
    for (const path of Object.keys(files)) assertPath(path);
    const fileHashes = await hashes(files);
    const head = read?.head ?? null;
    const headHashes = head ? await versionHashes(id, head) : null;
    const statements: Compilable[] = [...replaceWorking(id, files)];
    let result: { commit: string; changed: boolean };
    if (head && headHashes && sameFiles(fileHashes, headHashes)) {
      result = { commit: head, changed: false };
    } else {
      const at = now().toISOString();
      const sorted = Object.fromEntries(
        Object.entries(fileHashes).sort(([a], [b]) => (a < b ? -1 : 1)),
      );
      const version = (
        await sha256Hex(JSON.stringify({ parent: head, files: sorted, message, author, at }))
      ).slice(0, 40);
      const seq = head
        ? Number(
            (
              await q
                .selectFrom("core_extension_version")
                .select("seq")
                .where("extension_id", "=", id)
                .where("version_id", "=", head)
                .executeTakeFirst()
            )?.seq ?? -1,
          ) + 1
        : 0;
      const blobs = Object.entries(files).map(([path, text]) => ({
        hash: fileHashes[path] as string,
        text,
      }));
      if (blobs.length) {
        statements.push(
          q
            .insertInto("core_extension_blob")
            .values(blobs)
            .onConflict((oc) => oc.column("hash").doNothing()),
        );
      }
      statements.push(
        q.insertInto("core_extension_version").values({
          extension_id: id,
          version_id: version,
          parent: head,
          seq,
          message,
          author_name: author.name,
          author_email: author.email,
          at,
          files: JSON.stringify(sorted),
          source_hash: await contentHash(files),
        }),
      );
      result = { commit: version, changed: true };
    }
    statements.push(
      q
        .updateTable("core_extension_source")
        .set({ head: result.commit, changed: false })
        .where("extension_id", "=", id),
    );
    return { statements, result };
  }

  async function planWrite(
    id: string,
    read: SourceRow | null,
    files: Record<string, string | null>,
    replace: boolean,
    extra: { ejectedAt?: string } = {},
  ): Promise<{ statements: Compilable[]; result: WorkspaceWrite }> {
    for (const path of Object.keys(files)) assertPath(path);
    const current = await workingPaths(id);
    const kept = new Set(replace ? [] : current);
    const statements: Compilable[] = [];
    if (replace) {
      statements.push(q.deleteFrom("core_extension_working").where("extension_id", "=", id));
    }
    const removed = Object.entries(files)
      .filter(([, text]) => text === null)
      .map(([path]) => path);
    if (removed.length) {
      statements.push(
        q
          .deleteFrom("core_extension_working")
          .where("extension_id", "=", id)
          .where("path", "in", removed),
      );
    }
    const written = Object.entries(files).filter(
      (entry): entry is [string, string] => entry[1] !== null,
    );
    if (written.length) {
      statements.push(
        q
          .insertInto("core_extension_working")
          .values(written.map(([path, text]) => ({ extension_id: id, path, text })))
          .onConflict((oc) =>
            oc.columns(["extension_id", "path"]).doUpdateSet({ text: sql`excluded.text` }),
          ),
      );
    }
    for (const path of removed) kept.delete(path);
    for (const [path] of written) kept.add(path);
    statements.push(
      q
        .updateTable("core_extension_source")
        .set({
          changed: true,
          ...(extra.ejectedAt ? { ejected_at: extra.ejectedAt } : {}),
        })
        .where("extension_id", "=", id),
    );
    return {
      statements,
      result: {
        id,
        head: read?.head ?? null,
        paths: [...kept].sort(),
        changed: true,
        ejected: Boolean(extra.ejectedAt) || (read?.ejected ?? false),
      },
    };
  }

  return {
    async commit({ id, files, message, author }) {
      assertExtensionId(id);
      return write(id, (read) => planCommit(id, read, files, message, author));
    },

    async commitWorkingCopy({ id, message, author }) {
      assertExtensionId(id);
      return write(id, async (read) => {
        const files = await working(id);
        if (!Object.keys(files).length) throw new Error(`${id} has no files to commit`);
        return planCommit(id, read, files, message, author);
      });
    },

    async commitShipped({ id, files, version }) {
      assertExtensionId(id);
      const hash = await contentHash(files);
      return write(id, async (read) => {
        if (read?.ejected) throw new Error(`${id} was ejected; releases no longer update it`);
        if (read && read.shippedHash === hash && read.head && read.head === read.shippedCommit) {
          // Nothing to write: the claim alone moves the revision.
          return { statements: [], result: { commit: read.head, changed: false } };
        }
        const planned = await planCommit(
          id,
          read,
          files,
          `Shipped ${id} ${version}`,
          WORKSPACE_IDENTITY,
        );
        planned.statements.push(
          q
            .updateTable("core_extension_source")
            .set({ shipped_hash: hash, shipped_commit: planned.result.commit })
            .where("extension_id", "=", id),
        );
        return planned;
      });
    },

    // One read for the whole list: it answers every request whose install is stamped (#558).
    async holdsShipped(commits) {
      if (commits.length === 0) return true;
      for (const { id } of commits) assertExtensionId(id);
      const found = await q
        .selectFrom("core_extension_source")
        .select(["extension_id", "shipped_commit"])
        .where(
          "extension_id",
          "in",
          commits.map((c) => c.id),
        )
        .execute();
      const held = new Map(found.map((r) => [r.extension_id, r.shipped_commit]));
      return commits.every(({ id, commit }) => held.get(id) === commit);
    },

    async versions(id) {
      const rows = await q
        .selectFrom("core_extension_version")
        .select(["version_id", "message", "at"])
        .where("extension_id", "=", id)
        .orderBy("seq", "desc")
        .execute();
      return rows.map((r) => ({
        commit: r.version_id,
        message: r.message.trim(),
        at: new Date(r.at).toISOString(),
      }));
    },

    async files(id, commit) {
      const fileHashes = await versionHashes(id, commit);
      if (!fileHashes) throw new Error(`No version ${commit} of ${id}`);
      const wanted = [...new Set(Object.values(fileHashes))];
      if (!wanted.length) return {};
      const blobs = await q
        .selectFrom("core_extension_blob")
        .select(["hash", "text"])
        .where("hash", "in", wanted)
        .execute();
      const byHash = new Map(blobs.map((b) => [b.hash, b.text]));
      const out: Record<string, string> = {};
      for (const path of Object.keys(fileHashes).sort()) {
        const text = byHash.get(fileHashes[path] as string);
        if (text === undefined) throw new Error(`${id} ${commit}: ${path} has no text`);
        out[path] = text;
      }
      return out;
    },

    async workingCopy(id, options = {}) {
      assertExtensionId(id);
      const read = await row(id);
      if (!read) {
        return { id, exists: false, head: null, files: {}, changed: [], ejected: false };
      }
      const files = await working(id, options.paths);
      let changed: string[] = [];
      if (options.status !== false) {
        const all = options.paths ? await working(id) : files;
        const current = await hashes(all);
        const head = (read.head ? await versionHashes(id, read.head) : null) ?? {};
        const paths = new Set([...Object.keys(current), ...Object.keys(head)]);
        changed = [...paths].filter((p) => current[p] !== head[p]).sort();
      }
      return { id, exists: true, head: read.head, files, changed, ejected: read.ejected };
    },

    async listWorkspace() {
      const rows = await q
        .selectFrom("core_extension_source")
        .select(["extension_id", "changed", "ejected_at"])
        .orderBy("extension_id")
        .execute();
      return rows.map((r) => ({
        id: r.extension_id,
        changed: r.changed === true,
        ejected: r.ejected_at !== null,
      }));
    },

    async writeFiles({ id, files, replace }) {
      assertExtensionId(id);
      return write(id, (read) => planWrite(id, read, files, replace));
    },

    async eject({ id, files }) {
      assertExtensionId(id);
      return write(id, (read) =>
        planWrite(id, read, files, true, { ejectedAt: now().toISOString() }),
      );
    },

    async sourceHashOf(id, commit) {
      const found = await q
        .selectFrom("core_extension_version")
        .select("source_hash")
        .where("extension_id", "=", id)
        .where("version_id", "=", commit)
        .executeTakeFirst();
      if (!found) throw new Error(`No version ${commit} of ${id}`);
      return found.source_hash;
    },

    async cachedBuild(key) {
      const found = await q
        .selectFrom("core_extension_build")
        .select("build")
        .where("key", "=", key)
        .executeTakeFirst();
      if (!found) return null;
      const build = found.build;
      return typeof build === "string" ? JSON.parse(build) : build;
    },

    async storeBuild(key, build) {
      const json = JSON.stringify(build);
      if (json.length > MAX_CACHED_BUILD) return;
      await db.batch([
        q
          .insertInto("core_extension_build")
          .values({ key, build: json })
          .onConflict((oc) =>
            oc.column("key").doUpdateSet({
              build: sql`excluded.build`,
              stored_at: sql`clock_timestamp()`,
            }),
          ),
        sql`DELETE FROM core_extension_build WHERE key IN (
          SELECT key FROM core_extension_build ORDER BY stored_at DESC, key OFFSET ${EXTENSION_BUILDS_KEPT})`.compile(
          q,
        ),
      ]);
    },

    async cachedSummary(id, commit, base) {
      const found = await q
        .selectFrom("core_extension_summary")
        .select(["text", "model"])
        .where("extension_id", "=", id)
        .where("version_id", "=", commit)
        .where("base", "=", base ?? "-")
        .executeTakeFirst();
      return found ? { text: found.text, model: found.model } : undefined;
    },

    async storeSummary(id, commit, base, summary) {
      await db.batch([
        q
          .insertInto("core_extension_summary")
          .values({
            extension_id: id,
            version_id: commit,
            base: base ?? "-",
            text: summary.text,
            model: summary.model,
          })
          .onConflict((oc) =>
            oc.columns(["extension_id", "version_id", "base"]).doUpdateSet({
              text: summary.text,
              model: summary.model,
            }),
          ),
      ]);
    },
  };
}
