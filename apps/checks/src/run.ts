// The checks the sandbox runs (stage 87 step 4, ADR 1092): for each extension sent, `cos ext test`
// (every tool and automation named in a test file, then its Vitest tests in workerd) and the
// screen lint (the shared parts, the block lint, the display lint). Node only: this runs inside
// the checks container, on the platform's own checkout, with no network.
//
// Each extension's files are written to a folder of their own under `work/` in this package, so
// the platform's checkout is found above it (`findPlatform`) and the test toolchain (vitest, the
// Workers pool, the SDK and its test host) resolves from this package's node_modules. The folder
// is removed when its checks end. The extension's own vitest config, if it sent one, is replaced
// by the platform's: its tests run the way a pack's do.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, normalize, relative, sep } from "node:path";
import type { SandboxCheckResult, SandboxIssue } from "@composable-os/core";
import { untested } from "@composable-os/extension-check/test";
import { PACKAGE_DIR } from "./run-paths.ts";
import { screenIssues } from "./screens.ts";

/** How long one extension's tests may take before they are stopped and fail. */
export const TEST_TIMEOUT_MS = 180_000;

/** At most this many issues are kept from one check of one extension. */
const MAX_ISSUES = 30;

const EXTENSION_ID = /^[a-z][a-z0-9]{1,29}$/;

/** The vitest config every extension's tests run under: a pack's (packs/deals/vitest.config.ts). */
const VITEST_CONFIG = `import { defineWorkersTestConfig } from "@composable-os/config/vitest";

export default defineWorkersTestConfig({
  workers: {
    miniflare: { compatibilityDate: "2026-10-01", compatibilityFlags: ["nodejs_compat"] },
  },
  include: ["**/*.test.ts"],
});
`;

/** One extension to check: its id and its files, by path from its folder. */
export interface SandboxExtension {
  id: string;
  files: Record<string, string>;
}

export interface ChecksAnswer {
  tests: SandboxCheckResult;
  screens: SandboxCheckResult;
  ms: number;
}

/** Why a request is refused before anything runs: null when it is well formed. */
export function badRequest(body: unknown): string | null {
  const extensions = (body as { extensions?: unknown } | null)?.extensions;
  if (!Array.isArray(extensions) || !extensions.length) return "extensions: a list of one or more";
  for (const ext of extensions as { id?: unknown; files?: unknown }[]) {
    if (typeof ext?.id !== "string" || !EXTENSION_ID.test(ext.id)) return "an extension's id";
    if (!ext.files || typeof ext.files !== "object") return `${ext.id}: files`;
    for (const [path, text] of Object.entries(ext.files as Record<string, unknown>)) {
      if (typeof text !== "string" || !safePath(path)) return `${ext.id}: the file ${path}`;
    }
  }
  return null;
}

function safePath(path: string): boolean {
  if (!path || path.startsWith("/") || path.includes("\\") || path.includes("\0")) return false;
  const parts = path.split("/");
  return parts.every((p) => p && p !== "." && p !== ".." && p !== "node_modules");
}

