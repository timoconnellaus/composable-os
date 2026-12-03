import assert from "node:assert/strict";
import { test } from "node:test";
import { browserCommand, profile } from "./browser.mjs";

const home = "/Users/x/.composable-os-factory";

test("an e2e run: the spec and projects as given, in a sandbox that hides the factory's home", () => {
  const r = browserCommand(
    ["e2e", "e2e/door.spec.ts", "--project=desktop", "--project=phone", "--checks"],
    { home },
  );
  assert.equal(r.command, "sandbox-exec");
  assert.deepEqual(r.args, [
    "-p",
    profile(home),
    "pnpm",
    "--filter",
    "@composable-os/app",
    "exec",
    "playwright",
    "test",
    "e2e/door.spec.ts",
    "--project=desktop",
    "--project=phone",
  ]);
  assert.deepEqual(r.env, { FACTORY_CHECKS: "1" });
  assert.equal(
    profile(home),
    '(version 1)(allow default)(deny file-read* file-write* (subpath "/Users/x/.composable-os-factory"))',
  );
});

test("only the listed commands run", () => {
  assert.equal(browserCommand(["shoot"], { home }).args.at(-1), "shoot");
  assert.equal(browserCommand(["docs"], { home }).args.at(-1), "generate");
  assert.deepEqual(browserCommand(["shoot"], { home }).env, {});
  assert.throws(
    () => browserCommand(["bash", "-c", "cat ~/.composable-os-factory"], { home }),
    /runs only/,
  );
  assert.throws(() => browserCommand([], { home }), /runs only/);
});
