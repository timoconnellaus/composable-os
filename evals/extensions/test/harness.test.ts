// runPrompt end to end with a scripted builder turn (the tool calls Build streams back) and a fake
// grader: the recorded build.extension change is found, its commit checked, and the prompt's
// expectations held to the manifest.
import type { AgentRun, RecordedCall } from "@composable-os/evals-mcp/lib/agent.ts";
import { describe, expect, it } from "vitest";
import { type CheckResult, type ExtensionsHarnessDeps, runPrompt } from "../lib/harness.ts";
import type { Manifest } from "../lib/manifest.ts";
import { prompts } from "../prompts.ts";

const renewal = prompts.find((p) => p.id === "renewal-date");
if (!renewal) throw new Error("renewal-date prompt missing");

const ID = "renewalvarodin";

const good: Manifest = {
  id: ID,
  fields: { organisation: { renewalDate: { type: "date", label: "Renewal date" } } },
};
const wrong: Manifest = {
  id: ID,
  fields: { organisation: { renewalNote: { type: "text", label: "Renewal" } } },
};

const ISSUE = {
  stage: "formula",
  code: "formula_unknown_field",
  path: "fields.organisation.x.expression",
  message: "Unknown field renewal",
};

let turn = 0;
const call = (name: string, input: Record<string, unknown>, result: unknown): RecordedCall => ({
  promptIndex: 0,
  turn: ++turn,
  name: "call_operation",
  input: { name, input },
  isError: false,
  resultText: JSON.stringify(result),
  result,
});
const write = (id = ID) =>
  call("extension.write", { id, files: {} }, { id, written: ["index.ts"] });
const checked = (issues: unknown[]) =>
  call("extension.check", { id: ID }, { ok: issues.length === 0, issues, manifest: null });
const built = (id = ID, commit = "c0ffee1") =>
  call(
    "build.extension",
    { id, words: "Renewal date on organisations" },
    { status: "recorded", commit, change: { id: "bch_1", words: "Renewal date on organisations" } },
  );
const failedBuild = () =>
  call("build.extension", { id: ID }, { status: "check_failed", issues: [ISSUE], commit: "bad1" });

function runOf(calls: RecordedCall[], extra: Partial<AgentRun> = {}): AgentRun {
  return {
    calls,
    replies: ["In the draft."],
    finalText: "In the draft.",
    stopReason: "done",
    turns: calls.length + 1,
    usage: { inputTokens: 0, outputTokens: 0 },
    ...extra,
  };
}

function deps(
  calls: RecordedCall[],
  manifest: Manifest | null = good,
  ok = true,
): { value: ExtensionsHarnessDeps; texts: string[]; checks: [string, string][] } {
  const texts: string[] = [];
  const checks: [string, string][] = [];
  return {
    texts,
    checks,
    value: {
      async build(text) {
        texts.push(text);
        return runOf(calls);
      },
      async check(id, commit): Promise<CheckResult> {
        checks.push([id, commit]);
        return { ok, issues: ok ? [] : [ISSUE], manifest: manifest ? { ...manifest, id } : null };
      },
      suffix: () => "Varodin",
    },
  };
}

describe("runPrompt through the builder", () => {
  it("passes when the builder fixes its issues and records the extension in the draft", async () => {
    const { value, texts, checks } = deps([
      write(),
      checked([ISSUE]),
      write(),
      checked([]),
      built(),
    ]);
    const result = await runPrompt(renewal, value);
    expect(result.failures).toEqual([]);
    expect(result.passed).toBe(true);
    expect(result.requestedId).toBe(ID);
    expect(result.extensionId).toBe(ID);
    expect(result.built).toMatchObject({ extensionId: ID, commit: "c0ffee1", change: "bch_1" });
    expect(result.counts).toEqual({ writes: 2, checks: 2, builds: 1, toolCalls: 5 });
    expect(result.issuesSeen).toEqual([
      expect.objectContaining({ ...ISSUE, tool: "call_operation" }),
    ]);
    // The message names the id; the grader checks the recorded commit.
    expect(texts[0]).toContain("`renewalvarodin`");
    expect(texts[0]).toContain("put it in the draft");
    expect(checks).toEqual([[ID, "c0ffee1"]]);
  });

  it("fails when the builder never records the extension", async () => {
    const { value, checks } = deps([write()]);
    const result = await runPrompt(renewal, value);
    expect(result.passed).toBe(false);
    expect(result.failures).toEqual([
      { kind: "build", message: "the builder never called build.extension" },
    ]);
    expect(checks).toEqual([]);
  });

  it("does not count a check_failed build, and records its issues", async () => {
    const { value } = deps([write(), failedBuild()]);
    const result = await runPrompt(renewal, value);
    expect(result.failures).toEqual([
      {
        kind: "build",
        message:
          "no build.extension came back recorded (1 attempt(s); the last came back check_failed)",
      },
    ]);
    expect(result.issuesSeen).toEqual([expect.objectContaining(ISSUE)]);
  });

  it("fails when the recorded commit does not pass the grader's check", async () => {
    const result = await runPrompt(renewal, deps([write(), built()], good, false).value);
    expect(result.failures[0]?.kind).toBe("check");
    expect(result.finalCheck?.ok).toBe(false);
  });

  it("fails on unmet expectations even when the change is recorded", async () => {
    const result = await runPrompt(renewal, deps([write(), built()], wrong).value);
    expect(result.failures).toEqual([
      {
        kind: "expectation",
        message: "no date field mentioning renewal on organisation (has: renewalNote: text)",
      },
    ]);
  });

  it("grades a different id, with a note", async () => {
    const result = await runPrompt(renewal, deps([write("renewals"), built("renewals")]).value);
    expect(result.passed).toBe(true);
    expect(result.extensionId).toBe("renewals");
    expect(result.notes).toEqual([`built extension renewals, not the requested ${ID}`]);
  });

  it("records a failed turn as a failure", async () => {
    const result = await runPrompt(renewal, {
      ...deps([]).value,
      build: async () => {
        throw new Error("Build answered HTTP 403");
      },
    });
    expect(result.failures).toEqual([{ kind: "error", message: "Build answered HTTP 403" }]);
  });
});