/** Writes `files` into a new folder under `work/`; returns it. */
function writeExtension(ext: SandboxExtension, workRoot: string): string {
  const dir = join(workRoot, randomUUID(), ext.id);
  for (const [path, text] of Object.entries(ext.files)) {
    const target = normalize(join(dir, path));
    if (!target.startsWith(dir + sep)) throw new Error(`Invalid file path ${path}`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  writeFileSync(join(dir, "vitest.config.ts"), VITEST_CONFIG);
  return dir;
}

/** The checks of every extension, in order: the tests, then the screen lint. */
export async function runChecks(
  extensions: readonly SandboxExtension[],
  options: { workRoot?: string; timeoutMs?: number } = {},
): Promise<ChecksAnswer> {
  const started = Date.now();
  const workRoot = options.workRoot ?? join(PACKAGE_DIR, "work");
  const tests: SandboxIssue[] = [];
  const screens: SandboxIssue[] = [];
  for (const ext of extensions) {
    const dir = writeExtension(ext, workRoot);
    try {
      tests.push(
        ...(await testIssues(ext.id, dir, options.timeoutMs ?? TEST_TIMEOUT_MS)).slice(
          0,
          MAX_ISSUES,
        ),
      );
      screens.push(...(await screenIssues(ext.id, dir)).slice(0, MAX_ISSUES));
    } finally {
      rmSync(dirname(dir), { recursive: true, force: true });
    }
  }
  return {
    tests: { ok: tests.length === 0, issues: tests },
    screens: { ok: screens.length === 0, issues: screens },
    ms: Date.now() - started,
  };
}

/** `cos ext test`: the names no test mentions, then the tests themselves. */
async function testIssues(id: string, dir: string, timeoutMs: number): Promise<SandboxIssue[]> {
  const issue = (message: string, file?: string): SandboxIssue => ({
    extension: id,
    check: "tests",
    ...(file ? { file } : {}),
    message,
  });
  let missing: string[];
  try {
    missing = await untested(dir);
  } catch (error) {
    return [issue(error instanceof Error ? error.message : String(error))];
  }
  const out = missing.map((name) =>
    issue(
      `The ${name} is named in no test: add a test for it (index.test.ts, with createTestHost from "@composable-os/sdk/testing")`,
    ),
  );
  out.push(...(await vitestIssues(id, dir, timeoutMs)));
  return out;
}

interface VitestReport {
  numTotalTests?: number;
  testResults?: {
    name: string;
    status: string;
    message?: string;
    assertionResults?: { fullName: string; status: string; failureMessages?: string[] }[];
  }[];
}

/** The first line of a failure, without the colour codes vitest may add. */
function firstLine(text: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: strips ANSI colour codes.
  const plain = text.replace(/\u001b\[[0-9;]*m/g, "");
  return (plain.split("\n").find((l) => l.trim()) ?? plain).trim().slice(0, 400);
}

/** The first line of the output that names an error, if any. */
function errorLine(output: string): string | null {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: strips ANSI colour codes.
  const plain = output.replace(/\u001b\[[0-9;]*m/g, "");
  const line = plain.split("\n").find((l) => /\b\w*Error\b|ERR_/.test(l));
  return line ? line.trim().slice(0, 400) : null;
}

/** Runs the extension's tests in workerd; each failing test is an issue. */
async function vitestIssues(id: string, dir: string, timeoutMs: number): Promise<SandboxIssue[]> {
  const issue = (message: string, file?: string): SandboxIssue => ({
    extension: id,
    check: "tests",
    ...(file ? { file } : {}),
    message,
  });
  const vitest = join(
    dirname(createRequire(join(PACKAGE_DIR, "package.json")).resolve("vitest/package.json")),
    "vitest.mjs",
  );
  const report = join(dir, ".vitest-report.json");
  const { code, output, timedOut } = await run(
    process.execPath,
    [vitest, "run", "--reporter=json", `--outputFile=${report}`],
    dir,
    timeoutMs,
  );
  if (timedOut) return [issue(`The tests took longer than ${timeoutMs / 1000} s and were stopped`)];
  if (!existsSync(report)) {
    return [
      issue(
        /No test files found/i.test(output)
          ? "The extension has no tests: add index.test.ts"
          : `The tests did not run: ${firstLine(output) || `vitest exited with ${code}`}`,
      ),
    ];
  }
  const parsed = JSON.parse(readFileSync(report, "utf8")) as VitestReport;
  if (!parsed.numTotalTests) {
    // No test ran: none was written, or the test runtime itself failed (said, never hidden).
    const failure = errorLine(output);
    return [
      issue(
        code !== 0 && failure
          ? `The tests did not run: ${failure}`
          : "The extension has no tests: add index.test.ts",
      ),
    ];
  }
  const out: SandboxIssue[] = [];
  for (const file of parsed.testResults ?? []) {
    const shown = relative(dir, file.name).split(sep).join("/");
    const failed = (file.assertionResults ?? []).filter((a) => a.status === "failed");
    for (const a of failed) {
      out.push(
        issue(`Test "${a.fullName}" failed: ${firstLine(a.failureMessages?.[0] ?? "")}`, shown),
      );
    }
    if (!failed.length && file.status === "failed") {
      out.push(issue(`The test file failed: ${firstLine(file.message ?? "")}`, shown));
    }
  }
  if (!out.length && code !== 0) {
    out.push(issue(`The tests failed: ${firstLine(output) || `vitest exited with ${code}`}`));
  }
  return out;
}

function run(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
): Promise<{ code: number; output: string; timedOut: boolean }> {
  return new Promise((done, fail) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, CI: "1", FORCE_COLOR: "0", NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const keep = (chunk: Buffer) => {
      if (output.length < 20_000) output += chunk.toString();
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      fail(error);
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      done({ code: code ?? 1, output, timedOut });
    });
  });
}
