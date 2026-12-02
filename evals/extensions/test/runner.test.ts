import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { PromptResult } from "../lib/harness.ts";
import { type ExtensionsReport, issueTable, renderMarkdown, writeReport } from "../lib/report.ts";
import { parseCli, SCOPES, TARGET } from "../runner.ts";

const runner = fileURLToPath(new URL("../runner.ts", import.meta.url));
const reportsDir = fileURLToPath(new URL("../reports", import.meta.url));

describe("runner CLI", () => {
  it("exits 1 with a clear message and writes no report when the deployment is not there", () => {
    const before = existsSync(reportsDir) ? readdirSync(reportsDir).length : 0;
    const result = spawnSync(process.execPath, [runner, "--base-url", "http://127.0.0.1:9"], {
      env: { ...process.env, EVAL_ENV_FILE: "/nonexistent/.env.evals" },
      encoding: "utf8",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Cannot reach http://127.0.0.1:9");
    expect(existsSync(reportsDir) ? readdirSync(reportsDir).length : 0).toBe(before);
  });

  it("parses options with defaults; the grader connects with the admin scope", () => {
    expect(parseCli([], {})).toEqual({
      baseUrl: "http://localhost:5173",
      only: null,
      modelLabel: "the deployment's build role",
      user: { email: "mcp-eval@example.com", password: "mcp-eval-correct-horse", name: "MCP Eval" },
    });
    const parsed = parseCli(["--only", "projects,vendors", "--model-label", "m"], {
      EVAL_ADMIN_EMAIL: "admin@example.com",
      MCP_EVAL_EMAIL: "member@example.com",
    });
    expect(parsed.only).toEqual(["projects", "vendors"]);
    expect(parsed.modelLabel).toBe("m");
    expect(parsed.user.email).toBe("admin@example.com");
    expect(() => parseCli(["--only", "nope"], {})).toThrow("Unknown task id(s): nope");
    expect(SCOPES).toEqual(["read", "write", "admin"]);
    expect(TARGET).toBe(8);
  });
});

function result(id: string, extra: Partial<PromptResult> = {}): PromptResult {
  return {
    id,
    title: `Prompt ${id}`,
    covers: ["formula"],
    requestedId: `${id}varodin`,
    extensionId: `${id}varodin`,
    request: "Add a thing.\n\nMake it an extension of our own.",
    passed: true,
    failures: [],
    notes: [],
    built: { extensionId: `${id}varodin`, turn: 4, commit: "abc123", words: "Renewal date" },
    finalCheck: { ok: true, issues: [] },
    issuesSeen: [],
    counts: { writes: 2, checks: 2, builds: 1, toolCalls: 5 },
    toolCalls: ["extension_write", "extension_check", "call_operation(build.extension)"],
    finalText: "In the draft | check it.",
    turns: 6,
    stopReason: "stop",
    durationMs: 2000,
    ...extra,
  };
}

const issue = (code: string, turn: number) => ({
  stage: "formula",
  code,
  path: "fields.organisation.x.expression",
  message: `bad ${code}`,
  turn,
  tool: "extension_check",
});

const report: ExtensionsReport = {
  startedAt: "2026-11-04T10:00:00.000Z",
  finishedAt: "2026-11-04T10:30:00.000Z",
  model: "@cf/test/model",
  baseUrl: "http://localhost:5173",
  target: 8,
  total: 3,
  passed: 1,
  results: [
    result("renewal", { issuesSeen: [issue("formula_type", 2), issue("formula_type", 4)] }),
    result("projects", {
      passed: false,
      failures: [{ kind: "expectation", message: "no currency field (budget) on object project" }],
      issuesSeen: [issue("formula_unknown_field", 3)],
    }),
    result("vendors", {
      passed: false,
      extensionId: null,
      built: null,
      finalCheck: null,
      failures: [{ kind: "build", message: "the builder never called build.extension" }],
    }),
  ],
};

describe("report", () => {
  it("tallies check issues by stage and code", () => {
    expect(issueTable(report.results)).toEqual([
      {
        stage: "formula",
        code: "formula_type",
        count: 2,
        prompts: ["renewal"],
        example: "bad formula_type",
      },
      {
        stage: "formula",
        code: "formula_unknown_field",
        count: 1,
        prompts: ["projects"],
        example: "bad formula_unknown_field",
      },
    ]);
  });

  it("renders the summary, the table and the failure analysis", () => {
    const md = renderMarkdown(report);
    expect(md).toContain("**1/3 passed (target ≥8: below)**");
    expect(md).toContain(
      "- Model: @cf/test/model (the deployment's `build` role, driven through Build)",
    );
    expect(md).toContain("| `renewal` | pass | `renewalvarodin` | 6 | 2 / 2 / 1 |  |");
    expect(md).toContain("| `vendors` | **fail** | none |");
    expect(md).toContain("- the builder recorded no change: 1 (`vendors`)");
    expect(md).toContain("- manifest lacks what was asked for: 1 (`projects`)");
    expect(md).toContain("- `projects`: no currency field (budget) on object project");
    expect(md).toContain("| `formula/formula_type` | 2 | renewal | bad formula_type |");
    expect(md).toContain(
      'Recorded `renewalvarodin` in the draft at step 4 (commit abc123): "Renewal date".',
    );
    expect(md).toContain("- **build**: the builder never called build.extension");
    expect(md).toContain("> In the draft | check it.");
  });

  it("writes timestamped JSON and Markdown files", () => {
    const dir = mkdtempSync(join(tmpdir(), "ext-eval-report-"));
    try {
      const paths = writeReport(join(dir, "reports"), report);
      expect(paths.markdown).toMatch(/2026-11-04T10-00-00-000Z\.md$/);
      expect(JSON.parse(readFileSync(paths.json, "utf8"))).toEqual(report);
      expect(readFileSync(paths.markdown, "utf8")).toBe(renderMarkdown(report));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
