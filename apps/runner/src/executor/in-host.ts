// Running a pack in the host process (ADR 2600), in place of the sandbox: the code is the release's
// own, built into the runner (scripts/bundle.mjs), and it is called as the sandbox's entry module
// calls it. What decides what a run may do is unchanged and is not here: the executor makes the
// same RunHost, with the same principal, modules, permissions and deadline.
//
// A pack runs here only when all of these hold; otherwise it runs in the sandbox as before:
// - the deployment names it (COS_IN_HOST_PACKS), and the release lists it as proved
//   (scripts/in-host-packs.mjs);
// - it is installed as shipped, and the installed version's source is this release's, by content
//   hash. An extension written in the app, an organisation's own, a pack ejected or edited, and a
//   pack still on an earlier release's version are not.
//
// The code run is always the release's module, never source read from a client's database: the
// hash only says that the two are the same.
import { AsyncLocalStorage } from "node:async_hooks";
import { errorForLog } from "@composable-os/core";
import { databaseOf } from "@composable-os/db";
import type { SandboxWorker } from "@composable-os/db/sandbox";
import { rebuiltError, wireError } from "@composable-os/sandbox/protocol";
import {
  type AutomationRunRequest,
  type Extension,
  isExtension,
  type RawHostModules,
  type RunResponse,
  runAutomation,
  runExtension,
  type StartedBy,
  type Together,
} from "@composable-os/sdk";
import { IN_HOST_MODULES } from "../generated/in-host.ts";
import { SHIPPED_EXTENSIONS } from "../generated/shipped.ts";
import { type BuildEnv, workspaceStub } from "./build-cache.ts";
import type { RunHost } from "./host.ts";
import { contentHash, HOST_METHODS, type HostModule } from "./worker-code.ts";

/** The largest value a host call carries either way, as the sandbox's door holds it. */
const MAX_CALL_BYTES = 8 * 1024 * 1024;

export interface InHostEnv extends BuildEnv {
  /** The packs this deployment runs in the host process: ids, comma-separated. Empty: none. */
  COS_IN_HOST_PACKS?: string;
}

