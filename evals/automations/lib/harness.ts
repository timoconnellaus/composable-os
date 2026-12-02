// Running the automations eval in three phases, so the eval's own automations never fire on the
// records they are tested on, and so one person can publish every case in one sitting:
//
//   1. seed:   the grader creates each case's test record (before any automation exists);
//   2. author: per case, one message to the business's builder (stage 87 step 3, ADR 1090), which
//              writes and checks an extension with an automation and records it in the draft with
//              build.extension;
//   3. grade:  once a person has published the draft in Build (publishing is a person's, ADR 1090),
//              the grader checks the recorded commit, waits for the automation to be installed,
//              runs automation.test on the seeded record, reads the host summary with
//              automation.get, grades its intent, and disables the automation.

import type { Judge } from "@composable-os/core/judge";
import {
  type AgentRun,
  emptyRun,
  type ModelClient,
  type RecordedCall,
} from "@composable-os/evals-mcp/lib/agent.ts";
import { callLabel, callMatches } from "@composable-os/evals-mcp/lib/grading.ts";
import { makeSuffix, todayUtc } from "@composable-os/evals-mcp/lib/harness.ts";
import { type McpSession, parseResult } from "@composable-os/evals-mcp/lib/mcp.ts";
import {
  clockMark,
  describeError,
  type ModelParams,
  sleepNote,
} from "@composable-os/evals-mcp/lib/model.ts";
import type { AutomationManifest } from "@composable-os/sdk";
import { type AutomationCase, extensionIdFor, promptText } from "../prompts.ts";
import {
  type AutomationListing,
  automationsOf,
  CrmClient,
  type SeededRecord,
  seedRecord,
  userIdByEmail,
} from "./crm.ts";
import {
  gradeTest,
  type JudgeVerdict,
  judgeSummary,
  keywordFailures,
  outcomeOf,
  parseTestReport,
  type TestOutcome,
} from "./grading.ts";
import { gradeIntent, type IntentGrade, productLine } from "./intent.ts";

export interface CheckIssue {
  stage: string;
  code: string;
  path?: string;
  message: string;
}

export type FailureKind =
  | "seed"
  | "build"
  | "check"
  | "install"
  | "trigger"
  | "test"
  | "summary"
  | "error";

export interface Failure {
  kind: FailureKind;
  message: string;
}

/** The change build.extension recorded in the draft. */
export interface Built {
  extensionId: string;
  commit: string;
  change?: string;
  words?: string;
  turn: number;
}

/** One case after authoring (phase 2). */
export interface Authored {
  case: AutomationCase;
  requestedId: string;
  request: string;
  seeded: SeededRecord | null;
  built: Built | null;
  failures: Failure[];
  notes: string[];
  issuesSeen: (CheckIssue & { turn: number; tool: string })[];
  counts: { writes: number; checks: number; builds: number; toolCalls: number };
  toolCalls: string[];
  finalText: string;
  turns: number;
  stopReason: string | null;
  durationMs: number;
}

export interface CaseResult extends Omit<Authored, "case"> {
  id: string;
  title: string;
  covers: string[];
  extensionId: string | null;
  automationId: string | null;
  passed: boolean;
  check: { ok: boolean; issues: CheckIssue[] } | null;
  triggerType: string | null;
  test: TestOutcome | null;
  summary: string | null;
  judge: JudgeVerdict | null;
  /** The intent grader's verdict (Jev, stage 11), when it graded this case. */
  intent?: IntentGrade | null;
  /**
   * The product's own authoring.intent check, for comparison: the intent warnings of the grader's
   * extension_check of the recorded commit, given the case's request.
   */
  productIntent?: string | null;
}

