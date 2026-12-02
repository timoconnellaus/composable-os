#!/usr/bin/env node
// The stage 5 automations eval (docs/stages/05-automations.md, criterion 9), driving the builder
// (stage 87 step 3, ADR 1090): for each of the 10 cases in prompts.ts one message goes to the
// business's builder in Build (POST /api/build/turn, signed in as an admin), which writes an
// extension with an automation and records it in the draft. A person publishes the draft in Build;
// the grader then checks each recorded commit, runs test mode on a seeded record, checks the host
// summary's keywords, and grades the intent with Jev (the authoring.intent questions, stage 11;
// --grader llm keeps the LLM summary judge, which needs model credentials). The builder's model is
// the deployment's `build` role. Writes a report to reports/. Node >= 24:
//
//   node evals/automations/runner.ts --base-url http://localhost:5173 --model-label "<model>"
//
// See README.md.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { type Judge, jevJudge, judgeRoute } from "@composable-os/core/judge";
import {
  RecordingFile,
  recordingFetch,
  recordingMode,
  spend,
  withRun,
} from "@composable-os/evals-judge/lib/recorder.ts";
import { runViaBuilder } from "@composable-os/evals-mcp/lib/assistant.ts";
import {
  checkCredentials,
  modelCliOptions,
  parseModelArgs,
  parseOnly,
  parsePositiveInt,
} from "@composable-os/evals-mcp/lib/cli.ts";
import { loadEvalEnvFile } from "@composable-os/evals-mcp/lib/env-file.ts";
import { openMcpSession } from "@composable-os/evals-mcp/lib/mcp.ts";
import {
  chatCompletionsModel,
  isFatalModelError,
  type ModelParams,
} from "@composable-os/evals-mcp/lib/model.ts";
import { authorize, type EvalUser, signIn } from "@composable-os/evals-mcp/lib/oauth.ts";
import { summaryLine } from "@composable-os/evals-mcp/lib/report.ts";
import { type AutomationsHarnessDeps, runEval, waitForInstalls } from "./lib/harness.ts";
import { type AutomationsReport, writeReport } from "./lib/report.ts";
import { cases } from "./prompts.ts";

export const TARGET = 8;

/** The grader's connection: extension_check needs extensions:manage (the admin scope). */
export const SCOPES = ["read", "write", "admin"];

export interface CliOptions {
  baseUrl: string;
  only: string[] | null;
  /** What the report names the builder's model: the deployment's `build` role. */
  modelLabel: string;
  /** The LLM summary judge's model (--grader llm): --judge-model, else EVAL_JUDGE_MODEL, else --model. */
  judgeModel: string;
  /**
   * Who grades the intent (stage 11): `jev` (the default) asks the authoring.intent questions of
   * Jev, recorded under evals/judge/recordings/; `llm` keeps the LLM summary judge.
   */
  grader: "jev" | "llm";
  /** The LLM summary judge's parameters. */
  params: ModelParams;
  /** Minutes to wait for the draft to be published. */
  publishMinutes: number;
  user: EvalUser;
}

