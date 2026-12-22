// Building extension source once (ADR 0043): transpile and import-check (build.ts), then the
// TypeScript check in its own Dynamic Worker. The result is cached in the workspace (rows in the
// client's schema, stage 68 step 3) by a content hash of the files (plus the runtime and checker
// hashes), so `extension.check` on a working copy, `extension.propose` of the same files, approval
// and every cold tool worker share one build and one type check. The work happens here, in the
// stateless caller.

import type { SourceIssue } from "@composable-os/core";
import type { Sandbox, SandboxWorker } from "@composable-os/db/sandbox";
import { buildExtension } from "../extensions/build.ts";
import {
  type ExtensionWorkspace,
  extensionWorkspace,
  type WorkspaceEnv,
} from "../extensions/workspace.ts";
import { CHECKER } from "../generated-text.ts";
import { loadSucrase } from "../sucrase.ts";
import { checkerWorkerId, contentHash } from "./worker-code.ts";

export type BuildRecord =
  | { ok: true; modules: Record<string, string> }
  | { ok: false; issues: SourceIssue[] };

export type BuildSource =
  | { id: string; commit: string }
  | { id: string; files: Record<string, string> };

export type BuildEnv = WorkspaceEnv;

export function workspaceStub(env: BuildEnv): ExtensionWorkspace {
  return extensionWorkspace(env);
}

/** The checker's Dynamic Worker: reused across checks, so it has a stable id. */
function checkerWorker(loader: Sandbox): SandboxWorker {
  return loader.get(checkerWorkerId(), () => ({
    compatibilityDate: "2026-10-01",
    // The compiler bundle was built for nodejs_compat (scripts/bundle.mjs sets process.browser).
    compatibilityFlags: ["nodejs_compat"],
    mainModule: "checker.js",
    modules: { "checker.js": CHECKER },
    globalOutbound: null,
    env: {},
  }));
}

interface CheckerEntrypoint {
  check(files: Record<string, string>): Promise<SourceIssue[]>;
}

/** Type-checks extension source in the checker worker. */
export async function typecheck(
  loader: Sandbox,
  files: Record<string, string>,
): Promise<SourceIssue[]> {
  // The checker is the platform's own code: it reads the source and runs none of it, so it may
  // stay loaded in the function between checks (stage 69).
  const checker = checkerWorker(loader).getEntrypoint(undefined, {
    ours: true,
  }) as unknown as CheckerEntrypoint;
  return checker.check(files);
}

/** Builds and checks `files` (no cache). */
export async function compile(
  loader: Sandbox,
  files: Record<string, string>,
): Promise<BuildRecord> {
  const built = buildExtension(files, (await loadSucrase()).transform);
  if (!built.ok) return built;
  const issues = await typecheck(loader, files);
  return issues.length ? { ok: false, issues } : { ok: true, modules: built.modules };
}

/** The build of `source`, from the cache or built now (and cached). */
export async function prepare(
  env: BuildEnv,
  loader: Sandbox,
  source: BuildSource,
): Promise<{ sourceHash: string; build: BuildRecord; cached: boolean }> {
  const ws = workspaceStub(env);
  let files: Record<string, string>;
  let sourceHash: string;
  if ("files" in source) {
    files = source.files;
    sourceHash = await contentHash(files);
    const cached = await ws.cachedBuild(sourceHash);
    if (cached) return { sourceHash, build: cached, cached: true };
  } else {
    const known = await ws.sourceOf(source.id, source.commit);
    if (known.build) {
      return { sourceHash: known.sourceHash, build: known.build, cached: true };
    }
    files = known.files;
    sourceHash = known.sourceHash;
  }
  const build = await compile(loader, files);
  await ws.storeBuild(sourceHash, build);
  return { sourceHash, build, cached: false };
}
