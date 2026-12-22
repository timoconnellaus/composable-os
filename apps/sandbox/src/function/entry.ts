// The sandbox function's entry (stage 69 step 2, ADR 1310 decision 18): one invocation is one call
// of one method of the code's entrypoint, as Worker Loader's `getEntrypoint()[method](...args)` was.
// It runs in the deployed Lambda function's own process (handler.ts) and in the local sandbox's
// child processes (local-child.ts), the same code in both.
//
// - Code by key: the first invocation of a key in this environment fetches the key's modules from
//   the door and writes them under the environment's temporary directory, read-only; later runs of
//   the key send no code. A key's code is the same code every time (ADR 0043). One environment
//   serves one client only, since each client has a function of its own (stage 69 decision 13).
// - Each run of a client's code (a tool, an automation step, a manifest, a producer, a Code Mode
//   script) runs in a new process of its own, ended after the run (run-child.ts, amendment of
//   2026-12-15): two runs of one client, one user's and another's, share no module state, no
//   globals and no files. What carries over between runs is the code on disk and Node's compile
//   cache, both the platform's.
// - Throwaway code (a Code Mode script) comes in the invocation, is written to a directory of its
//   own and deleted after the run.
// - The platform's own code (`ours`: the type checker, which reads a client's source but runs none
//   of it) stays loaded in this process between runs, keyed, as a warm Worker Loader isolate did:
//   its 3.5 MB compiler is parsed once per environment.
// - The run's host objects are proxies whose method calls go to the door with the run's token,
//   which names that run only.
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import type { AwsCredentials } from "@composable-os/aws";
import { doorControl, runProbe } from "../probe.ts";
import {
  type Answer,
  DOOR_CALL_PATH,
  DOOR_CODE_PATH,
  type FunctionCode,
  type Invocation,
  isProbeInvocation,
  PROTOCOL_VERSION,
  type ProbeInvocation,
  wireError,
} from "../protocol.ts";
import { askDoor, callEntrypoint, checkCode, importCode, type Module, writeCode } from "./call.ts";
import type { RunProcesses } from "./run-processes.ts";

export interface EntryOptions {
  /** Where code is written: under the environment's own temporary directory. */
  root: string;
  /** The real fetch, for the door. */
  fetch: typeof fetch;
  /** Where each run of a client's code runs: a new process per run. */
  runs: RunProcesses;
  /** The entry's own log lines: the key, cold or warm, the time taken. Never the code's. */
  log?: (line: Record<string, unknown>) => void;
  /**
   * The function role's credentials, for the boundary probe's signed call alone (stage 69 step 7):
   * this process runs none of a client's code. Null when there are none (the local sandbox).
   */
  probeCredentials?: AwsCredentials | null;
}

export interface Entry {
  handle(invocation: unknown): Promise<Answer & { memoryMb?: number }>;
}

function checkInvocation(value: unknown): Invocation {
  const invocation = value as Partial<Invocation> | null;
  if (!invocation || typeof invocation !== "object") throw new Error("No invocation");
  if (invocation.v !== PROTOCOL_VERSION) {
    throw new Error(
      `This sandbox speaks protocol ${PROTOCOL_VERSION}, not ${String(invocation.v)}: the host and the function are of different releases`,
    );
  }
  if (invocation.key !== null && typeof invocation.key !== "string") throw new Error("No key");
  if (invocation.key === null && !invocation.code) throw new Error("No code and no key");
  if (typeof invocation.method !== "string" || !Array.isArray(invocation.args)) {
    throw new Error("No method");
  }
  if (typeof invocation.door?.url !== "string" || typeof invocation.door.token !== "string") {
    throw new Error("No door");
  }
  return invocation as Invocation;
}

/** Makes every file under `dir` read-only: the code of a key is never changed once written. */
function readOnly(dir: string): void {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) readOnly(path);
    else chmodSync(path, 0o444);
  }
}

