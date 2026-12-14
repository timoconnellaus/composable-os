// The local sandbox (stage 68 step 10, ADR 1310 decision 25; in packages/db beside its port since
// step 11, so the app's and the runner's tests both run code in it): the Sandbox port on the developer's
// machine, a child process per key (local-sandbox-child.mjs). `get(key)` keeps the key's process
// while it is used and for a while after, as a warm isolate was kept; `load(code)` starts one for a
// single call. A call's limit (`cpuMs`, which the executor gives as the run's timeout) ends the
// process if the call outlives it, so a runaway script stops. It is not a security boundary: the
// Node host refuses COS_SANDBOX=local outside development and tests (apps/app/src/node/settings.ts). The deployment's
// implementation is stage 69's Lambda function.
import { type ChildProcess, fork } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Sandbox, SandboxCode, SandboxWorker } from "./sandbox.ts";

/** How long a key's process is kept after its last call. */
export const LOCAL_SANDBOX_IDLE_MS = 5 * 60_000;
/** Past a call's own limit, how long before its process is ended. */
const KILL_MARGIN_MS = 1_000;

/** The child's entry, beside this module. */
function childEntry(): string {
  const path = fileURLToPath(new URL("./local-sandbox-child.mjs", import.meta.url).href);
  if (!existsSync(path)) {
    throw new Error(`The local sandbox's child entry is not at ${path}: run the host from source`);
  }
  return path;
}

interface Pending {
  resolve(value: unknown): void;
  reject(error: Error): void;
  /** The objects passed as arguments that the code calls back (the run's host), by index. */
  targets: object[];
  timer?: ReturnType<typeof setTimeout>;
}

type ChildMessage =
  | { t: "loaded" }
  | { t: "load-failed"; error: SerializedError }
  | { t: "result"; id: number; ok: true; value: unknown }
  | { t: "result"; id: number; ok: false; error: SerializedError }
  | { t: "host"; id: number; call: number; target: number; method: string; args: unknown[] };

interface SerializedError {
  name?: string;
  message: string;
  stack?: string;
  code?: unknown;
}

function rebuilt(error: SerializedError): Error {
  const out = new Error(error.message);
  if (error.name) out.name = error.name;
  if (error.stack) out.stack = error.stack;
  return out;
}

/** Whether `value` is an object the code calls back, not data: an instance of a class. */
function isTarget(value: unknown): value is object {
  if (!value || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  if (proto === Object.prototype || proto === null || Array.isArray(value)) return false;
  return !(
    value instanceof Date ||
    value instanceof Map ||
    value instanceof Set ||
    value instanceof RegExp ||
    value instanceof Error ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value)
  );
}

/** One child process holding one piece of code. */
class Child {
  readonly #process: ChildProcess;
  readonly #pending = new Map<number, Pending>();
  readonly #ready: Promise<void>;
  #next = 0;
  #dead: Error | null = null;
  #idle: ReturnType<typeof setTimeout> | undefined;
  readonly #onGone: () => void;

