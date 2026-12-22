// A client's sandbox function on the developer's machine (stage 69, ADR 1310 decision 25): its
// execution environments are child processes running the function's entry (local-child.ts), one
// invocation at a time each, as Lambda gives each concurrent invocation an environment of its own.
// An idle environment is kept for a while and reused, so a run can be warm; each has a temporary
// directory of its own, as a Lambda environment has its own /tmp. It is not a boundary: the child
// refuses to start outside development and tests.
import { type ChildProcess, fork } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Answer, Invocation, ProbeInvocation } from "../protocol.ts";
import type { InvokeResult, Invoker } from "./invoker.ts";

/** How long an idle environment is kept. */
export const LOCAL_FUNCTION_IDLE_MS = 5 * 60_000;
/** Past an invocation's limit, how long before its environment is ended (the function's timeout). */
const HARD_STOP_MS = 5_000;

const CHILD = fileURLToPath(new URL("../function/local-child.ts", import.meta.url).href);

interface Environment {
  child: ChildProcess;
  dir: string;
  ready: Promise<void>;
  idle?: ReturnType<typeof setTimeout>;
  answer?: (message: { payload: string; memoryMb?: number } | Error) => void;
}

export interface LocalFunction extends Invoker {
  /** Ends every environment. */
  close(): void;
  /** How many environments are running (tests). */
  readonly environments: number;
}

function end(environment: Environment): void {
  const pid = environment.child.pid;
  try {
    // The environment and its runs' processes are one process group.
    if (pid) process.kill(-pid, "SIGKILL");
  } catch {
    environment.child.kill("SIGKILL");
  }
}

export interface LocalFunctionOptions {
  /** How long an idle environment is kept. */
  idleMs?: number;
  /** What the environments are told they run in: the child refuses anything else. */
  mode?: "development" | "test";
}

export function localFunction(options: LocalFunctionOptions = {}): LocalFunction {
  const mode = options.mode ?? "test";
  const idleMs = options.idleMs ?? LOCAL_FUNCTION_IDLE_MS;
  const idle: Environment[] = [];
  const all = new Set<Environment>();

  function start(): Environment {
    const dir = mkdtempSync(join(tmpdir(), "cos-function-"));
    const child = fork(CHILD, [], {
      // Nothing of the host's environment: its own /tmp, and whether this is development or tests.
      // (A cast: the apps' generated types declare their own variables on ProcessEnv.)
      env: { NODE_ENV: mode, TMPDIR: dir } as unknown as NodeJS.ProcessEnv,
      execArgv: [],
      detached: true,
      stdio: ["ignore", "inherit", "inherit", "ipc"],
    });
    const environment: Environment = { child, dir, ready: Promise.resolve() };
    environment.ready = new Promise<void>((resolve, reject) => {
      child.on("message", (message: { t?: string; payload?: string; memoryMb?: number }) => {
        if (message?.t === "ready") resolve();
        else if (message?.t === "answer" && typeof message.payload === "string") {
          environment.answer?.({
            payload: message.payload,
            ...(message.memoryMb !== undefined ? { memoryMb: message.memoryMb } : {}),
          });
        }
      });
      child.on("exit", (code, signal) => {
        const why = new Error(`The sandbox environment ended (${signal ?? `code ${code}`})`);
        reject(why);
        environment.answer?.(why);
        all.delete(environment);
        const at = idle.indexOf(environment);
        if (at >= 0) idle.splice(at, 1);
        if (environment.idle) clearTimeout(environment.idle);
        rmSync(dir, { recursive: true, force: true });
      });
    });
    environment.ready.catch(() => undefined);
    all.add(environment);
    return environment;
  }

  return {
    async invoke(invocation: Invocation | ProbeInvocation): Promise<InvokeResult> {
      const started = Date.now();
      let environment = idle.pop();
      const cold = !environment;
      if (environment?.idle) clearTimeout(environment.idle);
      environment ??= start();
      const held = environment;
      try {
        await held.ready;
      } catch (error) {
        return {
          ok: false,
          failure: "crashed",
          message: error instanceof Error ? error.message : String(error),
          report: null,
        };
      }
      const initMs = cold ? Date.now() - started : null;
      const called = Date.now();
      const outcome = await new Promise<{ payload: string; memoryMb?: number } | Error>(
        (resolve) => {
          const stop =
            invocation.limitMs === undefined
              ? undefined
              : setTimeout(() => {
                  resolve(new Error("The sandbox function passed its timeout and was ended"));
                  end(held);
                }, invocation.limitMs + HARD_STOP_MS);
          held.answer = (value) => {
            if (stop) clearTimeout(stop);
            held.answer = undefined;
            resolve(value);
          };
          held.child.send({ t: "invoke", id: 1, payload: JSON.stringify(invocation) });
        },
      );
      if (outcome instanceof Error) {
        return { ok: false, failure: "crashed", message: outcome.message, report: null };
      }
      if (all.has(held)) {
        held.idle = setTimeout(() => {
          const at = idle.indexOf(held);
          if (at >= 0) idle.splice(at, 1);
          end(held);
        }, idleMs);
        held.idle.unref();
        idle.push(held);
      }
      // postgres-forms: an IPC message's text, not a jsonb column
      const answer = JSON.parse(outcome.payload) as Answer;
      return {
        ok: true,
        answer,
        report: {
          cold: cold || answer.cold,
          initMs,
          durationMs: Date.now() - called,
          memoryMb: outcome.memoryMb ?? null,
        },
      };
    },
    close() {
      for (const environment of all) end(environment);
      idle.length = 0;
    },
    get environments() {
      return all.size;
    },
  };
}