export interface AutomationsHarnessDeps {
  /** Opens the grader's MCP connection (a new OAuth client with scopes read write admin). */
  openSession(clientName: string): Promise<McpSession>;
  /** Sends one message to the business's builder and records its turn. */
  build(text: string): Promise<AgentRun>;
  /** The LLM summary judge (`--grader llm`): its client and model. Unused with intentJudge. */
  judgeModel?: { client: ModelClient; id: string };
  /**
   * The intent grader (stage 11): when set, Jev asks the authoring.intent questions in place of
   * the LLM summary judge. A case it cannot answer is "could not be checked" and fails.
   */
  intentJudge?: Judge;
  params?: ModelParams;
  /** The eval user's email: seeded deals are theirs, and they are an admin. */
  userEmail: string;
  today?: string;
  /** The run's word generator; its output, lower-cased, is appended to each extension id. */
  suffix?: () => string;
  /** How long to wait for a published case's automation to appear. Default 30 minutes. */
  installTimeoutMs?: number;
  /** Poll interval while waiting. Default 5 s. */
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
  /** Errors that should stop the whole run (e.g. a rejected API token). */
  isFatal?: (error: unknown) => boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const is = (call: RecordedCall, operation: string) => callMatches(`op:${operation}`, call);

function inputOf(call: RecordedCall): Record<string, unknown> {
  if (call.name === "call_operation" && isRecord(call.input.input)) return call.input.input;
  return call.input;
}

function issuesOf(value: unknown): CheckIssue[] {
  if (!isRecord(value) || !Array.isArray(value.issues)) return [];
  return value.issues.filter(isRecord).map((i) => ({
    stage: String(i.stage ?? "?"),
    code: String(i.code ?? "?"),
    ...(i.path !== undefined ? { path: String(i.path) } : {}),
    message: String(i.message ?? ""),
  }));
}

/** Changes the builder recorded: build.extension calls that came back `recorded`. */
export function builtOf(calls: RecordedCall[]): Built[] {
  return calls
    .filter((c) => is(c, "build.extension") && !c.isError)
    .filter((c) => isRecord(c.result) && c.result.status === "recorded")
    .map((c) => {
      const result = c.result as Record<string, unknown>;
      const change = isRecord(result.change) ? result.change : {};
      return {
        extensionId: String(inputOf(c).id ?? ""),
        commit: String(result.commit ?? ""),
        turn: c.turn,
        ...(typeof change.id === "string" ? { change: change.id } : {}),
        ...(typeof change.words === "string" ? { words: change.words } : {}),
      };
    });
}

/** Why nothing was recorded, from the last build.extension call. */
function buildFailure(calls: RecordedCall[]): string {
  const attempts = calls.filter((c) => is(c, "build.extension"));
  const last = attempts.at(-1);
  if (!last) return "the builder never called build.extension";
  const status = isRecord(last.result) ? last.result.status : undefined;
  const detail = last.isError
    ? `it failed: ${last.resultText.slice(0, 300)}`
    : `the last came back ${String(status ?? "without a status")}`;
  return `no build.extension came back recorded (${attempts.length} attempt(s); ${detail})`;
}

const describeIssue = (i: CheckIssue) =>
  `${i.stage}/${i.code}${i.path ? ` at ${i.path}` : ""}: ${i.message}`;

export interface RunContext {
  grader: CrmClient;
  userId: string;
  today: string;
  slug: string;
}

/** Opens the grader's connection and resolves the eval user. */
export async function startRun(
  deps: AutomationsHarnessDeps,
): Promise<RunContext & { close(): Promise<void> }> {
  const session = await deps.openSession("Automations eval grader");
  const grader = new CrmClient(session);
  const userId = await userIdByEmail(grader, deps.userEmail);
  return {
    grader,
    userId,
    today: deps.today ?? todayUtc(),
    slug: (deps.suffix ?? makeSuffix)().toLowerCase(),
    close: () => session.close(),
  };
}

/** Phase 1: the case's test record (null when the case has none). */
export async function seedCase(
  c: AutomationCase,
  run: RunContext,
): Promise<{ seeded: SeededRecord | null; failure?: Failure }> {
  if (!c.seed) return { seeded: null };
  try {
    return {
      seeded: await seedRecord(run.grader, c.seed, {
        userId: run.userId,
        today: run.today,
        suffix: run.slug,
      }),
    };
  } catch (error) {
    return { seeded: null, failure: { kind: "seed", message: describeError(error) } };
  }
}

/** Phase 2: the builder writes and checks the extension and records it in the draft. */
export async function authorCase(
  c: AutomationCase,
  run: RunContext,
  seeded: SeededRecord | null,
  deps: AutomationsHarnessDeps,
): Promise<Authored> {
  const started = Date.now();
  const clock = clockMark();
  const requestedId = extensionIdFor(c, run.slug);
  const request = promptText(c, requestedId);
  const failures: Failure[] = [];
  const notes: string[] = [];
  let agentRun = emptyRun();
  let built: Built | null = null;
  try {
    agentRun = await deps.build(request);
    if (agentRun.error) notes.push(agentRun.error);
    const recorded = builtOf(agentRun.calls);
    built = recorded.filter((b) => b.extensionId === requestedId).at(-1) ?? recorded.at(-1) ?? null;
    if (!built) {
      failures.push({ kind: "build", message: buildFailure(agentRun.calls) });
    } else if (built.extensionId !== requestedId) {
      notes.push(`built extension ${built.extensionId}, not the requested ${requestedId}`);
    }
  } catch (error) {
    if (deps.isFatal?.(error)) throw error;
    failures.push({ kind: "error", message: `${describeError(error)}${sleepNote(clock)}` });
  }
  const count = (operation: string) => agentRun.calls.filter((call) => is(call, operation)).length;
  return {
    case: c,
    requestedId,
    request,
    seeded,
    built,
    failures,
    notes,
    issuesSeen: agentRun.calls
      .filter((call) => is(call, "extension.check") || is(call, "build.extension"))
      .flatMap((call) =>
        issuesOf(call.result).map((issue) => ({ ...issue, turn: call.turn, tool: call.name })),
      ),
    counts: {
      writes: count("extension.write"),
      checks: count("extension.check"),
      builds: count("build.extension"),
      toolCalls: agentRun.calls.length,
    },
    toolCalls: agentRun.calls.map(callLabel),
    finalText: agentRun.finalText,
    turns: agentRun.turns,
    stopReason: agentRun.stopReason,
    durationMs: Date.now() - started,
  };
}

/** Waits until the published extension's automation is installed; null on timeout. */
export async function waitForAutomation(
  run: RunContext,
  extensionId: string,
  deps: AutomationsHarnessDeps,
): Promise<AutomationListing | null> {
  const deadline = Date.now() + (deps.installTimeoutMs ?? 30 * 60_000);
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  for (;;) {
    const found = await automationsOf(run.grader, extensionId);
    if (found.length) return found[0] ?? null;
    if (Date.now() >= deadline) return null;
    await sleep(deps.pollMs ?? 5_000);
  }
}

/**
 * Waits until every recorded extension has an installed automation, or `timeoutMs` passes.
 * Returns the extension ids still not installed.
 */
export async function waitForInstalls(
  authored: Authored[],
  run: RunContext,
  deps: AutomationsHarnessDeps,
  timeoutMs: number,
  onPending?: (pending: string[]) => void,
): Promise<string[]> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const deadline = Date.now() + timeoutMs;
  let pending = authored.flatMap((a) => (a.built ? [a.built.extensionId] : []));
  for (;;) {
    const still: string[] = [];
    for (const id of pending) {
      if ((await automationsOf(run.grader, id)).length === 0) still.push(id);
    }
    pending = still;
    if (pending.length === 0 || Date.now() >= deadline) return pending;
    onPending?.(pending);
    await sleep(deps.pollMs ?? 5_000);
  }
}

