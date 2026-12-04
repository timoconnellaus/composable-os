// i710 (issue #710): `factory event <id> built` and `fixed` run the API contract guard
// (ADR 0417) in the item's workspace and refuse the event while the committed contract is stale.
//
// Each example drives the real `factory` command (scripts/factory/factory.mjs) against a state
// file of its own (FACTORY_SHARED, FACTORY_HOME in a temp folder) and an item workspace that is a
// throwaway git repository. `pnpm` is a stand-in first on the PATH: it records where it ran and
// with what arguments, and passes or fails the guard as the example needs, so no example needs
// workerd and each runs in well under a second.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const REPO = resolve(import.meta.dirname, "../..");
const FACTORY = join(REPO, "scripts/factory/factory.mjs");
const REGENERATE = "pnpm --filter @composable-os/core api-contract";

function world({ station, builderModel = "opus" }) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "i710-")));
  const shared = join(root, "shared");
  const home = join(root, "home");
  const bin = join(root, "bin");
  const ws = join(root, "workspace");
  for (const d of [shared, home, bin, ws]) mkdirSync(d, { recursive: true });
  const calls = join(root, "pnpm-calls.log");
  const exitFile = join(root, "pnpm-exit");
  writeFileSync(calls, "");
  writeFileSync(exitFile, "1");
  const say = join(root, "pnpm-say");
  writeFileSync(say, "");
  // The stand-in pnpm: one line per call, "<cwd>\t<args>", then the exit code the example set.
  // A failing guard prints what vitest would.
  writeFileSync(
    join(bin, "pnpm"),
    `#!/bin/sh
printf '%s\\t%s\\n' "$(pwd -P)" "$*" >> '${calls}'
code=$(cat '${exitFile}')
cat '${say}' >&2
if [ "$code" != "0" ]; then
  echo " FAIL  test/api-contract.test.ts > the committed API contract > for staff is the registry's"
  echo " Tests  2 failed | 9 passed (11)"
fi
exit "$code"
`,
  );
  chmodSync(join(bin, "pnpm"), 0o755);
  const git = (...a) =>
    execFileSync("git", ["-c", "user.email=f@example.com", "-c", "user.name=f", ...a], {
      cwd: ws,
      encoding: "utf8",
    }).trim();
  git("init", "-q");
  writeFileSync(join(ws, "README.md"), "workspace\n");
  git("add", ".");
  git("commit", "-q", "-m", "start");
  const sha = git("rev-parse", "HEAD");
  const item = {
    id: "t1",
    kind: "change",
    title: "a tool's description changes",
    source: { issue: 1 },
    screens: false,
    mockupAgreed: false,
    builderModel,
    urgent: false,
    station,
    waiting: null,
    bounces: 0,
    ciFixes: station === "ci-fix" ? 1 : 0,
    branch: "factory/t1",
    worktree: ws,
    pr: station === "ci-fix" ? 7 : null,
    verdict: null,
    reworks: null,
    history: [
      { at: "2026-12-04T00:00:00.000Z", event: "queued", station: "queued" },
      { at: "2026-12-04T00:01:00.000Z", event: "start", station: "contract" },
      { at: "2026-12-04T00:02:00.000Z", event: "contract-ok", station: "build" },
      ...(station === "ci-fix"
        ? [
            { at: "2026-12-04T00:03:00.000Z", event: "built", station: "verify" },
            { at: "2026-12-04T00:04:00.000Z", event: "verify-pass", station: "ci" },
            { at: "2026-12-04T00:05:00.000Z", event: "ci-failed", station: "ci-fix" },
          ]
        : []),
    ],
  };
  const state = { version: 1, items: { t1: item }, ranking: [], line: "running", parallel: 1 };
  writeFileSync(join(shared, "state.json"), `${JSON.stringify(state, null, 2)}\n`);

  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    FACTORY_SHARED: shared,
    FACTORY_HOME: home,
    FACTORY_NO_RETRO: "1",
  };
  delete env.FACTORY_REPO;
  return {
    ws,
    sha,
    guardPasses: (yes) => writeFileSync(exitFile, yes ? "0" : "1"),
    // What the guard's run prints and how it exits, as the workspace's own code could make it.
    guardActs: ({ say: words, code }) => {
      writeFileSync(say, words);
      writeFileSync(exitFile, String(code));
    },
    // A session's call, from inside the item's workspace, as the role prompt has it.
    factory: (...args) => {
      const r = spawnSync(process.execPath, [FACTORY, ...args, "--no-launch"], {
        cwd: ws,
        env,
        encoding: "utf8",
      });
      return { code: r.status, out: `${r.stdout}${r.stderr}` };
    },
    item: () => JSON.parse(readFileSync(join(shared, "state.json"), "utf8")).items.t1,
    // The guard's runs: the calls to pnpm that run the contract test.
    guardRuns: () =>
      readFileSync(calls, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => {
          const [cwd, args] = l.split("\t");
          return { cwd, args };
        })
        .filter((c) => c.args.includes("api-contract.test.ts")),
  };
}

function assertRefusedForStaleContract(r) {
  assert.notEqual(r.code, 0, `the event should be refused; the factory said:\n${r.out}`);
  assert.ok(
    r.out.includes(REGENERATE),
    `the refusal should tell the session to run \`${REGENERATE}\`; it said:\n${r.out}`,
  );
  assert.ok(
    r.out.includes("packages/core/api/v1"),
    `the refusal should tell the session to commit packages/core/api/v1/*.json; it said:\n${r.out}`,
  );
}

