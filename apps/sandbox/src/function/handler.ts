// The sandbox function's Lambda handler (stage 69, ADR 1310 decision 18): what the release packages
// as the function. scripts/build.mjs bundles it into dist/function/index.mjs (handler
// `index.handler`) beside run.mjs, a run's process (run-child.ts). The function is one per client
// (stage 69 decision 13), in subnets with no route out; its one network path is the door of the
// host process that invoked it. Each run of the client's code runs in a new process (entry.ts).
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { credentialsFromEnv } from "@composable-os/aws";
import { createEntry } from "./entry.ts";
import { resolveHooks } from "./narrow.ts";
import { runProcesses } from "./run-processes.ts";

if (!process.env.AWS_LAMBDA_FUNCTION_NAME) {
  throw new Error(
    "The sandbox function's handler runs only in Lambda; development and tests run local-child.ts",
  );
}
// The role's keys: nothing here needs them (the role can only write the function's log) but the
// boundary probe, which tries them against AWS from this process (stage 69 step 7) and must fail.
// They are taken out of the environment, so no process this one starts is given them.
const roleKeys = credentialsFromEnv(process.env);
for (const name of ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN"]) {
  delete process.env[name];
}

const root = join(tmpdir(), "cos");
// One process per environment: what is under the root is a previous process's (after a crash).
rmSync(root, { recursive: true, force: true });
resolveHooks({ builtins: true });
const fetcher = globalThis.fetch.bind(globalThis);
const entry = createEntry({
  root,
  fetch: fetcher,
  runs: runProcesses({
    script: fileURLToPath(new URL("./run.mjs", import.meta.url).href),
    root,
    stderr: "ignore",
  }),
  log: (line) => process.stdout.write(`${JSON.stringify({ cos: "sandbox", ...line })}\n`),
  probeCredentials: roleKeys,
});

export async function handler(event: unknown): Promise<unknown> {
  const { memoryMb: _memory, ...answer } = await entry.handle(event);
  return answer;
}