/** Phase 3: grade an authored case after the draft was (or should have been) published. */
export async function gradeCase(
  authored: Authored,
  run: RunContext,
  deps: AutomationsHarnessDeps,
): Promise<CaseResult> {
  const { case: c, ...rest } = authored;
  const clock = clockMark();
  const failures = [...authored.failures];
  const notes = [...authored.notes];
  const extensionId = authored.built?.extensionId ?? null;
  let check: CaseResult["check"] = null;
  let automationId: string | null = null;
  let triggerType: string | null = null;
  let test: TestOutcome | null = null;
  let summary: string | null = null;
  let judge: JudgeVerdict | null = null;
  let intent: IntentGrade | null = null;
  let productIntent: string | null = null;
  const fail = (kind: FailureKind, message: string) => failures.push({ kind, message });

  if (extensionId && !failures.some((f) => f.kind === "seed")) {
    try {
      // 1. The recorded commit passes check. Given the request, the check also runs the
      // product's own authoring.intent questions (warnings only), shown beside the grader's.
      const answer = await run.grader.session.callTool("extension_check", {
        id: extensionId,
        commit: authored.built?.commit,
        request: c.request,
      });
      const parsed = parseResult(answer.text);
      if (answer.isError || !isRecord(parsed) || typeof parsed.ok !== "boolean") {
        fail("check", `extension_check on ${extensionId} failed: ${answer.text.slice(0, 300)}`);
      } else {
        const issues = issuesOf(parsed);
        check = { ok: parsed.ok, issues: issues.filter((i) => i.stage !== "intent") };
        productIntent = productLine(issues.filter((i) => i.stage === "intent"));
        if (!check.ok) {
          fail(
            "check",
            `the recorded commit does not pass check: ${check.issues.map(describeIssue).join("; ") || "(no issues listed)"}`,
          );
        }
      }

      // 2. Installed once published.
      const listing = await waitForAutomation(run, extensionId, deps);
      if (!listing) {
        fail(
          "install",
          `no automation of ${extensionId} was installed in time: publish the draft in Build`,
        );
      } else {
        automationId = listing.id;
        const detail = await run.grader.call<Record<string, unknown>>("automation.get", {
          id: automationId,
        });
        const spec = isRecord(detail.spec) ? detail.spec : {};
        const trigger = isRecord(spec.trigger) ? spec.trigger : {};
        triggerType =
          typeof trigger.type === "string" ? trigger.type : (listing.triggerType ?? null);
        if (!triggerType || !(c.triggers as string[]).includes(triggerType)) {
          fail(
            "trigger",
            `trigger type ${triggerType ?? "unknown"}; the request needs ${c.triggers.join(" or ")}`,
          );
        }
        summary =
          isRecord(detail.summary) && typeof detail.summary.text === "string"
            ? detail.summary.text
            : null;

        // 3. Test mode on the seeded record.
        const tested = await run.grader.call("automation.test", {
          id: automationId,
          ...(authored.seeded ? { record: authored.seeded } : {}),
        });
        const report = parseTestReport(tested);
        if (!report) {
          fail(
            "test",
            `automation.test returned no report: ${JSON.stringify(tested).slice(0, 300)}`,
          );
        } else {
          test = outcomeOf(report);
          for (const message of gradeTest(c, report, run.userId)) fail("test", message);
        }

        // 4. The host summary states the intent.
        if (!summary) {
          fail("summary", "automation.get returned no summary text");
        } else {
          for (const message of keywordFailures(c, summary)) fail("summary", message);
          // The intent grader (Jev) replaces the LLM judge when there is one (stage 11).
          if (deps.intentJudge) {
            intent = await gradeIntent(deps.intentJudge, c, spec as unknown as AutomationManifest);
            judge = { pass: intent.pass, reason: intent.reason };
            if (intent.status === "unchecked") fail("error", `the intent grader: ${intent.reason}`);
            else if (!intent.pass) fail("summary", `the intent grader: ${intent.reason}`);
          } else if (!deps.judgeModel) {
            fail("error", "no intent grader and no summary judge model");
          } else {
            // A judge that cannot be reached is a harness error, not a verdict; grading goes on.
            const judgeClock = clockMark();
            try {
              judge = await judgeSummary(
                deps.judgeModel.client,
                deps.judgeModel.id,
                c,
                summary,
                deps.params,
              );
              if (!judge.pass) fail("summary", `the judge: ${judge.reason}`);
            } catch (error) {
              if (deps.isFatal?.(error)) throw error;
              fail("error", `the judge failed: ${describeError(error)}${sleepNote(judgeClock)}`);
            }
          }
        }

        // Leave nothing running in the deployment.
        await run.grader
          .call("automation.disable", { id: automationId }, { write: true })
          .catch((error: unknown) =>
            notes.push(`could not disable ${automationId}: ${describeError(error)}`),
          );
      }
    } catch (error) {
      if (deps.isFatal?.(error)) throw error;
      fail("error", `${describeError(error)}${sleepNote(clock)}`);
    }
  }
  return {
    ...rest,
    id: c.id,
    title: c.title,
    covers: c.covers,
    extensionId,
    automationId,
    failures,
    notes,
    passed: failures.length === 0,
    check,
    triggerType,
    test,
    summary,
    judge,
    productIntent,
    ...(deps.intentJudge ? { intent } : {}),
  };
}

/**
 * The whole eval: seed every case, author every case, call `awaitPublish` with what the builder
 * recorded (the runner asks the operator to publish the draft), then grade every case.
 */
export async function runEval(
  selected: AutomationCase[],
  deps: AutomationsHarnessDeps,
  awaitPublish: (authored: Authored[], run: RunContext) => Promise<void> = async () => {},
): Promise<CaseResult[]> {
  const run = await startRun(deps);
  try {
    const seeds = [];
    for (const c of selected) seeds.push(await seedCase(c, run));
    const authored: Authored[] = [];
    for (const [i, c] of selected.entries()) {
      const seed = seeds[i] ?? { seeded: null };
      deps.log?.(`author ${c.id}`);
      const result = await authorCase(c, run, seed.seeded, deps);
      if (seed.failure) result.failures.unshift(seed.failure);
      authored.push(result);
    }
    await awaitPublish(authored, run);
    const results: CaseResult[] = [];
    for (const a of authored) {
      deps.log?.(`grade ${a.case.id}`);
      results.push(await gradeCase(a, run, deps));
    }
    return results;
  } finally {
    await run.close().catch(() => {});
  }
}
