// The Sandbox port (stage 68 step 10, ADR 1310 decision 25): where pack, extension and Code Mode
// code runs. It is the Worker Loader's three uses, in its shape, so the code above it (the
// executor, the checker, Code Mode, producers) is unchanged:
//
// - `get(key, code)`: code that runs more than once, by a stable key (ADR 0043). The same key is
//   the same code, maybe still warm; `code` is asked for only when nothing with that key is.
// - `load(code)`: throwaway code (a Code Mode script), new every time.
// - the type checker is code like any other, by its own key.
//
// A worker's entrypoint is called with RPC arguments: the request, and a per-run host object whose
// `call(module, method, args)` is the code's only way out. The code has no network and no bindings.
//
// Its implementations: the local sandbox, a child process per key on the developer's machine
// (apps/app/src/node/sandbox.ts; not a boundary, refused outside development and tests), and stage
// 69's Lambda function. Until stage 68 step 11 the Workers test pool's LOADER is one too.

/** The code a sandbox runs: ES modules by path, and which of them is the entry. */
export interface SandboxCode {
  mainModule: string;
  modules: Record<string, string>;
  /** The Workers runtime's own settings, which the other sandboxes ignore. */
  compatibilityDate: string;
  compatibilityFlags?: string[];
  /** Always null: no network. */
  globalOutbound?: null;
  /** Always empty: no bindings. */
  env?: Record<string, never>;
}

/** Limits on one call, as the Worker Loader took them. */
export interface SandboxCallOptions {
  limits?: { cpuMs?: number };
}

/** Code loaded in a sandbox: its entrypoint, whose methods are called with RPC arguments. */
export interface SandboxWorker {
  getEntrypoint(name?: string, options?: SandboxCallOptions): unknown;
}

export interface Sandbox {
  get(key: string | null, code: () => SandboxCode | Promise<SandboxCode>): SandboxWorker;
  load(code: SandboxCode): SandboxWorker;
}
