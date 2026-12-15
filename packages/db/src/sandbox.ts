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
// Its implementation is stage 69's (`@composable-os/sandbox`): a call is one invocation of the
// client's own sandbox function (one per client, stage 69 decision 13), whose runs reach the run's
// host through a door in the invoking process. In the deployment the function is a Lambda
// function; in development and tests it is the local sandbox, the same entry in child processes
// (not a boundary, refused outside development and tests). Each run of a client's code starts in a
// new process, so nothing one run leaves behind is there for the next (amendment of 2026-12-15).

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

/** What the sandbox reports of one call (stage 69, "the tail"): numbers only, never text. */
export interface SandboxReport {
  /** Whether the call waited for a new environment or for its code to be fetched. */
  cold: boolean;
  /** A new environment's start, in ms; null when warm. */
  initMs: number | null;
  /** The function's own time for the call, in ms, when it says. */
  durationMs: number | null;
  /** The environment's peak memory, in MB, when it says. */
  memoryMb: number | null;
}

/** Options of one call. */
export interface SandboxCallOptions {
  /** The call's limit (the run's timeout); past it the sandbox ends the run. */
  limits?: { cpuMs?: number };
  /** Told what the sandbox reports of the call, when it has a report. */
  report?: (report: SandboxReport) => void;
  /**
   * The code is the platform's own and runs none of a client's (the type checker): it may stay
   * loaded between calls. Any other code starts afresh for every call.
   */
  ours?: boolean;
}

/** Code loaded in a sandbox: its entrypoint, whose methods are called with RPC arguments. */
export interface SandboxWorker {
  getEntrypoint(name?: string, options?: SandboxCallOptions): unknown;
}

export interface Sandbox {
  get(key: string | null, code: () => SandboxCode | Promise<SandboxCode>): SandboxWorker;
  load(code: SandboxCode): SandboxWorker;
  /**
   * The sandbox of one client of a host of many: its calls go to that client's own function, so
   * no environment ever runs two clients' code (stage 69 decision 13). Absent where there is one.
   */
  forClient?(client: string): Sandbox;
}

/** A call refused because the sandbox is at its limit of calls at once: the caller's to retry. */
export const SANDBOX_THROTTLED = "rate_limited";
