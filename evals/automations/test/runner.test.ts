// The CLI (an unreachable deployment → exit 1, nothing written; the LLM judge without credentials
// → exit 2; option parsing) and the report writer.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_MODEL } from "@composable-os/evals-mcp/lib/model.ts";
import { describe, expect, it } from "vitest";
import type { CaseResult } from "../lib/harness.ts";
import { type AutomationsReport, renderMarkdown, writeReport } from "../lib/report.ts";
import { parseCli, SCOPES, TARGET } from "../runner.ts";

const runner = fileURLToPath(new URL("../runner.ts", import.meta.url));
const reportsDir = fileURLToPath(new URL("../reports", import.meta.url));

function run(args: string[]) {
  const {
    AWS_ACCESS_KEY_ID: _a,
    AWS_SECRET_ACCESS_KEY: _s,
    AWS_SESSION_TOKEN: _t,
    COS_AWS_CREDENTIALS_FILE: _f,
    AI_BEDROCK: _r,
    EVAL_BASE_URL: _b,
    EVAL_API_KEY: _k,
    ...env
  } = process.env;
  return spawnSync(
    process.execPath,
    ["--experimental-transform-types", "--no-warnings", runner, ...args],
    {
      env: { ...env, EVAL_ENV_FILE: "/nonexistent/.env.evals" },
      encoding: "utf8",
    },
  );
}

describe("runner CLI", () => {
  it("exits 1 with a clear message and writes no report when the deployment is not there", () => {
    const before = existsSync(reportsDir) ? readdirSync(reportsDir).length : 0;
    const result = run(["--base-url", "http://127.0.0.1:9"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Cannot reach http://127.0.0.1:9");
    expect(existsSync(reportsDir) ? readdirSync(reportsDir).length : 0).toBe(before);
  });

  it("needs model credentials only for the LLM summary judge", () => {
    const result = run(["--base-url", "http://127.0.0.1:9", "--grader", "llm"]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("--grader llm: No model credentials");
  });

  it("parses options with defaults", () => {
    expect(parseCli([], {})).toEqual({
      baseUrl: "http://localhost:5173",
      only: null,
      modelLabel: "the deployment's build role",
      judgeModel: DEFAULT_MODEL,
      grader: "jev",
      params: {},
      publishMinutes: 30,
      user: { email: "mcp-eval@example.com", password: "mcp-eval-correct-horse", name: "MCP Eval" },
    });
    const parsed = parseCli(
      ["--only", "weekly-digest,big-deal-alert", "--publish-minutes", "5", "--model", "m"],
      { EVAL_ADMIN_EMAIL: "admin@example.com", EVAL_BUILD_MODEL: "deepseek" },
    );
    expect(parsed.only).toEqual(["weekly-digest", "big-deal-alert"]);
    expect(parsed.publishMinutes).toBe(5);
    expect(parsed.modelLabel).toBe("deepseek");
    expect(parsed.judgeModel).toBe("m");
    expect(parsed.user.email).toBe("admin@example.com");
    const judged = parseCli(["--model", "m"], { EVAL_JUDGE_MODEL: "j", EVAL_THINKING: "off" });
    expect(judged.judgeModel).toBe("j");
    expect(judged.params.thinking).toBe("off");
    expect(parseCli(["--judge-model", "k"], { EVAL_JUDGE_MODEL: "j" }).judgeModel).toBe("k");
    expect(() => parseCli(["--thinking", "maybe"], {})).toThrow("must be on or off");
    expect(() => parseCli(["--only", "nope"], {})).toThrow("Unknown task id(s): nope");
    expect(SCOPES).toEqual(["read", "write", "admin"]);
    expect(TARGET).toBe(8);
  });
});

function result(id: string, extra: Partial<CaseResult> = {}): CaseResult {
  return {
    id,
    title: `Case ${id}`,
    covers: ["schedule"],
    requestedId: `${id}x`,
    request: "Automate this: something",
    seeded: { object: "deals.deal", id: "rec_1" },
    built: { extensionId: `${id}x`, commit: "abc123", words: "Weekly digest", turn: 3 },
    extensionId: `${id}x`,
    automationId: `${id}x.auto`,
    passed: true,
    failures: [],
    notes: [],
    issuesSeen: [],
    counts: { writes: 1, checks: 1, builds: 1, toolCalls: 3 },
    toolCalls: [
      "call_operation(extension.write)",
      "extension_check",
      "call_operation(build.extension)",
    ],
    finalText: "Done",
    turns: 4,
    stopReason: "stop",
    durationMs: 1200,
    check: { ok: true, issues: [] },
    triggerType: "schedule",
    test: { matched: true, writes: { task: 2 }, notifications: 1, waits: 1 },
    summary: "Every Monday at 9:00 it notifies the admins.",
    judge: { pass: true, reason: "matches" },
    ...extra,
  };
}

describe("report", () => {
  const report: AutomationsReport = {
    startedAt: "2026-11-05T10:00:00.000Z",
    finishedAt: "2026-11-05T10:30:00.000Z",
    model: "deepseek-v4",
    judgeModel: "jev-1.14.0 (intent grader)",
    baseUrl: "http://localhost:5173",
    target: 8,
    total: 2,
    passed: 1,
    results: [
      result("a"),
      result("b", {
        passed: false,
        failures: [
          { kind: "test", message: "expected 1 wait(s), the test run had 0" },
          { kind: "summary", message: "the judge: no wait" },
        ],
        judge: { pass: false, reason: "no wait" },
      }),
    ],
  };

  it("renders a summary table, failure analysis and details", () => {
    const md = renderMarkdown(report);
    expect(md).toContain("**1/2 passed (target ≥8: below)**");
    expect(md).toContain(
      "- Model: deepseek-v4 (the deployment's `build` role, driven through Build)",
    );
    expect(md).toContain('Recorded `ax` in the draft at step 3 (commit abc123): "Weekly digest".');
    expect(md).toContain("4 builder steps, 3 tool calls (write 1, check 1, build 1)");
    expect(md).toContain(
      "| `a` | pass | `ax.auto` | schedule | matched; writes task ×2; notify 1; waits 1 | pass |  |",
    );
    expect(md).toContain("- test-mode output differs from what was asked: 1 (`b`)");
    expect(md).toContain("- host summary does not state the intent: 1 (`b`)");
    expect(md).toContain("Host summary: “Every Monday at 9:00 it notifies the admins.”");
    expect(md).toContain("Judge: fail: no wait");
  });

  it("writes JSON and Markdown named by the start time", () => {
    const dir = mkdtempSync(join(tmpdir(), "automations-eval-"));
    try {
      const paths = writeReport(dir, report);
      expect(paths.json).toBe(join(dir, "2026-11-05T10-00-00-000Z.json"));
      expect(JSON.parse(readFileSync(paths.json, "utf8")).passed).toBe(1);
      expect(readFileSync(paths.markdown, "utf8")).toMatch(/^# Automations eval report/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
