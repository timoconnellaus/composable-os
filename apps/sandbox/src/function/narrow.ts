// What a run's code sees (stage 69, "The same contract inside", and the amendment of 2026-12-15).
// Lambda's Node has what Worker Loader's isolate did not: `fetch`, sockets, `process`, a filesystem.
// The deployed function's network rules make the network harmless; this narrows the rest, so a
// pack behaves as it did under Worker Loader, and so a run cannot leave anything behind for the
// next run of the same client (a run's process is new and is ended after it, run-child.ts).
//
// - `fetch`, `WebSocket` and `EventSource` throw at once, as with `globalOutbound: null`, where a
//   call would otherwise hang until the run's timeout.
// - The run's code may not import Node's built-in modules (`node:fs`, `net`, …), and `process` is
//   taken away (with it `process.getBuiltinModule`, `process.binding` and the environment), so the
//   code has no filesystem: it cannot change the function's cached code or leave a file behind.
// - `cloudflare:workers` is the little the entries import from it (WorkerEntrypoint, RpcTarget).
// - `console` writes nothing: the only logs a run has are those it writes through its host's `log`
//   (a Code Mode script captures its own `console`).
//
// The boundary between clients is the function, one per client (decision 13), its microVM and its
// network rules; between two runs of one client, it is the run's process.
import { isBuiltin, registerHooks } from "node:module";

/** The module `cloudflare:workers` resolves to. */
const WORKERS_MODULE = `export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }
export class RpcTarget {}
export class DurableObject extends WorkerEntrypoint {}
export const env = {};`;
const WORKERS_URL = `data:text/javascript,${encodeURIComponent(WORKERS_MODULE)}`;

const NO_NETWORK = "This code has no network access (ADR 0025)";

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug", "trace", "dir", "table"] as const;

/**
 * Resolves `cloudflare:workers`, and, in a run's process (`builtins: false`), refuses every import
 * of Node's built-in modules from then on: the process's own were made before, and all it loads
 * after is the run's code. The function's own process loads only the platform's code.
 */
export function resolveHooks(options: { builtins: boolean }): void {
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "cloudflare:workers") return { url: WORKERS_URL, shortCircuit: true };
      if (!options.builtins && isBuiltin(specifier)) {
        throw new Error(`"${specifier}" is not available to extension code`);
      }
      return next(specifier, context);
    },
  });
}

/** What a run's process keeps for itself before its globals are narrowed. */
export interface Kept {
  fetch: typeof fetch;
  send(message: unknown): void;
  onMessage(listener: (message: unknown) => void): void;
  memoryMb(): number;
  exit(code: number): never;
}

/**
 * Narrows the globals of a run's process, once, before the code is loaded, and returns what the
 * process itself keeps. Nothing kept is reachable from the code.
 */
export function narrowRunGlobals(): Kept {
  const g = globalThis as unknown as Record<string, unknown>;
  const proc = process;
  const kept: Kept = {
    fetch: globalThis.fetch.bind(globalThis),
    send: (message) => {
      proc.send?.(message);
    },
    onMessage: (listener) => {
      proc.on("message", listener);
    },
    memoryMb: () => Math.round(proc.memoryUsage().rss / 2 ** 20),
    exit: (code) => proc.exit(code),
  };
  proc.on("disconnect", () => proc.exit(0));
  resolveHooks({ builtins: false });

  const noFetch = () => Promise.reject(new TypeError(NO_NETWORK));
  class NoSocket {
    constructor() {
      throw new TypeError(NO_NETWORK);
    }
  }
  g.fetch = noFetch;
  g.WebSocket = NoSocket;
  g.EventSource = NoSocket;
  const quiet = () => {};
  const target = console as unknown as Record<string, unknown>;
  for (const name of CONSOLE_METHODS) target[name] = quiet;
  delete g.process;
  return kept;
}
