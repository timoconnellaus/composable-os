import assert from "node:assert/strict";
import { test } from "node:test";
import { profile } from "./browser.mjs";
import { CONTRACT_DIR, contractCommand, contractProblem } from "./contract.mjs";

const home = "/Users/x/factory-home";
const clean = () => "";

test("the guard runs core's API contract test, in the sandbox that hides the factory's home", () => {
  assert.deepEqual(contractCommand({ home }), {
    command: "sandbox-exec",
    args: [
      "-p",
      profile(home),
      "pnpm",
      "--filter",
      "@composable-os/core",
      "exec",
      "vitest",
      "run",
      "test/api-contract.test.ts",
    ],
  });
});

test("a commit whose contract matches the registry is accepted", () => {
  const ran = [];
  const problem = contractProblem({
    home,
    git: clean,
    run: (c, a) => {
      ran.push([c, ...a]);
      return { status: 0, output: "11 passed" };
    },
  });
  assert.equal(problem, null);
  assert.equal(ran.length, 1);
});

test("a stale contract is refused, with how to regenerate it and the guard's output", () => {
  const problem = contractProblem({
    home,
    git: clean,
    run: () => ({
      status: 1,
      output: "FAIL the committed API contract > for staff is the registry's\n2 failed | 9 passed",
    }),
  });
  assert.match(problem, /stale/);
  assert.match(problem, /pnpm --filter @composable-os\/core api-contract/);
  assert.match(problem, /packages\/core\/api\/v1\/\*\.json/);
  assert.match(problem, /2 failed \| 9 passed/);
});

test("a regenerated contract left uncommitted is refused before the guard runs", () => {
  let ran = false;
  const problem = contractProblem({
    home,
    git: (...a) => {
      assert.deepEqual(a, ["status", "--porcelain", "--", CONTRACT_DIR]);
      return " M packages/core/api/v1/staff.json\n";
    },
    run: () => {
      ran = true;
      return { status: 0, output: "" };
    },
  });
  assert.match(problem, /uncommitted/);
  assert.match(problem, /staff\.json/);
  assert.equal(ran, false);
});

test("a guard that can't start is a refusal, not a pass", () => {
  const problem = contractProblem({ home, git: clean, run: () => ({ status: 1 }) });
  assert.match(problem, /failed/);
});