export function parseCli(argv: string[], env: NodeJS.ProcessEnv): CliOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      "base-url": { type: "string", default: "http://localhost:5173" },
      only: { type: "string" },
      "model-label": { type: "string" },
      "publish-minutes": { type: "string", default: "30" },
      email: { type: "string" },
      password: { type: "string" },
      "judge-model": { type: "string" },
      grader: { type: "string", default: "jev" },
      ...modelCliOptions,
    },
  });
  const { model, params } = parseModelArgs(values, env);
  return {
    baseUrl: values["base-url"] as string,
    only: parseOnly(
      values.only,
      cases.map((c) => c.id),
    ),
    modelLabel:
      (values["model-label"] as string | undefined) ??
      env.EVAL_BUILD_MODEL ??
      "the deployment's build role",
    judgeModel:
      (values["judge-model"] as string | undefined) || env.EVAL_JUDGE_MODEL?.trim() || model,
    grader: parseGrader(values.grader as string),
    params,
    publishMinutes: parsePositiveInt(values["publish-minutes"] as string, "--publish-minutes"),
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

function parseGrader(value: string): "jev" | "llm" {
  if (value === "jev" || value === "llm") return value;
  throw new Error("--grader is jev or llm");
}

/**
 * The Jev intent grader, through the judge's recorder (mode JUDGE_RECORDING, default auto) into
 * evals/judge/recordings/eval.automations.json. Null, with the reason, without a key in auto mode.
 */
function intentGrader(env: NodeJS.ProcessEnv): { judge: Judge; flush(): void } | { error: string } {
  const mode = recordingMode(env.JUDGE_RECORDING);
  const route = judgeRoute({
    TYPESAFE_API_KEY: mode === "replay" ? "replay-only" : env.TYPESAFE_API_KEY,
  });
  if (!route.ready) {
    return {
      error:
        "The intent grader is Jev and needs TYPESAFE_API_KEY (environment or .env.evals); pass " +
        "--grader llm for the LLM summary judge instead.",
    };
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const file = new RecordingFile(join(here, "../judge/recordings/eval.automations.json"));
  let n = 0;
  const judge = jevJudge({
    route,
    timeoutMs: 15_000,
    retries: mode === "replay" ? 0 : 2,
    log: () => {},
    fetch: recordingFetch({ mode, file, spend: spend(1) }),
  });
  // Each grading call is its own recording, scoped by its order in the run.
  const scoped: Judge = {
    provider: judge.provider,
    ask(request) {
      n += 1;
      return withRun(1, `grade-${n}`, () => judge.ask(request));
    },
  };
  return { judge: scoped, flush: () => file.flush() };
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
  const selected = options.only ? cases.filter((c) => options.only?.includes(c.id)) : cases;

  // The LLM summary judge is the only model this process calls itself.
  let judgeModel: AutomationsHarnessDeps["judgeModel"];
  let provider: string | null = null;
  if (options.grader === "llm") {
    const credentials = checkCredentials(process.env);
    if ("code" in credentials) {
      console.error(`--grader llm: ${credentials.message}`);
      return credentials.code;
    }
    provider = credentials.provider.label;
    judgeModel = {
      client: chatCompletionsModel(credentials.provider, {
        onRetry: ({ attempt, delayMs, reason }) =>
          console.error(
            `judge request failed (${reason}); retry ${attempt} in ${Math.round(delayMs / 1000)} s`,
          ),
      }),
      id: options.judgeModel,
    };
  }

  try {
    await fetch(new URL("/api/health", options.baseUrl));
  } catch {
    console.error(
      `Cannot reach ${options.baseUrl}. Start the app with \`pnpm dev\`, or pass --base-url.`,
    );
    return 1;
  }

  const cookie = await signIn(options.baseUrl, options.user);
  // Fail fast, before the builder spends tokens, when the user cannot use Build.
  const refused = await preflight(options.baseUrl, cookie);
  if (refused) {
    console.error(
      `${options.user.email} cannot use Build (${refused}). The builder is for admins ` +
        "(extensions:manage); pass --email/--password (or EVAL_ADMIN_EMAIL/EVAL_ADMIN_PASSWORD) " +
        "of an admin. No report was written.",
    );
    return 1;
  }

  const grader = options.grader === "jev" ? intentGrader(process.env) : null;
  if (grader && "error" in grader) {
    console.error(grader.error);
    return 1;
  }

  const deps: AutomationsHarnessDeps = {
    openSession: async (clientName: string) =>
      openMcpSession(
        options.baseUrl,
        await authorize(options.baseUrl, cookie, clientName, SCOPES),
        clientName,
      ),
    build: (text) => runViaBuilder({ baseUrl: options.baseUrl, cookie }, [text]),
    ...(judgeModel ? { judgeModel } : {}),
    ...(grader ? { intentJudge: grader.judge } : {}),
    params: options.params,
    userEmail: options.user.email,
    // The runner waits for the publish up front; grading then only re-checks briefly.
    installTimeoutMs: 15_000,
    log: (line) => console.error(line),
    isFatal: isFatalModelError,
  };

  const startedAt = new Date().toISOString();
  const results = await runEval(selected, deps, async (authored, run) => {
    const built = authored.filter((a) => a.built);
    if (built.length === 0) return;
    const build = new URL("/build", options.baseUrl).href;
    console.error(
      `\nACTION NEEDED: the run is paused until a person publishes the draft with these ` +
        `${built.length} change(s).\nSign in to ${build} as an admin, undo any change whose ` +
        "check failed (Publish waits until every change passes), and publish. Publishing is a " +
        "person's (ADR 1090), so nothing publishes it for you.\n" +
        `Waiting up to ${options.publishMinutes} min (--publish-minutes); cases still not ` +
        "installed then fail as `install`.\n" +
        built
          .map((a) => `  ${a.built?.extensionId}${a.built?.words ? `: ${a.built.words}` : ""}`)
          .join("\n"),
    );
    const pending = await waitForInstalls(
      authored,
      run,
      deps,
      options.publishMinutes * 60_000,
      (still) => process.stderr.write(`\rwaiting for ${still.length} install(s)…   `),
    );
    console.error(pending.length ? `\nnot installed: ${pending.join(", ")}` : "\nall installed");
  });
  grader?.flush();
  for (const r of results) {
    console.error(
      `${r.id}: ${r.passed ? "pass" : `FAIL: ${r.failures.map((f) => f.message).join("; ")}`}`,
    );
  }
  const report: AutomationsReport = {
    startedAt,
    finishedAt: new Date().toISOString(),
    model: options.modelLabel,
    judgeModel:
      options.grader === "jev"
        ? "jev-1.14.0 (intent grader)"
        : `${options.judgeModel}${provider ? ` (${provider})` : ""}`,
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
