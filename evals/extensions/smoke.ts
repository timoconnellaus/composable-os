#!/usr/bin/env node
// Smoke-tests the extensions eval against a running deployment without a model of its own:
// sign-in, Build's admin check, the grader's MCP connection (extension_check, the admin scope),
// and for each prompt its reference answer (reference/<idBase>.ts) checked by the server and
// graded by the prompt's expectations. Then one message to the builder ("Add a record called …"),
// which a deployment running the scripted builder (AI_FAKE_MODEL=true, as `pnpm dev` and e2e do)
// answers by writing an extension and recording it with build.extension: the harness recognises
// the recorded change and grades its commit, as a real run does. `--no-builder` skips that step
// on a deployment with a real model. The recorded change stays in the draft: discard it in Build.
//
//   node evals/extensions/smoke.ts --base-url http://localhost:5173 [--only projects] [--no-builder]
import { parseArgs } from "node:util";
import { runViaBuilder } from "@composable-os/evals-mcp/lib/assistant.ts";
import { makeSuffix } from "@composable-os/evals-mcp/lib/harness.ts";
import { signIn } from "@composable-os/evals-mcp/lib/oauth.ts";
import { builtOf } from "./lib/harness.ts";
import { referenceSource } from "./lib/reference.ts";
import { extensionIdFor, prompts } from "./prompts.ts";
import { builderDeps, preflight } from "./runner.ts";

const { values } = parseArgs({
  options: {
    "base-url": { type: "string", default: "http://localhost:5173" },
    only: { type: "string" },
    "no-builder": { type: "boolean", default: false },
  },
});
const baseUrl = values["base-url"] as string;
const cookie = await signIn(baseUrl, {
  email: process.env.EVAL_ADMIN_EMAIL ?? process.env.MCP_EVAL_EMAIL ?? "mcp-eval@example.com",
  password:
    process.env.EVAL_ADMIN_PASSWORD ?? process.env.MCP_EVAL_PASSWORD ?? "mcp-eval-correct-horse",
  name: "MCP Eval",
});
const refused = await preflight(baseUrl, cookie);
if (refused) {
  console.log(`FAIL: ${refused} (is the eval user an admin?)`);
  process.exit(1);
}
const deps = await builderDeps(baseUrl, cookie);

const only = values.only?.split(",").map((s) => s.trim());
const slug = makeSuffix().toLowerCase();
let failed = 0;
for (const prompt of prompts.filter((p) => !only || only.includes(p.id))) {
  const id = extensionIdFor(prompt, slug);
  try {
    const check = await deps.checkFiles(id, { "index.ts": referenceSource(prompt, id) });
    if ("error" in check) throw new Error(`extension_check: ${check.error.slice(0, 500)}`);
    const problems = [
      ...check.issues.map((i) => `${i.stage}/${i.code} at ${i.path}: ${i.message}`),
      ...(check.manifest ? prompt.expect(check.manifest) : ["no manifest"]),
    ];
    if (!check.ok || problems.length) throw new Error(problems.join("; ") || "check not ok");
    console.log(`ok   ${prompt.id} (${id}): reference checks, expectations hold`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${prompt.id} (${id}): ${(error as Error).message}`);
  }
}

if (!values["no-builder"]) {
  const label = `Smoke${slug}`;
  const run = await runViaBuilder({ baseUrl, cookie }, [`Add a record called ${label}`]);
  const built = builtOf(run.calls).at(-1);
  if (!built) {
    failed += 1;
    console.log(`FAIL builder: nothing recorded (${run.error ?? run.finalText.slice(0, 300)})`);
  } else {
    const check = await deps.check(built.extensionId, built.commit);
    if ("error" in check || !check.ok) {
      failed += 1;
      console.log(`FAIL builder: ${built.extensionId} ${built.commit} does not pass its check`);
    } else {
      console.log(`ok   builder: recorded ${built.extensionId} (${built.words ?? ""}), check ok`);
    }
  }
}
await deps.close();
process.exit(failed ? 1 : 0);
