// The checks sandbox, from the runner (stage 87 step 4, ADR 1092): reads each extension's files at
// its commit from the workspace and sends them to cos-checks, which runs `cos ext test` and the
// screen lint in a container with no network. Extension code is still compiled and run here, under
// Worker Loader (ADR 0043); only what needs Node runs there.
//
// Where it is sent:
// - CHECKS_SANDBOX, a service binding to cos-checks, on a deployment with Containers. A sandbox
//   that is bound and does not answer is `broken`: the checks fail, and Publish waits.
// - COS_CHECKS_URL, development only: the same server run by `pnpm --filter @composable-os/checks
//   dev` on the developer's machine. One that does not answer is `not_run`.
// - Neither: `not_run`. The checks are the dry run and the extension check, and the publish
//   dialog says the tests did not run.
import type { SandboxCheckResult, SandboxIssue, SandboxRun } from "@composable-os/core";

/** How long a run may take: each extension's tests have three minutes in the container. */
const RUN_TIMEOUT_MS = 10 * 60_000;

/** What the runner's environment may hold for the sandbox. */
export interface ChecksEnv {
  CHECKS_SANDBOX?: Fetcher;
  COS_CHECKS_URL?: string;
}

const NOT_SET_UP =
  "This deployment has no checks sandbox (it needs Containers), so the extension tests and the screen rules did not run.";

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

/**
 * Runs the checks on `extensions` at their commits. `files` reads an extension's files at a
 * commit (the workspace's).
 */
export async function runChecks(
  env: ChecksEnv,
  extensions: readonly { id: string; commit: string }[],
  files: (id: string, commit: string) => Promise<Record<string, string>>,
): Promise<SandboxRun> {
  const bound = env.CHECKS_SANDBOX;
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
  const body = JSON.stringify({
    extensions: await Promise.all(
      extensions.map(async ({ id, commit }) => ({ id, files: await files(id, commit) })),
    ),
  });
  const init: RequestInit = {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
  };
  const fail = (reason: string): SandboxRun =>
    bound
      ? { state: "broken", reason: `The checks sandbox did not answer: ${reason}` }
      : {
          state: "not_run",
          reason: `The local checks server at ${devUrl} did not answer (${reason}): start it with pnpm --filter @composable-os/checks dev.`,
        };
  let response: Response;
  try {
    response = bound
      ? await bound.fetch("https://cos-checks/run", init)
      : await fetch(new URL("/run", devUrl), init);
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
  return readAnswer(parsed) ?? fail("its answer was not a checks answer");
}
