// The API contract guard (ADR 0417), run by the factory before it accepts `built` or `fixed`
// (issue #710). The committed contract (`packages/core/api/v1/*.json`) is generated from the
// registry, so any change to a tool's or operation's schema or description makes it stale,
// wherever that change is. `pnpm lint` can't see it (the guard needs workerd), and "the tests for
// the area you changed" misses it, so the factory runs the guard itself rather than trusting a
// prompt. It runs in the item's workspace under the same macOS sandbox as `factory browser`: the
// test is the builder's code, and the factory's home stays hidden from it.

import { profile } from "./browser.mjs";

export const CONTRACT_DIR = "packages/core/api/v1";
export const CONTRACT_GUARD = [
  "pnpm",
  ["--filter", "@composable-os/core", "exec", "vitest", "run", "test/api-contract.test.ts"],
];
export const CONTRACT_FIX = `run \`pnpm --filter @composable-os/core api-contract\`, commit ${CONTRACT_DIR}/*.json, then send the event again`;

// The command the factory runs, sandboxed so the workspace's code can't read the factory's home.
export function contractCommand({ home }) {
  const [command, args] = CONTRACT_GUARD;
  return { command: "sandbox-exec", args: ["-p", profile(home), command, ...args] };
}

// Why the item's commit can't be accepted, or null. `run(command, args)` returns
// `{ status, output }`; `git(...args)` returns git's stdout. Both run in the item's workspace.
export function contractProblem({ git, run, home }) {
  // The guard reads the working tree, but the commit is what is verified: a regenerated contract
  // left uncommitted would pass here and fail at verify.
  const dirty = git("status", "--porcelain", "--", CONTRACT_DIR).trim();
  if (dirty)
    return `the API contract has uncommitted changes (${CONTRACT_DIR}):\n${dirty}\nCommit ${CONTRACT_DIR}/*.json, then send the event again.`;
  const { command, args } = contractCommand({ home });
  const r = run(command, args);
  if (r.status === 0) return null;
  const tail = String(r.output ?? "")
    .trimEnd()
    .split("\n")
    .slice(-30)
    .join("\n");
  return `the committed API contract is stale: \`${CONTRACT_GUARD[0]} ${CONTRACT_GUARD[1].join(" ")}\` failed.\nA change to a tool's or operation's schema or description regenerates it: ${CONTRACT_FIX}.\n\n${tail}`;
}