  constructor(code: Promise<SandboxCode>, onGone: () => void) {
    this.#onGone = onGone;
    this.#process = fork(childEntry(), [], {
      serialization: "advanced",
      stdio: ["ignore", "inherit", "inherit", "ipc"],
    });
    let loaded: () => void = () => {};
    let failed: (error: Error) => void = () => {};
    this.#ready = new Promise<void>((resolve, reject) => {
      loaded = resolve;
      failed = reject;
    });
    this.#ready.catch(() => undefined);
    this.#process.on("message", (message: ChildMessage) => {
      if (message.t === "loaded") loaded();
      else if (message.t === "load-failed") failed(rebuilt(message.error));
      else if (message.t === "result") this.#settle(message);
      else if (message.t === "host") void this.#answer(message);
    });
    this.#process.on("exit", (code, signal) => {
      const why = new Error(
        this.#dead?.message ?? `The sandbox process ended (${signal ?? `code ${code}`})`,
      );
      failed(why);
      this.#fail(why);
    });
    code.then(
      (resolved) =>
        this.#process.send({
          t: "load",
          code: { mainModule: resolved.mainModule, modules: resolved.modules },
        }),
      (error: unknown) => {
        failed(error instanceof Error ? error : new Error(String(error)));
        this.end();
      },
    );
  }

  /** Calls `method` of the entrypoint with `args`, ending the process past `limitMs`. */
  async call(
    entrypoint: string | null,
    method: string,
    args: unknown[],
    limitMs: number | undefined,
  ): Promise<unknown> {
    if (this.#idle) clearTimeout(this.#idle);
    await this.#ready;
    if (this.#dead) throw this.#dead;
    const id = ++this.#next;
    const targets: object[] = [];
    const sent = args.map((arg) => {
      if (!isTarget(arg)) return arg;
      targets.push(arg);
      return { __cosTarget: targets.length - 1 };
    });
    return new Promise((resolve, reject) => {
      const pending: Pending = { resolve, reject, targets };
      if (limitMs !== undefined) {
        pending.timer = setTimeout(() => {
          this.#dead = new Error(`The sandbox ended a call that ran past ${limitMs} ms`);
          this.end();
        }, limitMs + KILL_MARGIN_MS);
      }
      this.#pending.set(id, pending);
      this.#process.send({ t: "call", id, entrypoint, method, args: sent });
    });
  }

  /** Ends the process after `ms` with no call in flight. */
  idleAfter(ms: number): void {
    if (this.#pending.size > 0) return;
    if (this.#idle) clearTimeout(this.#idle);
    this.#idle = setTimeout(() => this.end(), ms);
    this.#idle.unref();
  }

  get busy(): boolean {
    return this.#pending.size > 0;
  }

  end(): void {
    if (this.#process.exitCode === null && this.#process.signalCode === null) {
      this.#process.kill("SIGKILL");
    }
  }

  #settle(message: Extract<ChildMessage, { t: "result" }>): void {
    const pending = this.#pending.get(message.id);
    if (!pending) return;
    this.#pending.delete(message.id);
    if (pending.timer) clearTimeout(pending.timer);
    if (message.ok) pending.resolve(message.value);
    else pending.reject(rebuilt(message.error));
  }

  async #answer(message: Extract<ChildMessage, { t: "host" }>): Promise<void> {
    const target = this.#pending.get(message.call)?.targets[message.target] as
      | Record<string, unknown>
      | undefined;
    const reply = (body: { ok: true; value: unknown } | { ok: false; error: SerializedError }) => {
      if (this.#process.connected) this.#process.send({ t: "reply", id: message.id, ...body });
    };
    try {
      const fn = target?.[message.method];
      if (typeof fn !== "function") throw new Error(`The run's host has no ${message.method}`);
      reply({ ok: true, value: await fn.apply(target, message.args) });
    } catch (error) {
      const e = error instanceof Error ? error : new Error(String(error));
      reply({ ok: false, error: { name: e.name, message: e.message } });
    }
  }

  #fail(error: Error): void {
    for (const pending of this.#pending.values()) {
      if (pending.timer) clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.#pending.clear();
    if (this.#idle) clearTimeout(this.#idle);
    this.#onGone();
  }
}

/** A worker whose entrypoints call `child`'s code. */
function workerOf(child: () => Child, after: (child: Child) => void): SandboxWorker {
  return {
    getEntrypoint(name, options) {
      return new Proxy(
        {},
        {
          get(_object, method) {
            if (typeof method !== "string" || method === "then") return undefined;
            return async (...args: unknown[]) => {
              const held = child();
              try {
                return await held.call(name ?? null, method, args, options?.limits?.cpuMs);
              } finally {
                after(held);
              }
            };
          },
        },
      );
    },
  };
}

export interface LocalSandbox extends Sandbox {
  /** Ends every process (the host's shutdown). */
  close(): void;
}

/** The local sandbox: a child process per key, and one per throwaway call. */
export function localSandbox(options: { idleMs?: number } = {}): LocalSandbox {
  const idleMs = options.idleMs ?? LOCAL_SANDBOX_IDLE_MS;
  const byKey = new Map<string, Child>();
  const throwaway = new Set<Child>();
  return {
    get(key, code) {
      if (key === null) {
        // As the Worker Loader read a null id: not kept.
        let made: Child | null = null;
        return workerOf(
          () => {
            made ??= new Child(Promise.resolve().then(code), () => throwaway.delete(made as Child));
            throwaway.add(made);
            return made;
          },
          (held) => {
            if (!held.busy) held.end();
          },
        );
      }
      return workerOf(
        () => {
          let held = byKey.get(key);
          if (!held) {
            const child = new Child(Promise.resolve().then(code), () => {
              if (byKey.get(key) === child) byKey.delete(key);
            });
            byKey.set(key, child);
            held = child;
          }
          return held;
        },
        (held) => held.idleAfter(idleMs),
      );
    },
    load(code) {
      let made: Child | null = null;
      return workerOf(
        () => {
          made ??= new Child(Promise.resolve(code), () => throwaway.delete(made as Child));
          throwaway.add(made);
          return made;
        },
        (held) => {
          if (!held.busy) held.end();
        },
      );
    },
    close() {
      for (const child of [...byKey.values(), ...throwaway]) child.end();
      byKey.clear();
      throwaway.clear();
    },
  };
}
