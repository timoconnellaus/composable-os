// The runs' processes of one function environment (stage 69, amendment of 2026-12-15): each run of
// a client's code gets a new process (run-child.ts), ended when the run is answered. One is started
// ahead, while the environment answers the run before, so a warm run does not wait for Node to
// start. A run past its limit (and a margin) has its process ended and answers that it was stopped.
import { type ChildProcess, fork } from "node:child_process";
import type { Answer } from "../protocol.ts";
import type { DoorAddress } from "./call.ts";

/** Past a run's limit, how long before its process is ended. */
export const RUN_KILL_MARGIN_MS = 1_000;

export interface RunRequest {
  dir: string;
  mainModule: string;
  entrypoint: string | null;
  method: string;
  args: unknown[];
  door: DoorAddress;
}

export interface RunProcesses {
  run(request: RunRequest, limitMs: number | undefined): Promise<Answer & { memoryMb?: number }>;
  close(): void;
}

export interface RunProcessOptions {
  /** run-child's file: its source locally, the bundle's run.mjs in Lambda. */
  script: string;
  /** The environment's code directory, which the run's process reads code under. */
  root: string;
  /** Where a run's process writes to stderr: the developer's terminal, or nowhere (Lambda). */
  stderr?: "inherit" | "ignore";
}

interface Started {
  child: ChildProcess;
  ready: Promise<void>;
}

export function runProcesses(options: RunProcessOptions): RunProcesses {
  let spare: Started | null = null;
  let closed = false;

  function start(): Started {
    const child = fork(options.script, [], {
      // Nothing of the function's environment (its role's keys included): only where code is.
      env: { COS_RUN_ROOT: options.root } as unknown as NodeJS.ProcessEnv,
      execArgv: [],
      stdio: ["ignore", "ignore", options.stderr ?? "inherit", "ipc"],
    });
    const ready = new Promise<void>((resolve, reject) => {
      child.once("message", (message: { t?: string }) => {
        if (message?.t === "ready") resolve();
      });
      child.once("exit", (code, signal) =>
        reject(new Error(`The run's process did not start (${signal ?? `code ${code}`})`)),
      );
    });
    ready.catch(() => undefined);
    return { child, ready };
  }

  function take(): Started {
    const taken = spare ?? start();
    spare = closed ? null : start();
    return taken;
  }

  return {
    async run(request, limitMs) {
      const { child, ready } = take();
      try {
        await ready;
        return await new Promise<Answer & { memoryMb?: number }>((resolve) => {
          const timer =
            limitMs === undefined
              ? undefined
              : setTimeout(() => {
                  resolve({
                    ok: false,
                    cold: false,
                    error: {
                      name: "Error",
                      message: `The run passed its limit of ${limitMs} ms and was stopped`,
                      code: "timeout",
                    },
                  });
                }, limitMs + RUN_KILL_MARGIN_MS);
          child.on("message", (message: { t?: string; payload?: string; memoryMb?: number }) => {
            if (message?.t !== "done" || typeof message.payload !== "string") return;
            if (timer) clearTimeout(timer);
            try {
              // postgres-forms: an IPC message's text, not a jsonb column
              const answer = JSON.parse(message.payload) as Answer;
              resolve({
                ...answer,
                ...(message.memoryMb !== undefined ? { memoryMb: message.memoryMb } : {}),
              });
            } catch {
              resolve({ ok: false, cold: false, error: { name: "Error", message: "No answer" } });
            }
          });
          child.on("exit", (code, signal) => {
            if (timer) clearTimeout(timer);
            resolve({
              ok: false,
              cold: false,
              error: {
                name: "Error",
                message: `The run's process ended (${signal ?? `code ${code}`})`,
              },
            });
          });
          child.send({ t: "run", ...request });
        });
      } catch (error) {
        return {
          ok: false,
          cold: false,
          error: { name: "Error", message: error instanceof Error ? error.message : String(error) },
        };
      } finally {
        child.kill("SIGKILL");
      }
    },
    close() {
      closed = true;
      spare?.child.kill("SIGKILL");
      spare = null;
    },
  };
}