test("1. Given a builder whose change left the committed API contract stale, when it sends built, then the factory refuses it and says to run the api-contract script and commit packages/core/api/v1", () => {
  const w = world({ station: "build" });
  w.guardPasses(false);
  const r = w.factory("event", "t1", "built", "--pr", "12");
  assertRefusedForStaleContract(r);
});

test("2. Given a refused built, then the item stays at build with its history unchanged and no PR recorded", () => {
  const w = world({ station: "build" });
  const before = w.item();
  w.guardPasses(false);
  w.factory("event", "t1", "built", "--pr", "12");
  const after = w.item();
  assert.equal(after.station, "build");
  assert.equal(after.waiting, null);
  assert.equal(after.pr, null);
  assert.deepEqual(after.history, before.history);
});

test("3. Given a builder whose committed API contract is current, when it sends built, then the item moves to verify", () => {
  const w = world({ station: "build" });
  w.guardPasses(true);
  const r = w.factory("event", "t1", "built", "--pr", "12");
  assert.equal(r.code, 0, `built should be accepted; the factory said:\n${r.out}`);
  const after = w.item();
  assert.equal(after.station, "verify");
  assert.equal(after.pr, 12);
  assert.equal(after.history.at(-1).event, "built");
  assert.equal(w.guardRuns().length, 1, "the guard ran before built was accepted");
});

test("4. When a builder sends built, then the factory runs the contract guard (the core package's api-contract test) in the item's workspace, once", () => {
  const w = world({ station: "build" });
  w.guardPasses(true);
  w.factory("event", "t1", "built", "--pr", "12");
  const runs = w.guardRuns();
  assert.equal(runs.length, 1, `expected one guard run, saw ${JSON.stringify(runs)}`);
  const [run] = runs;
  assert.match(run.args, /--filter @composable-os\/core\b/);
  assert.match(run.args, /\bvitest\b/);
  assert.match(run.args, /test\/api-contract\.test\.ts/);
  assert.ok(
    run.cwd === w.ws || run.args.includes(w.ws),
    `the guard should run in the item's workspace (${w.ws}), ran in ${run.cwd}: ${run.args}`,
  );
});

test("5. Given a refused built, when the builder regenerates the contract and sends built again, then the guard runs again and the item moves to verify", () => {
  const w = world({ station: "build" });
  w.guardPasses(false);
  assert.notEqual(w.factory("event", "t1", "built", "--pr", "12").code, 0);
  w.guardPasses(true);
  const r = w.factory("event", "t1", "built", "--pr", "12");
  assert.equal(r.code, 0, `the second built should be accepted; the factory said:\n${r.out}`);
  assert.equal(w.item().station, "verify");
  assert.equal(w.guardRuns().length, 2, "the guard runs on every built, not once per item");
});

test("6. Given a CI fixer whose fix left the committed API contract stale, when it sends fixed, then the factory refuses it and the item stays at ci-fix", () => {
  const w = world({ station: "ci-fix" });
  const before = w.item();
  w.guardPasses(false);
  const r = w.factory("event", "t1", "fixed");
  assertRefusedForStaleContract(r);
  const after = w.item();
  assert.equal(after.station, "ci-fix");
  assert.deepEqual(after.history, before.history);
});

test("7. Given a CI fixer whose committed API contract is current, when it sends fixed, then the guard ran in the workspace and the item goes back to verify", () => {
  const w = world({ station: "ci-fix" });
  w.guardPasses(true);
  const r = w.factory("event", "t1", "fixed");
  assert.equal(r.code, 0, `fixed should be accepted; the factory said:\n${r.out}`);
  assert.equal(w.item().station, "verify");
  const runs = w.guardRuns();
  assert.equal(runs.length, 1, `expected one guard run, saw ${JSON.stringify(runs)}`);
  assert.ok(runs[0].cwd === w.ws || runs[0].args.includes(w.ws));
});

test("8. Given a refused built, when the builder sends blocked instead, then the factory accepts it without running the guard again", () => {
  const w = world({ station: "build" });
  w.guardPasses(false);
  assert.notEqual(w.factory("event", "t1", "built", "--pr", "12").code, 0);
  const r = w.factory(
    "event",
    "t1",
    "blocked",
    "--summary",
    "The change needs platform work first.",
    "--detail",
    "needs a new behaviour",
  );
  assert.equal(r.code, 0, `blocked should be accepted; the factory said:\n${r.out}`);
  assert.equal(w.item().history.at(-1).event, "blocked");
  assert.equal(w.guardRuns().length, 1, "only built and fixed run the guard");
});

test("9. The builder's role says that a change to a tool's or operation's schema or description regenerates the API contract", () => {
  const text = readFileSync(join(REPO, "docs/factory/roles/builder.md"), "utf8");
  const para = text
    .split(/\n\s*\n|\n- /)
    .find((p) => /api-contract|API contract/.test(p) && /description/.test(p));
  assert.ok(
    para,
    "builder.md needs a line saying a tool's or operation's schema or description change regenerates the API contract",
  );
  assert.match(para, /schema/);
  assert.match(
    para,
    /api-contract/,
    "the line names the command (pnpm --filter @composable-os/core api-contract)",
  );
});

test("10. Given a workspace whose guard run prints sandbox_apply and exits 71, when the builder sends built, then the event is refused and the guard is not run again without the sandbox", () => {
  const w = world({ station: "build" });
  w.guardActs({ say: "sandbox-exec: sandbox_apply: Operation not permitted\n", code: 71 });
  const r = w.factory("event", "t1", "built", "--pr", "12");
  assert.notEqual(r.code, 0, `the event should be refused; the factory said:\n${r.out}`);
  assert.equal(w.item().station, "build");
  assert.equal(w.guardRuns().length, 1, `the guard ran once, saw ${JSON.stringify(w.guardRuns())}`);
});
