// Temp folders for the repository's own scripts and their tests, removed when the script ends.
//
// A process that is killed runs no exit handler, and one waiting on execFileSync runs no signal
// handler until that returns. So a small shell, in a process group of its own, waits on a pipe that
// only this process holds: the pipe closes however the process ends, and the shell removes the folder.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SWEEP =
  'read -r _; [ -e "$1" ] || exit 0; for wait in 0 1 2 4 8 15 30 60; do sleep $wait; rm -rf -- "$1"; done';

/** The one folder this process's temp folders are in. */
let root;

function processRoot() {
  const dir = mkdtempSync(join(resolve(tmpdir()), "cos-scratch-"));
  process.on("exit", () => {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // Something still writes there. The watcher tries again, and the exit code stays the script's.
    }
  });
  // After a kill it sweeps for two minutes: a program the script had started can outlive it, and
  // write in the folder again.
  const watcher = spawn("/bin/sh", ["-c", SWEEP, "sh", dir], {
    cwd: "/",
    detached: true,
    stdio: ["pipe", "ignore", "ignore"],
  });
  // Without the watcher the folder is still removed on exit.
  watcher.on("error", () => {});
  watcher.stdin?.on("error", () => {});
  watcher.unref();
  watcher.stdin?.unref();
  return dir;
}

/** A new, empty temp folder whose name starts with the prefix. It is gone once this process ends. */
export function scratchDir(prefix) {
  root ??= processRoot();
  return mkdtempSync(join(root, prefix));
}