export function createEntry(options: EntryOptions): Entry {
  /** A key's code on disk: its directory and its entry module. */
  const written = new Map<string, Promise<{ dir: string; mainModule: string }>>();
  /** The platform's own code, loaded in this process. */
  const ours = new Map<string, Promise<Module>>();
  let loads = 0;
  // This entry's own keys: a process started again in the same environment (after a crash) never
  // meets its predecessor's read-only files.
  const keys = join(options.root, "keys", randomUUID());

  function keyDirectory(key: string): string {
    // A directory per load: a retried load never meets a failed one's files.
    const hash = createHash("sha256").update(key).digest("hex").slice(0, 32);
    return join(keys, `${hash}-${loads++}`);
  }

  async function fetchCode(invocation: Invocation): Promise<FunctionCode> {
    return checkCode(await askDoor(options.fetch, invocation.door, DOOR_CODE_PATH));
  }

  /** Remembers `work` under `key` in `map` while it has not failed. */
  async function held<T>(map: Map<string, Promise<T>>, key: string, make: () => Promise<T>) {
    const found = map.get(key);
    if (found) return { value: await found, cold: false };
    const work = make();
    map.set(key, work);
    try {
      return { value: await work, cold: true };
    } catch (error) {
      // Not kept: the next run of the key asks for the code again.
      if (map.get(key) === work) map.delete(key);
      throw error;
    }
  }

  async function runOurs(invocation: Invocation & { key: string }): Promise<Answer> {
    const { value: module, cold } = await held(ours, invocation.key, async () => {
      const code = await fetchCode(invocation);
      const dir = keyDirectory(invocation.key);
      writeCode(dir, code);
      readOnly(dir);
      return importCode(dir, code.mainModule);
    });
    const value = await callEntrypoint(module, invocation, options.fetch);
    return value === undefined ? { ok: true, cold } : { ok: true, value, cold };
  }

  async function runClients(invocation: Invocation): Promise<Answer & { memoryMb?: number }> {
    let place: { dir: string; mainModule: string };
    let cold = true;
    let throwaway: string | null = null;
    if (invocation.key === null) {
      const code = checkCode(invocation.code);
      throwaway = join(options.root, "once", randomUUID());
      writeCode(throwaway, code);
      place = { dir: throwaway, mainModule: code.mainModule };
    } else {
      const key = invocation.key;
      const found = await held(written, key, async () => {
        const code = await fetchCode(invocation);
        const dir = keyDirectory(key);
        writeCode(dir, code);
        readOnly(dir);
        return { dir, mainModule: code.mainModule };
      });
      place = found.value;
      cold = found.cold;
    }
    try {
      const answer = await options.runs.run(
        {
          dir: place.dir,
          mainModule: place.mainModule,
          entrypoint: invocation.entrypoint,
          method: invocation.method,
          args: invocation.args,
          door: invocation.door,
        },
        invocation.limitMs,
      );
      return { ...answer, cold };
    } finally {
      if (throwaway) rmSync(throwaway, { recursive: true, force: true });
    }
  }

  /**
   * The boundary probe (stage 69 step 7), in this process with its real network: the control is a
   * host call on the run's one host object.
   */
  async function probe(invocation: ProbeInvocation): Promise<Answer> {
    const door = {
      ...invocation.door,
      path: DOOR_CALL_PATH,
      body: { target: 0, method: "call", args: ["probe", "ping", []] },
    };
    const control = await doorControl(
      options.fetch,
      door,
      (status, body) => status === 200 && (body as { ok?: unknown } | null)?.ok === true,
    );
    const report = await runProbe({
      targets: invocation.probe,
      door,
      control,
      credentials: options.probeCredentials ?? null,
      fetch: options.fetch,
    });
    return { ok: true, value: report, cold: loads === 0 };
  }

  return {
    async handle(value) {
      const started = Date.now();
      let key: string | null = null;
      if (isProbeInvocation(value)) {
        const answer = await probe(value).catch(
          (error: unknown): Answer => ({ ok: false, error: wireError(error), cold: true }),
        );
        options.log?.({ probe: true, ms: Date.now() - started, ok: answer.ok });
        return answer;
      }
      try {
        const invocation = checkInvocation(value);
        key = invocation.key;
        const answer =
          invocation.ours && invocation.key !== null
            ? await runOurs(invocation as Invocation & { key: string })
            : await runClients(invocation);
        options.log?.({ key, cold: answer.cold, ms: Date.now() - started, ok: answer.ok });
        return answer;
      } catch (error) {
        options.log?.({ key, ms: Date.now() - started, ok: false });
        return { ok: false, error: wireError(error), cold: true };
      }
    },
  };
}
