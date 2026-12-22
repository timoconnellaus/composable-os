// The Sandbox port over a sandbox function (stage 69 step 3, ADR 1310 decision 18): a call of an
// entrypoint's method is one invocation of the client's own function (decision 13), whose run
// reaches its host objects through this process's door with a token made for the run alone.
//
// - `get(key, code)`: the invocation names the key; the function asks the door for the code only
//   when it does not have it, and `code` is called then and only then, as Worker Loader's callback
//   was.
// - `load(code)`: throwaway code, carried in the invocation.
// - The run's limit (`limits.cpuMs`, the executor's timeout) goes with the invocation; the door's
//   token dies at the limit and a margin, or when the call returns, whichever is first.
// - A throttled invocation is tried again briefly, then fails with the code `rate_limited`, which
//   is the caller's and not the code's (it does not count towards quarantine).
// - The tail's numbers (cold or warm, a new environment's start, the time, peak memory) go to the
//   caller's `report`.
import {
  SANDBOX_THROTTLED,
  type Sandbox,
  type SandboxCallOptions,
  type SandboxCode,
  type SandboxWorker,
} from "@composable-os/db/sandbox";
import { type FunctionCode, type Invocation, PROTOCOL_VERSION, rebuiltError } from "../protocol.ts";
import type { Door } from "./door.ts";
import type { InvokeResult, Invoker } from "./invoker.ts";

/** How long a token outlives the run's limit, for a call with none: the longest limit. */
const DEFAULT_LIMIT_MS = 30_000;
const TOKEN_MARGIN_MS = 5_000;
/** Waits before each retry of a throttled invocation. */
export const THROTTLE_RETRIES_MS = [100, 300, 900];

/** Whether `value` is an object the code calls back (the run's host), not data. */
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

/** What a function needs of code: its modules and entry, not the Workers runtime's settings. */
function functionCode(code: SandboxCode): FunctionCode {
  return { mainModule: code.mainModule, modules: code.modules };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface FunctionSandboxOptions {
  door: Door;
  /** The function of the host's own code; null on a host of many clients, which runs none. */
  invoker: Invoker | null;
  /** A client's own function. */
  invokerFor: (client: string) => Invoker;
  /** The waits before retrying a throttled invocation (tests). */
  throttleRetriesMs?: readonly number[];
}

export function functionSandbox(options: FunctionSandboxOptions): Sandbox {
  const retries = options.throttleRetriesMs ?? THROTTLE_RETRIES_MS;

  async function invokeWithRetry(invoker: Invoker, invocation: Invocation): Promise<InvokeResult> {
    let result = await invoker.invoke(invocation);
    for (const wait of retries) {
      if (result.ok || result.failure !== "throttled") break;
      await pause(wait);
      result = await invoker.invoke(invocation);
    }
    return result;
  }

  function worker(
    invoker: Invoker | null,
    key: string | null,
    code: { lazy: () => SandboxCode | Promise<SandboxCode> } | { inline: SandboxCode },
  ): SandboxWorker {
    return {
      getEntrypoint(name?: string, callOptions?: SandboxCallOptions) {
        return new Proxy(
          {},
          {
            get(_object, method) {
              if (typeof method !== "string" || method === "then") return undefined;
              return async (...args: unknown[]) => {
                if (!invoker) {
                  throw new Error(
                    "This host runs code only for a client: its sandbox is the client's own function",
                  );
                }
                const targets: object[] = [];
                const sent = args.map((arg) => {
                  if (!isTarget(arg)) return arg;
                  targets.push(arg);
                  return { __cosTarget: targets.length - 1 };
                });
                const limitMs = callOptions?.limits?.cpuMs;
                const url = await options.door.ready();
                const run = options.door.open({
                  targets,
                  ...("lazy" in code
                    ? {
                        code: async () => functionCode(await code.lazy()),
                      }
                    : {}),
                  deadline: Date.now() + (limitMs ?? DEFAULT_LIMIT_MS) + TOKEN_MARGIN_MS,
                });
                try {
                  const result = await invokeWithRetry(invoker, {
                    v: PROTOCOL_VERSION,
                    key,
                    ...("inline" in code ? { code: functionCode(code.inline) } : {}),
                    entrypoint: name ?? null,
                    method,
                    args: sent,
                    door: { url, token: run.token },
                    ...(limitMs !== undefined ? { limitMs } : {}),
                    ...(callOptions?.ours ? { ours: true } : {}),
                  });
                  if (result.report) callOptions?.report?.(result.report);
                  if (!result.ok) {
                    const error = new Error(
                      result.failure === "throttled"
                        ? `The sandbox is at its limit of runs at once: ${result.message}`
                        : result.message,
                    );
                    if (result.failure === "throttled") {
                      (error as { code?: string }).code = SANDBOX_THROTTLED;
                    }
                    throw error;
                  }
                  if (!result.answer.ok) throw rebuiltError(result.answer.error);
                  return result.answer.value;
                } finally {
                  run.close();
                }
              };
            },
          },
        );
      },
    };
  }

  function sandboxOf(invoker: Invoker | null, withClients: boolean): Sandbox {
    return {
      get: (key, code) => worker(invoker, key, { lazy: code }),
      load: (code) => worker(invoker, null, { inline: code }),
      ...(withClients
        ? { forClient: (client: string) => sandboxOf(options.invokerFor(client), false) }
        : {}),
    };
  }

  return sandboxOf(options.invoker, true);
}
