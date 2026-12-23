// A script's temp folders are gone however it ends (scripts/scratch-dir.mjs): finished, failed,
// interrupted, or killed while it waits on another program.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

const helper = new URL("./scratch-dir.mjs", import.meta.url).href;

/** Where the programs the scripts start say how far they are: outside the folders under test. */
const marks = mkdtempSync(join(tmpdir(), "scratch-dir-test-"));
after(() => rmSync(marks, { recursive: true, force: true }));

/** Waits, ten seconds at most, for what is asked. */
async function until(what) {
  for (let i = 0; i < 200 && !what(); i++) await sleep(50);
  return what();
}

/**
 * Runs a script that makes two folders with a file in each, then does the ending given. A signal is
 * sent once the program the script waits on has made the file `started`.
 */
async function run(ending, signal, started) {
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
  if (signal) {
    assert.ok(await until(() => existsSync(started)), "the program never started");
    child.kill(signal);
  }
  const end = await ended;
  const root = dirname(dirs[0]);
  assert.equal(dirname(dirs[1]), root);
  return { ...end, root, existed };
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
    const started = join(marks, signal);
    const program = `touch "${started}"; exec sleep 25`;
    const end = await run(
      `execFileSync("sh", ["-c", ${JSON.stringify(program)}])`,
      signal,
      started,
    );
    assert.equal(end.existed, true);
    assert.equal(end.by, signal);
    assert.ok(await until(() => !existsSync(end.root)));
  });
}

test("a program that outlives a killed script and writes again leaves no folder", async () => {
  const started = join(marks, "late");
  const wrote = join(marks, "wrote");
  // It writes once the folder has gone, so only a later sweep can remove what it wrote.
  const program = [
    `touch "${started}"`,
    'while [ -e "$0" ]; do sleep 0.05; done',
    `mkdir -p "$0/late" && touch "${wrote}"`,
  ].join("; ");
  const end = await run(
    `execFileSync("sh", ["-c", ${JSON.stringify(program)}, dirs[0]])`,
    "SIGKILL",
    started,
  );
  assert.ok(await until(() => existsSync(wrote)), "the program never wrote again");
  assert.ok(await until(() => !existsSync(end.root)));
});
