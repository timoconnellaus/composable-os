#!/usr/bin/env node
// The extensions authoring eval, driving the builder (stage 87 step 3, ADR 1090; first stage 3,
// criterion 9): each of the 10 prompts in prompts.ts goes to the business's builder as one message
// in Build (POST /api/build/turn, signed in as an admin), and passes when build.extension recorded
// an extension in the draft whose commit passes extension_check and has what the prompt asked for.
// The model is the deployment's `build` role (Settings → AI, or the fleet's AI_MODEL_ROLES); this
// process needs no model credentials. Writes a report to reports/. Node >= 24:
//
//   node evals/extensions/runner.ts --base-url http://localhost:5173 --model-label "deepseek-v4"
//
// The changes stay in the business's draft: discard them in Build. See README.md.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { runViaBuilder } from "@composable-os/evals-mcp/lib/assistant.ts";
import { parseOnly } from "@composable-os/evals-mcp/lib/cli.ts";
import { loadEvalEnvFile } from "@composable-os/evals-mcp/lib/env-file.ts";
import { openMcpSession, parseResult } from "@composable-os/evals-mcp/lib/mcp.ts";
import { authorize, type EvalUser, signIn } from "@composable-os/evals-mcp/lib/oauth.ts";
import { summaryLine } from "@composable-os/evals-mcp/lib/report.ts";
import {
  type CheckResult,
  type ExtensionsHarnessDeps,
  type PromptResult,
  parseCheck,
  runPrompt,
} from "./lib/harness.ts";
import { type ExtensionsReport, writeReport } from "./lib/report.ts";
import { prompts } from "./prompts.ts";

export const TARGET = 8;

/** The grader's connection: extension_check needs extensions:manage, which the admin scope grants. */
export const SCOPES = ["read", "write", "admin"];

export interface CliOptions {
  baseUrl: string;
  only: string[] | null;
  /** What the report names the model: the deployment's `build` role, which this cannot read. */
  modelLabel: string;
  user: EvalUser;
}

export function parseCli(argv: string[], env: NodeJS.ProcessEnv): CliOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      "base-url": { type: "string", default: "http://localhost:5173" },
      only: { type: "string" },
      "model-label": { type: "string" },
      email: { type: "string" },
      password: { type: "string" },
    },
  });
  return {
    baseUrl: values["base-url"] as string,
    only: parseOnly(
      values.only,
      prompts.map((p) => p.id),
    ),
    modelLabel: values["model-label"] ?? env.EVAL_BUILD_MODEL ?? "the deployment's build role",
    user: {
      email: values.email ?? env.EVAL_ADMIN_EMAIL ?? env.MCP_EVAL_EMAIL ?? "mcp-eval@example.com",
      password:
        values.password ??
        env.EVAL_ADMIN_PASSWORD ??
        env.MCP_EVAL_PASSWORD ??
        "mcp-eval-correct-horse",
      name: "MCP Eval",
    },
  };
}

/** The harness's ways in: the builder for the prompt, MCP's extension_check for the grader. */
export async function builderDeps(
  baseUrl: string,
  cookie: string,
): Promise<
  ExtensionsHarnessDeps & {
    /** extension_check of files, never written anywhere (the smoke's reference answers). */
    checkFiles(id: string, files: Record<string, string>): Promise<CheckResult | { error: string }>;
    close(): Promise<void>;
  }
> {
  const grader = await openMcpSession(
    baseUrl,
    await authorize(baseUrl, cookie, "Extensions eval grader", SCOPES),
    "Extensions eval grader",
  );
  const check = async (input: Record<string, unknown>) => {
    const answer = await grader.callTool("extension_check", input);
    const checked = parseCheck(parseResult(answer.text));
    return answer.isError || !checked ? { error: answer.text } : checked;
  };
  return {
    build: (text) => runViaBuilder({ baseUrl, cookie }, [text]),
    check: (id, commit) => check({ id, commit }),
    checkFiles: (id, files) => check({ id, files }),
    close: () => grader.close(),
  };
}

/** Whether the eval user may build: Build's chat answers for admins only. */
export async function preflight(baseUrl: string, cookie: string): Promise<string | null> {
  const response = await fetch(new URL("/api/build/chat", baseUrl), { headers: { cookie } });
  if (response.ok) return null;
  return `Build answered HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`;
}

async function main(): Promise<number> {
  loadEvalEnvFile(process.env);
  const options = parseCli(process.argv.slice(2), process.env);
  const selected = options.only ? prompts.filter((p) => options.only?.includes(p.id)) : prompts;
  try {
    await fetch(new URL("/api/health", options.baseUrl));
  } catch {
    console.error(
      `Cannot reach ${options.baseUrl}. Start the app with \`pnpm dev\`, or pass --base-url.`,
    );
    return 1;
  }
  const cookie = await signIn(options.baseUrl, options.user);
  const refused = await preflight(options.baseUrl, cookie);
  if (refused) {
    console.error(
      `${options.user.email} cannot use Build (${refused}). The builder is for admins ` +
        "(extensions:manage): on a fresh database the first user to sign up is one; otherwise " +
        "pass --email/--password (or EVAL_ADMIN_EMAIL/EVAL_ADMIN_PASSWORD). No report was written.",
    );
    return 1;
  }
  const deps = await builderDeps(options.baseUrl, cookie);
  const startedAt = new Date().toISOString();
  const results: PromptResult[] = [];
  try {
    for (const prompt of selected) {
      process.stderr.write(`${prompt.id} … `);
      const result = await runPrompt(prompt, deps);
      results.push(result);
      console.error(
        result.passed ? "pass" : `FAIL: ${result.failures.map((f) => f.message).join("; ")}`,
      );
    }
  } finally {
    await deps.close().catch(() => {});
  }
  const report: ExtensionsReport = {
    startedAt,
    finishedAt: new Date().toISOString(),
    model: options.modelLabel,
    baseUrl: options.baseUrl,
    target: options.only ? results.length : TARGET,
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    results,
  };
  const here = dirname(fileURLToPath(import.meta.url));
  const paths = writeReport(join(here, "reports"), report);
  console.log(summaryLine(report));
  console.log(`Report: ${paths.markdown}\n        ${paths.json}`);
  return report.passed >= report.target ? 0 : 1;
}

if (import.meta.main) {
  main().then(
    (code) => process.exit(code),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    },
  );
}
