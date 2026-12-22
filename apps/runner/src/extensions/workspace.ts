// The extension workspace (ADR 0006, ADR 0025, ADR 0043; stage 68 step 3): each extension's source
// as rows in the client's schema (`extensionSource`, packages/core/src/extensions/source.ts), in
// place of the ExtensionWorkspace Durable Object and its git repositories (ADR 1310 decision 15).
// A version is a commit; rollback reinstalls an earlier one.
//
// The workspace runs no code (ADR 0043). It keeps the versions, the working copies, and two caches
// the stateless executor (src/executor/) reads and fills: builds by content hash, and AI summaries
// of proposals by (commit, base). What this module adds to the rows is the release's side: the
// shipped packs' source (`shippedExtensions`) and the build key of this runtime and checker.
//
// **One workspace for live and the draft.** A builder's draft runs on a copy of the client's schema
// (ADR 1091), and its `extension` change installs a commit on the copy and, at Publish, the same
// commit on live (packages/core/src/build/extension.ts). Working copies and versions are the
// business's code, not its data, so in a draft scope the workspace is live's rows, as the one
// Durable Object was for both.
import type { ShippedExtension, WorkspaceWrite } from "@composable-os/core";
import { type ExtensionSource, extensionSource } from "@composable-os/core/extension-source";
import type { CrmDb } from "@composable-os/db";
import { liveEnvironmentOf } from "@composable-os/db/client-draft";
import type { BuildRecord } from "../executor/build-cache.ts";
import { buildKey } from "../executor/worker-code.ts";
import { type ShippedListEnv, shippedExtensions } from "./shipped-list.ts";

/** What the workspace reads: the client's database and the release's packs. */
export interface WorkspaceEnv extends ShippedListEnv {
  DB: CrmDb;
}

/** What `sourceOf` returns: the source hash of a commit, and its build or its files. */
export type CommitSource =
  | { sourceHash: string; build: BuildRecord; files: null }
  | { sourceHash: string; build: null; files: Record<string, string> };

export interface ExtensionWorkspace
  extends Omit<ExtensionSource, "commitShipped" | "eject" | "cachedBuild" | "storeBuild"> {
  shipped(): Promise<ShippedExtension[]>;
  commitShipped(id: string): Promise<{ commit: string; changed: boolean }>;
  eject(id: string): Promise<WorkspaceWrite>;
  /** The source hash of `commit` and its cached build, or its files when not built yet. */
  sourceOf(id: string, commit: string): Promise<CommitSource>;
  /** The cached build of source `sourceHash` with this runtime and checker, if any. */
  cachedBuild(sourceHash: string): Promise<BuildRecord | null>;
  storeBuild(sourceHash: string, build: BuildRecord): Promise<void>;
}

/** The client's extension workspace, over its live database (in a draft scope too). */
export function extensionWorkspace(env: WorkspaceEnv): ExtensionWorkspace {
  const live = (liveEnvironmentOf(env) as WorkspaceEnv | null) ?? env;
  const source = extensionSource(live.DB);
  const shippedSource = async (id: string) => {
    const shipped = (await shippedExtensions(env)).find((s) => s.id === id);
    if (!shipped) throw new Error(`No shipped extension ${id}`);
    return shipped;
  };
  const cachedBuild = async (sourceHash: string) =>
    (await source.cachedBuild(await buildKey(sourceHash))) as BuildRecord | null;
  return {
    ...source,
    async shipped() {
      // The packs the deployment's product lists and the org's own extensions (ADR 0422).
      return (await shippedExtensions(env)).map(({ files: _files, ...meta }) => meta);
    },
    async commitShipped(id) {
      const shipped = await shippedSource(id);
      return source.commitShipped({ id, files: shipped.files, version: shipped.version });
    },
    async eject(id) {
      const shipped = await shippedSource(id);
      return source.eject({ id, files: shipped.files });
    },
    async sourceOf(id, commit) {
      const sourceHash = await source.sourceHashOf(id, commit);
      const build = await cachedBuild(sourceHash);
      return build
        ? { sourceHash, build, files: null }
        : { sourceHash, build: null, files: await source.files(id, commit) };
    },
    cachedBuild,
    async storeBuild(sourceHash, build) {
      await source.storeBuild(await buildKey(sourceHash), build);
    },
  };
}
