#!/usr/bin/env node
// Smoke-tests the automations eval against a running deployment without a model: sign-in, Build's
// admin check, the grader's MCP connection (the admin scope), the automation.* operations, and for
// each case its reference answer (lib/reference.ts) checked by the server (extension_check with
// the files, which writes nothing). The builder itself is smoke-tested by evals/extensions/smoke.ts,
// whose scripted builder records an extension. Needs no credentials.
//
//   node --experimental-transform-types evals/automations/smoke.ts --base-url http://localhost:5173 [--only weekly-digest]
import { parseArgs } from "node:util";
import { makeSuffix } from "@composable-os/evals-mcp/lib/harness.ts";
import { openMcpSession, parseResult } from "@composable-os/evals-mcp/lib/mcp.ts";
import { authorize, signIn } from "@composable-os/evals-mcp/lib/oauth.ts";
import { CrmClient } from "./lib/crm.ts";
import { referenceSource } from "./lib/reference.ts";
import { cases, extensionIdFor } from "./prompts.ts";
import { preflight, SCOPES } from "./runner.ts";

const { values } = parseArgs({
  options: {
    "base-url": { type: "string", default: "http://localhost:5173" },
    only: { type: "string" },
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
const session = await openMcpSession(
  baseUrl,
  await authorize(baseUrl, cookie, "Automations eval smoke", SCOPES),
  "Automations eval smoke",
);
try {
  const list = await new CrmClient(session).call<{ items?: unknown[] }>("automation.list", {});
  console.log(`ok   automation.list: ${list.items?.length ?? 0} automation(s)`);
} catch (error) {
  console.log(`FAIL automation.list: ${(error as Error).message}`);
  process.exit(1);
}

const only = values.only?.split(",").map((s) => s.trim());
const slug = makeSuffix().toLowerCase();
let failed = 0;
for (const c of cases.filter((x) => !only || only.includes(x.id))) {
  const id = extensionIdFor(c, slug);
  try {
    const answer = await session.callTool("extension_check", {
      id,
      files: { "index.ts": referenceSource(c, id) },
    });
    const check = parseResult(answer.text) as { ok?: boolean; issues?: { message: string }[] };
    if (answer.isError || !check?.ok) {
      throw new Error(
        `extension_check: ${check?.issues?.map((i) => i.message).join("; ") ?? answer.text.slice(0, 500)}`,
      );
    }
    console.log(`ok   ${c.id} (${id}): check ok`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${c.id} (${id}): ${(error as Error).message}`);
  }
}
await session.close();
process.exit(failed ? 1 : 0);
