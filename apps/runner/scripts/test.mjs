// cos-runner's unit tests: the bundle, the main suite (vitest.config.ts), the products' suite
// (vitest.products.config.ts), the two-client suite (vitest.two-client.config.ts), then the bundle
// budget. CI splits it in two (`--shard=1/2`, `--shard=2/2`, scripts/ci-unit-shards.mjs): the main
// suite, most of the time, is split by file across both; the products' suite runs whole in the
// first shard, the two-client suite and the bundle budget in the last. Unsharded, everything runs,
// as before. Arguments go to the main suite only.
import { spawnSync } from "node:child_process";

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
if (last) run("vitest", ["run", "--config", "vitest.two-client.config.ts"]);
if (last) run("node", ["scripts/bundle-budget.mjs"]);
