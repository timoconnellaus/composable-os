// Running one authoring prompt through the builder (stage 87 step 3, ADR 1090): the prompt goes to
// the business's builder as one message (POST /api/build/turn, signed in as an admin); the builder
// writes and checks an extension until build.extension records it in the draft. Then the grader
// checks the recorded commit on its own MCP connection (extension_check, which stays on MCP: it
// changes nothing) and holds its manifest to the prompt's expectations.
import type { AgentRun, RecordedCall } from "@composable-os/evals-mcp/lib/agent.ts";
import { callLabel, callMatches } from "@composable-os/evals-mcp/lib/grading.ts";
import { makeSuffix } from "@composable-os/evals-mcp/lib/harness.ts";
import { type AuthoringPrompt, extensionIdFor, promptText } from "../prompts.ts";
import type { Manifest } from "./manifest.ts";

export interface CheckIssue {
  stage: string;
  code: string;
  path?: string;
  message: string;
  suggestion?: string;
}

export interface CheckResult {
  ok: boolean;
  issues: CheckIssue[];
  manifest: Manifest | null;
  plan?: { ddl?: string[]; changes?: unknown[] } | null;
}

/** A check issue the builder saw during its turn, from extension.check or build.extension. */
export interface SeenIssue extends CheckIssue {
  turn: number;
  tool: string;
}

/** The change build.extension recorded in the draft. */
export interface Built {
  extensionId: string;
  commit: string;
  change?: string;
  words?: string;
  turn: number;
}

export type FailureKind = "build" | "check" | "expectation" | "error";

export interface Failure {
  kind: FailureKind;
  message: string;
}

export interface PromptResult {
  id: string;
  title: string;
  covers: string[];
  /** The id the builder was asked to use. */
  requestedId: string;
  /** The id that was recorded and graded (null when nothing was recorded). */
  extensionId: string | null;
  request: string;
  passed: boolean;
  failures: Failure[];
  /** Not failures, but worth knowing (a different id). */
  notes: string[];
  built: Built | null;
  /** The grader's extension_check of the recorded commit. */
  finalCheck: { ok: boolean; issues: CheckIssue[] } | null;
  issuesSeen: SeenIssue[];
  counts: { writes: number; checks: number; builds: number; toolCalls: number };
  toolCalls: string[];
  finalText: string;
  turns: number;
  stopReason: string | null;
  durationMs: number;
}

export interface ExtensionsHarnessDeps {
  /** Sends the prompt to the business's builder as one message and records its turn. */
  build(text: string): Promise<AgentRun>;
  /** The grader: extension_check of a commit, on its own connection. */
  check(id: string, commit: string): Promise<CheckResult | { error: string }>;
  /** The run's word generator; its output, lower-cased, is appended to each extension id. */
  suffix?: () => string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The input of a call, whether curated or through call_operation. */
function inputOf(call: RecordedCall): Record<string, unknown> {
  if (call.name === "call_operation" && isRecord(call.input.input)) return call.input.input;
  return call.input;
}

const is = (call: RecordedCall, operation: string) => callMatches(`op:${operation}`, call);

function issuesOf(value: unknown): CheckIssue[] {
  if (!isRecord(value) || !Array.isArray(value.issues)) return [];
  return value.issues.filter(isRecord).map((i) => ({
    stage: String(i.stage ?? "?"),
    code: String(i.code ?? "?"),
    ...(i.path !== undefined ? { path: String(i.path) } : {}),
    message: String(i.message ?? ""),
    ...(i.suggestion !== undefined ? { suggestion: String(i.suggestion) } : {}),
  }));
}

/** Parses an extension_check result; null when it is not one. */
export function parseCheck(value: unknown): CheckResult | null {
  if (!isRecord(value) || typeof value.ok !== "boolean") return null;
  return {
    ok: value.ok,
    issues: issuesOf(value),
    manifest: isRecord(value.manifest) ? (value.manifest as Manifest) : null,
    plan: isRecord(value.plan) ? (value.plan as CheckResult["plan"]) : null,
  };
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

/** Every check issue the builder was shown: extension.check results and failed builds. */
export function issuesSeenIn(calls: RecordedCall[]): SeenIssue[] {
  return calls
    .filter((c) => is(c, "extension.check") || is(c, "build.extension"))
    .flatMap((c) => issuesOf(c.result).map((issue) => ({ ...issue, turn: c.turn, tool: c.name })));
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

export async function runPrompt(
  prompt: AuthoringPrompt,
  deps: ExtensionsHarnessDeps,
): Promise<PromptResult> {
  const started = Date.now();
  const requestedId = extensionIdFor(prompt, (deps.suffix ?? makeSuffix)());
  const request = promptText(prompt, requestedId);
  const failures: Failure[] = [];
  const notes: string[] = [];
  let run: AgentRun = {
    calls: [],
    replies: [],
    finalText: "",
    stopReason: null,
    turns: 0,
    usage: { inputTokens: 0, outputTokens: 0 },
  };
  let built: Built | null = null;
  let finalCheck: PromptResult["finalCheck"] = null;
  try {
    run = await deps.build(request);
    if (run.error) notes.push(run.error);
    const recorded = builtOf(run.calls);
    built = recorded.filter((b) => b.extensionId === requestedId).at(-1) ?? recorded.at(-1) ?? null;
    if (!built) {
      failures.push({ kind: "build", message: buildFailure(run.calls) });
    } else {
      if (built.extensionId !== requestedId) {
        notes.push(`built extension ${built.extensionId}, not the requested ${requestedId}`);
      }
      const check = await deps.check(built.extensionId, built.commit);
      if ("error" in check) {
        failures.push({
          kind: "check",
          message: `extension_check on ${built.extensionId} failed: ${check.error.slice(0, 300)}`,
        });
      } else {
        finalCheck = { ok: check.ok, issues: check.issues };
        if (!check.ok) {
          failures.push({
            kind: "check",
            message: `the recorded commit does not pass check: ${check.issues.map(describeIssue).join("; ") || "(no issues listed)"}`,
          });
        }
        if (check.manifest) {
          for (const message of prompt.expect(check.manifest)) {
            failures.push({ kind: "expectation", message });
          }
        } else {
          failures.push({ kind: "check", message: "extension_check returned no manifest" });
        }
      }
    }
  } catch (error) {
    failures.push({ kind: "error", message: (error as Error).message ?? String(error) });
  }
  const count = (operation: string) => run.calls.filter((c) => is(c, operation)).length;
  return {
    id: prompt.id,
    title: prompt.title,
    covers: prompt.covers,
    requestedId,
    extensionId: built?.extensionId ?? null,
    request,
    passed: failures.length === 0,
    failures,
    notes,
    built,
    finalCheck,
    issuesSeen: issuesSeenIn(run.calls),
    counts: {
      writes: count("extension.write"),
      checks: count("extension.check"),
      builds: count("build.extension"),
      toolCalls: run.calls.length,
    },
    toolCalls: run.calls.map(callLabel),
    finalText: run.finalText,
    turns: run.turns,
    stopReason: run.stopReason,
    durationMs: Date.now() - started,
  };
}
