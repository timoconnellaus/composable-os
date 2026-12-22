// A run of the checks, from the checks function or the development server (stage 87 step 4, ADR
// 1092; stage 69 step 8): one job process (job.ts) a run, started in a process group of its own,
// with none of the caller's environment (the function's holds its credentials). The group is killed when the job answers, when the
// run passes its deadline, and when the request is cancelled, so vitest, workerd and anything they
// started end with the run. A run stopped at its deadline answers with an issue on the extension
// it stopped in, as a test that hangs does: the builder is told and can fix it.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import type { ChecksAnswer, SandboxExtension } from "./run.ts";
import { PACKAGE_DIR, WORK_ROOT } from "./run-paths.ts";

/** How long one run may take, every extension in it together. */
export const RUN_DEADLINE_MS = 5 * 60_000;

export interface RunOptions {
  deadlineMs?: number;
  /** Cancels the run: the job and everything it started are killed. */
  signal?: AbortSignal;
  /** The job's command (tests run the bundle the build wrote). */
  job?: { command: string; args: string[] };
  /** Told the job's process group as it starts (tests check that nothing outlives it). */
  onStart?: (pgid: number) => void;
  /** Where runs write their folders (WORK_ROOT, in the system's temporary folder). */
  workRoot?: string;
}

export class RunCancelled extends Error {}

function killGroup(pgid: number): void {
  try {
    process.kill(-pgid, "SIGKILL");
  } catch {
    // The group has already ended.
  }
}

export function runChecks(
  extensions: readonly SandboxExtension[],
  options: RunOptions = {},
): Promise<ChecksAnswer> {
  const deadlineMs = options.deadlineMs ?? RUN_DEADLINE_MS;
  const job = options.job ?? {
    command: process.execPath,
    args: [join(PACKAGE_DIR, "bundle", "job.mjs")],
  };
  return new Promise((done, fail) => {
    if (options.signal?.aborted) {
      fail(new RunCancelled("The run was cancelled"));
      return;
    }
    const begun = Date.now();
    const tag = randomUUID();
    const workRoot = join(options.workRoot ?? WORK_ROOT, tag);
    const child = spawn(job.command, job.args, {
      cwd: PACKAGE_DIR,
      env: {
        PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
        TZ: "UTC",
        LANG: "C.UTF-8",
      },
      detached: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const pgid = child.pid;
    if (pgid === undefined) {
      fail(new Error("The checks job did not start"));
      return;
    }
    options.onStart?.(pgid);
    let current: string | null = extensions[0]?.id ?? null;
    let answer: ChecksAnswer | null = null;
    let ended: "deadline" | "cancelled" | null = null;
    let buffered = "";
    let errors = "";
    child.stdout.on("data", (chunk: Buffer) => {
      buffered += chunk.toString();
      let newline = buffered.indexOf("\n");
      while (newline >= 0) {
        const line = buffered.slice(0, newline);
        buffered = buffered.slice(newline + 1);
        if (line.startsWith(`${tag} started `)) current = line.slice(tag.length + 9);
        else if (line.startsWith(`${tag} answer `)) {
          answer = JSON.parse(line.slice(tag.length + 8)) as ChecksAnswer;
        }
        newline = buffered.indexOf("\n");
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (errors.length < 4000) errors += chunk.toString();
    });
    const stop = (why: "deadline" | "cancelled") => {
      ended ??= why;
      killGroup(pgid);
    };
    const timer = setTimeout(() => stop("deadline"), deadlineMs);
    const onAbort = () => stop("cancelled");
    options.signal?.addEventListener("abort", onAbort, { once: true });
    child.on("error", (error) => {
      clearTimeout(timer);
      fail(error);
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
      // Whatever the job left running ends with it, and whatever it wrote.
      killGroup(pgid);
      rmSync(workRoot, { recursive: true, force: true });
      if (ended === "cancelled") {
        fail(new RunCancelled("The run was cancelled"));
      } else if (ended === "deadline") {
        const extension = current ?? extensions[0]?.id ?? "";
        done({
          tests: {
            ok: false,
            issues: [
              {
                extension,
                check: "tests",
                message: `The checks took longer than ${Math.round(deadlineMs / 1000)} s and were stopped: a test or the code it runs may never finish`,
              },
            ],
          },
          screens: { ok: true, issues: [] },
          ms: Date.now() - begun,
        });
      } else if (answer) {
        done(answer);
      } else {
        fail(
          new Error(
            `The checks job ended (${code}) without an answer: ${errors.trim().slice(0, 400)}`,
          ),
        );
      }
    });
    child.stdin.end(JSON.stringify({ tag, workRoot, extensions }));
  });
}
