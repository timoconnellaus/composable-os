// cos-runner's unit tests: the bundle, the main suite (vitest.config.ts), the products' suite
// (vitest.products.config.ts), the two-client suite (vitest.two-client.config.ts), then the bundle
// budget. CI splits it in two (`--shard=1/2`, `--shard=2/2`, scripts/ci-unit-shards.mjs): the main
// suite, most of the time, is split by file across both; the products' suite runs whole in the
// first shard, the two-client suite and the bundle budget in the last. Unsharded, everything runs,
// as before. Arguments go to the main suite only.
//
// Each two-client file runs in a vitest of its own, as apps/app/scripts/test.mjs does: a second
// file in the same workerd worker can crash it (workerd's "WebSocket protocol error … Message is
// too large", then "Worker exited unexpectedly"; seen on GitHub's 4-vCPU runners, 2026-12-05).
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const args = process.argv.slice(2);
const shard = args.map((arg) => /^--shard=(\d+)\/(\d+)$/.exec(arg)).find(Boolean);
const first = !shard || shard[1] === "1";
const last = !shard || shard[1] === shard[2];

const run = (command, commandArgs) => {
  console.log(`$ ${command} ${commandArgs.join(" ")}`);
  const result = spawnSync(command, commandArgs, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run("node", ["scripts/bundle.mjs"]);
run("vitest", ["run", ...args]);
if (first) run("vitest", ["run", "--config", "vitest.products.config.ts"]);
if (last) {
  const twoClientFiles = readdirSync(new URL("../test-two-clients/", import.meta.url))
    .filter((name) => name.endsWith(".test.ts"))
    .sort();
  for (const name of twoClientFiles) {
    run("vitest", ["run", "--config", "vitest.two-client.config.ts", `test-two-clients/${name}`]);
  }
}
if (last) run("node", ["scripts/bundle-budget.mjs"]);
