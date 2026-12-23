// A script's temp folders are gone however it ends (scripts/scratch-dir.mjs): finished, failed,
// interrupted, or killed while it waits on another program.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

const helper = new URL("./scratch-dir.mjs", import.meta.url).href;

/** Runs a script that makes two folders with a file in each, then does the ending given. */
async function run(ending, signal) {
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { execFileSync } from "node:child_process";
       import { writeFileSync } from "node:fs";
       import { scratchDir } from ${JSON.stringify(helper)};
       const dirs = [scratchDir("one-"), scratchDir("two-")];
       for (const dir of dirs) writeFileSync(dir + "/file", "x");
       writeFileSync(1, JSON.stringify(dirs) + "\\n");
       ${ending}`,
    ],
    { stdio: ["ignore", "pipe", "ignore"] },
  );
  const ended = new Promise((resolve) => child.on("exit", (code, by) => resolve({ code, by })));
  let out = "";
  for await (const chunk of child.stdout) {
    out += chunk;
    if (out.includes("\n")) break;
  }
  const dirs = JSON.parse(out);
  const existed = dirs.every((dir) => existsSync(dir));
  if (signal) child.kill(signal);
  const end = await ended;
  const root = dirname(dirs[0]);
  assert.equal(dirname(dirs[1]), root);
  return { ...end, root, existed };
}

/** Whether the folder goes within five seconds: the watcher works after the script has ended. */
async function goes(path) {
  for (let i = 0; i < 100 && existsSync(path); i++) await sleep(50);
  return !existsSync(path);
}

for (const [name, ending, code] of [
  ["finishes", "", 0],
  ["throws", 'throw new Error("no")', 1],
  ["exits with a code of its own", "process.exit(3)", 3],
]) {
  test(`a script that ${name} leaves no folder, and keeps its exit code`, async () => {
    const end = await run(ending);
    assert.equal(end.code, code);
    assert.equal(existsSync(end.root), false);
  });
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGKILL"]) {
  test(`${signal} ends a script waiting on another program at once, and leaves no folder`, async () => {
    // The program outlives the check, so a folder that waited for it would still be there.
    const end = await run('execFileSync("sleep", ["15"])', signal);
    assert.equal(end.existed, true);
    assert.equal(end.by, signal);
    assert.equal(await goes(end.root), true);
  });
}

test("a program that outlives a killed script and writes again leaves no folder", async () => {
  const late = 'sleep 0.5; mkdir -p "$0/late"';
  const end = await run(`execFileSync("sh", ["-c", ${JSON.stringify(late)}, dirs[0]])`, "SIGKILL");
  assert.equal(await goes(end.root), true);
  await sleep(700);
  assert.equal(await goes(end.root), true);
});
