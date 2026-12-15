// The builder's checks, from the runner (stage 87 step 4, ADR 1092; stage 69 step 8, ADR 1310
// decision 26): reads each extension's files at its commit from the workspace and has them
// checked (`cos ext test` and the screen lint) where nothing can reach out. The names of the tools
// and automations its tests must mention are taken from the manifest evaluated in the sandbox and
// sent with the files.
//
// Where they are checked:
// - CHECKS, the fleet's checks function (a Lambda function built from the checks image, one
//   invocation per run), which reads the run through this process's door and answers there
//   (@composable-os/sandbox's `checksFunction`). One that is bound and does not answer is
//   `broken`: the checks fail, and Publish waits. One that gives up at its deadline answers as the
//   checks do when a test never ends.
// - COS_CHECKS_URL, development only: the same checks as a server run by `pnpm --filter
//   @composable-os/checks dev` on the developer's machine. One that does not answer is `not_run`.
// - Neither: `not_run`. The checks are the dry run and the extension check, and the publish
//   dialog says the tests did not run.
import type {
  EvaluateResult,
  SandboxCheckResult,
  SandboxIssue,
  SandboxRun,
} from "@composable-os/core";
import type { ChecksPort } from "@composable-os/sandbox";

/**
 * How long the development server may take: five minutes for the checks (their deadline, apps/checks
 * supervise.ts), after at most one run before it. Past it the request is cancelled and the server
 * kills the run.
 */
const DEV_TIMEOUT_MS = 10 * 60_000;

/** The most extensions one run checks (MAX_EXTENSIONS in apps/checks). */
export const MAX_SANDBOX_EXTENSIONS = 10;

/** What the runner's environment may hold for the checks. */
export interface ChecksEnv {
  CHECKS?: ChecksPort;
  COS_CHECKS_URL?: string;
}

const NOT_SET_UP =
  "This deployment has no checks function, so the extension tests and the screen rules did not run.";

function isIssue(value: unknown): value is SandboxIssue {
  const v = value as SandboxIssue | null;
  return (
    !!v &&
    typeof v.extension === "string" &&
    (v.check === "tests" || v.check === "screens") &&
    typeof v.message === "string"
  );
}

function checkResult(value: unknown): SandboxCheckResult | null {
  const v = value as { ok?: unknown; issues?: unknown } | null;
  if (!v || typeof v.ok !== "boolean" || !Array.isArray(v.issues)) return null;
  const issues = v.issues.filter(isIssue).map((i) => ({
    extension: i.extension,
    check: i.check,
    ...(typeof i.file === "string" ? { file: i.file } : {}),
    ...(typeof i.line === "number" ? { line: i.line } : {}),
    message: i.message.slice(0, 1000),
  }));
  return { ok: v.ok && issues.length === 0, issues };
}

/** The sandbox's answer, read strictly: anything else is a sandbox that did not answer. */
export function readAnswer(body: unknown): SandboxRun | null {
  const v = body as { tests?: unknown; screens?: unknown; ms?: unknown } | null;
  const tests = checkResult(v?.tests);
  const screens = checkResult(v?.screens);
  if (!tests || !screens) return null;
  return { state: "ran", tests, screens, ms: typeof v?.ms === "number" ? v.ms : 0 };
}

/** The names a manifest's tools and automations have (what the tests must mention). */
function declares(manifest: unknown): { tools: string[]; automations: string[] } {
  const m = (manifest ?? {}) as { tools?: unknown; automations?: unknown };
  const keys = (value: unknown) =>
    value && typeof value === "object" ? Object.keys(value as object) : [];
  return { tools: keys(m.tools), automations: keys(m.automations) };
}

/** Where the runner reads an extension at a commit: its files, and its evaluated manifest. */
export interface ChecksSource {
  files(id: string, commit: string): Promise<Record<string, string>>;
  evaluate(input: { id: string; commit: string }): Promise<EvaluateResult>;
}

/** Runs the checks on `extensions` at their commits, read from `source` (the workspace's). */
export async function runChecks(
  env: ChecksEnv,
  extensions: readonly { id: string; commit: string }[],
  source: ChecksSource,
): Promise<SandboxRun> {
  const bound = env.CHECKS;
  const devUrl = env.COS_CHECKS_URL?.trim();
  if (!bound && !devUrl) return { state: "not_run", reason: NOT_SET_UP };
  if (!extensions.length) {
    return {
      state: "ran",
      tests: { ok: true, issues: [] },
      screens: { ok: true, issues: [] },
      ms: 0,
    };
  }
  if (extensions.length > MAX_SANDBOX_EXTENSIONS) {
    return {
      state: "broken",
      reason: `The checks sandbox checks at most ${MAX_SANDBOX_EXTENSIONS} extensions at once; this draft has ${extensions.length}.`,
    };
  }
  const sent = [];
  for (const { id, commit } of extensions) {
    const evaluated = await source.evaluate({ id, commit });
    if (!evaluated.ok) {
      const issue = evaluated.issues[0]?.message ?? "it does not evaluate";
      return {
        state: "ran",
        tests: {
          ok: false,
          issues: [
            { extension: id, check: "tests", message: `The extension does not evaluate: ${issue}` },
          ],
        },
        screens: { ok: true, issues: [] },
        ms: 0,
      };
    }
    sent.push({
      id,
      files: await source.files(id, commit),
      declares: declares(evaluated.manifest),
    });
  }
  const began = Date.now();
  if (bound) {
    const outcome = await bound.run({ extensions: sent });
    if (outcome.state === "timed_out") {
      return {
        state: "ran",
        tests: {
          ok: false,
          issues: [
            {
              extension: sent[0]?.id ?? "",
              check: "tests",
              message: `The checks took longer than ${Math.round(outcome.deadlineMs / 1000)} s and were stopped: a test or the code it runs may never finish`,
            },
          ],
        },
        screens: { ok: true, issues: [] },
        ms: Date.now() - began,
      };
    }
    if (outcome.state === "failed") {
      return { state: "broken", reason: `The checks function did not answer: ${outcome.reason}` };
    }
    const run = readAnswer(outcome.answer);
    if (!run) {
      const said = (outcome.answer as { error?: unknown } | null)?.error;
      return {
        state: "broken",
        reason: `The checks function did not answer: ${typeof said === "string" ? said.slice(0, 300) : "its answer was not a checks answer"}`,
      };
    }
    console.log(timingLine(extensions.length, run, began));
    return run;
  }
  const fail = (reason: string): SandboxRun => ({
    state: "not_run",
    reason: `The local checks server at ${devUrl} did not answer (${reason}): start it with pnpm --filter @composable-os/checks dev.`,
  });
  let response: Response;
  try {
    response = await fetch(new URL("/run", devUrl), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ extensions: sent }),
      signal: AbortSignal.timeout(DEV_TIMEOUT_MS),
    });
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
  const text = await response.text();
  if (!response.ok) return fail(`${response.status} ${text.slice(0, 300)}`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail("its answer was not JSON");
  }
  const run = readAnswer(parsed);
  if (!run) return fail("its answer was not a checks answer");
  console.log(timingLine(extensions.length, run, began));
  return run;
}

/**
 * The run's times, in the runner's log: the checks' own time in the function and the whole, as
 * the builder waited for it. The difference is the function's start (a cold start every run) and
 * the trips through the door; the function's own log has its numbers.
 */
export function timingLine(count: number, run: SandboxRun, began: number): string {
  const checks = run.state === "ran" ? `checks ${run.ms} ms` : "checks n/a";
  return `checks: ${count} extension(s), ${checks}, total ${Date.now() - began} ms`;
}