/** The pack ids COS_IN_HOST_PACKS names. */
function named(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

/** Whether this deployment runs the pack `id` in the host, when its version is the release's. */
export function namedInHost(env: Pick<InHostEnv, "COS_IN_HOST_PACKS">, id: string): boolean {
  return Object.hasOwn(IN_HOST_MODULES, id) && named(env.COS_IN_HOST_PACKS).includes(id);
}

/** The packs COS_IN_HOST_PACKS names that this release runs in the sandbox all the same, or null. */
export function inHostProblem(value: string | undefined): string | null {
  const not = named(value).filter((id) => !Object.hasOwn(IN_HOST_MODULES, id));
  return not.length
    ? `COS_IN_HOST_PACKS names ${not.join(", ")}, which this release runs in the sandbox only`
    : null;
}

/** The release's source hash of each pack that may run here, worked out once. */
const releaseHashes = new Map<string, Promise<string>>();
function releaseHash(id: string): Promise<string> {
  let hash = releaseHashes.get(id);
  if (!hash) {
    const files = SHIPPED_EXTENSIONS.find((pack) => pack.id === id)?.files ?? {};
    hash = contentHash(files);
    releaseHashes.set(id, hash);
  }
  return hash;
}

/** Each installed version's source hash, per client's database. A version's source never changes. */
const versionHashes = new WeakMap<object, Map<string, string>>();
async function versionHash(
  env: InHostEnv,
  id: string,
  commit: string,
  release: string,
): Promise<string> {
  const database = databaseOf(env.DB);
  let hashes = versionHashes.get(database);
  if (!hashes) {
    hashes = new Map();
    versionHashes.set(database, hashes);
  }
  const key = `${id}@${commit}`;
  let hash = hashes.get(key);
  if (hash === undefined) {
    hash = await workspaceStub(env).sourceHashOf(id, commit);
    hashes.set(key, hash);
    // Once per version: the hash is kept.
    if (hash !== release) {
      console.warn(
        `cos-runner: ${id} is named in COS_IN_HOST_PACKS but runs in the sandbox: its installed version ${commit} is not this release's`,
      );
    }
  }
  return hash;
}

/** The run whose pack code this is, for a rejection nothing waited for; null in the host's own. */
const packRun = new AsyncLocalStorage<{ pack: string } | null>();
let listening = false;

/**
 * A promise a pack left unhandled ends its run's process in the sandbox. Here it would end the
 * host's, with every client's requests in it, so it is logged instead. One from anything else
 * stays what it was: with nobody else listening, it ends the process.
 */
function hearRejections(): void {
  if (listening) return;
  listening = true;
  process.on("unhandledRejection", (reason) => {
    const run = packRun.getStore();
    if (run) {
      console.error(
        `cos-runner: the pack ${run.pack} left a failure unhandled`,
        errorForLog(reason),
      );
      return;
    }
    if (process.listenerCount("unhandledRejection") === 1) throw reason;
  });
}

/** A value as it crosses the sandbox's door: JSON, a copy of its own, within the door's limit. */
function crossed(value: unknown, what: string): unknown {
  const text = JSON.stringify(value);
  if (text === undefined) return undefined;
  if (text.length > MAX_CALL_BYTES) throw new Error(`${what} is too large`);
  return JSON.parse(text);
}

/** A host call as the door makes it: copies both ways, and outside the pack's own run. */
function doorCall(call: (args: unknown[]) => Promise<unknown>) {
  return async (...args: unknown[]): Promise<unknown> => {
    const sent = crossed(args, "The call") as unknown[];
    try {
      // Outside the pack's run: the host's own work is not the pack's to answer for.
      const value = await packRun.run(null, () => call(sent));
      return crossed(value, "The host's answer");
    } catch (error) {
      const { name: kind, message } = wireError(error);
      throw rebuiltError({ name: kind, message });
    }
  };
}

/** The run's declared host modules. */
function hostModules(pack: string, host: RunHost, modules: readonly HostModule[]): RawHostModules {
  const raw: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {};
  for (const name of modules) {
    raw[name] = Object.fromEntries(
      HOST_METHODS[name].map((method) => [
        method,
        doorCall((args) => host.call(name, method, args)),
      ]),
    );
  }
  if (raw.ops) {
    // Several saves as one unit (ADR 2601): the pack's own function runs inside the host's.
    const together: Together = (work) =>
      packRun.run(null, () =>
        host.together((call) =>
          packRun.run({ pack }, () => work(doorCall((args) => call(...args)))),
        ),
      );
    raw.ops.together = together as (...args: unknown[]) => Promise<unknown>;
  }
  return raw;
}

interface ToolRequest {
  tool: string;
  input: unknown;
  version: string;
  caller?: StartedBy;
}

const NOT_AN_EXTENSION: RunResponse = {
  ok: false,
  error: { code: "entry", message: "index.ts must export default defineExtension({...})" },
};

/**
 * The pack as the executor calls it (the shape the Sandbox port gives), or null when it runs in
 * the sandbox. `source` and `commit` are the installed extension's own.
 */
export async function inHostWorker(
  env: InHostEnv,
  installed: { id: string; source: string; commit: string },
  modules: readonly HostModule[],
): Promise<SandboxWorker | null> {
  const { id, source, commit } = installed;
  if (source !== "shipped" || !namedInHost(env, id)) return null;
  // A version whose source cannot be told is not known to be the release's: the sandbox's.
  const release = await releaseHash(id);
  const version = await versionHash(env, id, commit, release).catch(() => null);
  if (release !== version) return null;
  const load = IN_HOST_MODULES[id];
  if (!load) return null;
  hearRejections();
  const run = async (
    fn: (extension: Extension, raw: RawHostModules) => Promise<RunResponse>,
    host: RunHost,
  ): Promise<RunResponse> => {
    const { default: extension } = await load();
    if (!isExtension(extension)) return NOT_AN_EXTENSION;
    const answer = await packRun.run({ pack: id }, () =>
      fn(extension, hostModules(id, host, modules)),
    );
    // Copied outside the pack's code: what it kept hold of is not what the host reads.
    return crossed(answer, "The answer") as RunResponse;
  };
  const entrypoint = {
    runTool: (request: ToolRequest, host: RunHost) => {
      const { tool, input, version: v, caller } = crossed(request, "The input") as ToolRequest;
      return run(
        (extension, raw) =>
          runExtension(
            extension,
            { kind: "tool", tool, input, version: v, ...(caller ? { caller } : {}) },
            raw,
          ),
        host,
      );
    },
    runAutomation: (request: AutomationRunRequest, host: RunHost) => {
      const sent = crossed(request, "The input") as AutomationRunRequest;
      return run((extension, raw) => runAutomation(extension, sent, raw), host);
    },
  };
  return { getEntrypoint: () => entrypoint };
}
