// The checks (stage 87 step 4, ADR 1092; stage 69 step 8): for each extension sent, `cos ext test`
// (every tool and automation named in a test file, then its Vitest tests) and the screen lint (the
// shared parts, the block lint, the display lint). This is the work of one run's job process
// (job.ts), which the checks function (function.ts) or the development server (server.ts) starts
// in a process group of its own and kills, with everything it started, when the run ends, passes
// its deadline or is cancelled (supervise.ts).
//
// The extension's tests run in Node, under the config every extension's tests run under
// (`defineExtensionTestConfig`, @composable-os/config/extension-test), with the SDK's host faked in
// memory. ADR 1092's rule, restated (stage 69): an extension's code never runs in a host process,
// or in any process that holds a credential, a client's data or the host's network. Deployed, the
// job runs in the checks function's microVM, with no route out; it is given none of the function's
// environment (no credentials, no runtime address), only what a test needs. The names its tests
// must mention come from the runner, which evaluated the manifest in the sandbox; the lint reads
// its files as text.
//
// Each run writes in a folder of its own under the work root (the system's temporary folder: the
// only place a Lambda function may write). Beside the extension's folder it has the run's vitest
// config, vite's cache, the report, and a `node_modules` of its own whose entries link to what a
// test may import from this package's (vitest, the SDK, the test config). It is a real folder, so
// what vite writes there (`.vite-temp`) lands in the run, never in the read-only toolchain. The
// tests see only source files: a config file or a dot-file is never put where vite or vitest would
// load it. The lint reads every file. The run's folder is removed when its checks end.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, normalize, relative, sep } from "node:path";
import type { SandboxCheckResult, SandboxIssue } from "@composable-os/core";
import { isTestFile, missingTests } from "@composable-os/extension-check/untested";
import { PACKAGE_DIR, WORK_ROOT } from "./run-paths.ts";
import { screenIssues } from "./screens.ts";

/** At most this many extensions in one request. */
export const MAX_EXTENSIONS = 10;

/** At most this many issues are kept from one check of one extension. */
const MAX_ISSUES = 30;

const EXTENSION_ID = /^[a-z][a-z0-9]{1,29}$/;
/** A tool's or an automation's name, as the SDK allows it. */
const NAME = /^[a-z][a-zA-Z0-9]{0,39}$/;
const MAX_NAMES = 200;

/**
 * The vitest config every extension's tests run under: a pack's (packs/deals/vitest.config.ts),
 * with no PostCSS config looked for, and vite's cache in the run's own folder.
 */
const vitestConfig = (
  root: string,
  run: string,
) => `import { defineExtensionTestConfig } from "@composable-os/config/extension-test";

const config = defineExtensionTestConfig({ include: ["**/*.test.ts"] });

export default {
  ...config,
  root: ${JSON.stringify(root)},
  cacheDir: ${JSON.stringify(join(run, ".vite"))},
  css: { postcss: {} },
};
`;

/** What an extension's tests, and the run's config, may import: linked into each run. */
const IMPORTABLE = ["vitest", "@composable-os/sdk", "@composable-os/config"];

/**
 * The run's own `node_modules`: a real folder (vite writes `.vite-temp` in the nearest one) whose
 * entries link to this package's copies of what a test may import. Node and vite follow a link to
 * where it points, so each package's own imports resolve from the toolchain, as they would here.
 */
function linkToolchain(run: string): void {
  for (const name of IMPORTABLE) {
    const target = realpathSync(join(PACKAGE_DIR, "node_modules", name));
    const link = join(run, "node_modules", name);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(target, link, "dir");
  }
}

/** One extension to check: its id, its files by path from its folder, and what it declares. */
export interface SandboxExtension {
  id: string;
  files: Record<string, string>;
  declares: { tools: string[]; automations: string[] };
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
  if (extensions.length > MAX_EXTENSIONS) return `extensions: at most ${MAX_EXTENSIONS}`;
  for (const ext of extensions as { id?: unknown; files?: unknown; declares?: unknown }[]) {
    if (typeof ext?.id !== "string" || !EXTENSION_ID.test(ext.id)) return "an extension's id";
    if (!ext.files || typeof ext.files !== "object") return `${ext.id}: files`;
    for (const [path, text] of Object.entries(ext.files as Record<string, unknown>)) {
      if (typeof text !== "string" || !safePath(path)) return `${ext.id}: the file ${path}`;
    }
    const declares = ext.declares as { tools?: unknown; automations?: unknown } | undefined;
    for (const list of [declares?.tools, declares?.automations]) {
      if (
        !Array.isArray(list) ||
        list.length > MAX_NAMES ||
        !list.every((n) => typeof n === "string" && NAME.test(n))
      ) {
        return `${ext.id}: declares (its tools and automations, by name)`;
      }
    }
  }
  return null;
}

function safePath(path: string): boolean {
  if (!path || path.startsWith("/") || path.includes("\\") || path.includes("\0")) return false;
  const parts = path.split("/");
  return parts.every((p) => p && p !== "." && p !== ".." && p !== "node_modules");
}

/**
 * Whether a file is written to disk for the tests: source and data only, never a dot-file or a
 * dot-folder, and never a file a tool would load as its own configuration (a vite, vitest,
 * PostCSS or Tailwind config, a package.json, a tsconfig). Every file is still read by the lint.
 */
export function writtenForTests(path: string): boolean {
  const parts = path.split("/");
  const name = parts[parts.length - 1] ?? "";
  if (parts.some((p) => p.startsWith("."))) return false;
  if (!/\.(tsx?|jsx?|mjs|json|md|css)$/.test(name)) return false;
  if (/^(package|tsconfig.*)\.json$/.test(name)) return false;
  return !/\.config\.[cm]?[jt]sx?$/.test(name);
}

interface RunFolders {
  /** The run's own folder: the vitest config, vite's cache and the report. */
  run: string;
  /** The files the tests see (`writtenForTests`). */
  tests: string;
  /** Every file sent, for the block lint. Nothing runs from it. */
  all: string;
}

/** Writes the extension into a new folder under `workRoot`. */
function writeExtension(ext: SandboxExtension, workRoot: string): RunFolders {
  const run = join(workRoot, randomUUID());
  const folders = { run, tests: join(run, "tests", ext.id), all: join(run, "all", ext.id) };
  const put = (dir: string, path: string, text: string) => {
    const target = normalize(join(dir, path));
    if (!target.startsWith(dir + sep)) throw new Error(`Invalid file path ${path}`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  };
  mkdirSync(folders.tests, { recursive: true });
  for (const [path, text] of Object.entries(ext.files)) {
    put(folders.all, path, text);
    if (writtenForTests(path)) put(folders.tests, path, text);
  }
  linkToolchain(run);
  // The run's modules are ES modules, as an extension's are; this file is ours, never the extension's.
  writeFileSync(join(run, "package.json"), '{ "private": true, "type": "module" }\n');
  mkdirSync(join(run, "home"));
  writeFileSync(join(run, "vitest.config.ts"), vitestConfig(folders.tests, run));
  return folders;
}

/**
 * The checks of every extension, in order: the tests, then the screen lint. `started` is told
 * the id of each extension as its checks start (the job reports it, so a run stopped at its
 * deadline names the extension it stopped in).
 */
export async function checkExtensions(
  extensions: readonly SandboxExtension[],
  options: { workRoot?: string; started?: (id: string) => void } = {},
): Promise<ChecksAnswer> {
  const begun = Date.now();
  const workRoot = options.workRoot ?? WORK_ROOT;
  const tests: SandboxIssue[] = [];
  const screens: SandboxIssue[] = [];
  for (const ext of extensions) {
    options.started?.(ext.id);
    const folders = writeExtension(ext, workRoot);
    try {
      tests.push(...(await testIssues(ext, folders)).slice(0, MAX_ISSUES));
      screens.push(...(await screenIssues(ext.id, ext.files, folders.all)).slice(0, MAX_ISSUES));
    } finally {
      rmSync(folders.run, { recursive: true, force: true });
    }
  }
  return {
    tests: { ok: tests.length === 0, issues: tests },
    screens: { ok: screens.length === 0, issues: screens },
    ms: Date.now() - begun,
  };
}

/** `cos ext test`: the names no test mentions, then the tests themselves. */
async function testIssues(ext: SandboxExtension, folders: RunFolders): Promise<SandboxIssue[]> {
  const tests = Object.entries(ext.files)
    .filter(([path]) => isTestFile(path) && writtenForTests(path))
    .map(([, text]) => text)
    .join("\n");
  const out = missingTests(ext.declares, tests).map((name) =>
    testIssue(
      ext.id,
      `The ${name} is named in no test: add a test for it (index.test.ts, with createTestHost from "@composable-os/sdk/testing")`,
    ),
  );
  out.push(...(await vitestIssues(ext.id, folders)));
  return out;
}

function testIssue(id: string, message: string, file?: string): SandboxIssue {
  return { extension: id, check: "tests", ...(file ? { file } : {}), message };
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

/**
 * Runs the extension's tests in Node; each failing test is an issue. The config and the report are
 * in the run's folder, beside the extension's: nothing the extension sent is either.
 */
async function vitestIssues(
  id: string,
  { run: runDir, tests: dir }: RunFolders,
): Promise<SandboxIssue[]> {
  const issue = (message: string, file?: string) => testIssue(id, message, file);
  const vitest = join(
    dirname(createRequire(join(PACKAGE_DIR, "package.json")).resolve("vitest/package.json")),
    "vitest.mjs",
  );
  const report = join(runDir, "report.json");
  rmSync(report, { force: true });
  const { code, output } = await run(
    process.execPath,
    [
      vitest,
      "run",
      `--config=${join(runDir, "vitest.config.ts")}`,
      `--root=${dir}`,
      // The config is loaded without writing a bundled copy beside it or into node_modules.
      "--configLoader=runner",
      "--reporter=json",
      `--outputFile=${report}`,
    ],
    dir,
    runDir,
  );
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
  // vitest names files by their real path (the system's temporary folder may be a link).
  const real = realpathSync(dir);
  for (const file of parsed.testResults ?? []) {
    const shown = relative(real, file.name).split(sep).join("/");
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

/**
 * What the tests' processes are given of the environment: what Node and vitest need, the run's own
 * home and temporary folder, and nothing else. In the checks function the job's environment holds
 * the function's credentials and the Lambda runtime's address: neither reaches the tests.
 */
export function testEnvironment(runDir: string): Record<string, string> {
  return {
    PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
    HOME: join(runDir, "home"),
    TMPDIR: join(runDir, "home"),
    TZ: "UTC",
    LANG: "C.UTF-8",
    NODE_ENV: "test",
    CI: "1",
    FORCE_COLOR: "0",
    NO_COLOR: "1",
  };
}

/**
 * Runs a command to its end. It stays in the job's process group: the run's deadline stops it,
 * and whatever it started, with the job (supervise.ts).
 */
function run(
  command: string,
  args: string[],
  cwd: string,
  runDir: string,
): Promise<{ code: number; output: string }> {
  return new Promise((done, fail) => {
    const child = spawn(command, args, {
      cwd,
      env: testEnvironment(runDir),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const keep = (chunk: Buffer) => {
      if (output.length < 20_000) output += chunk.toString();
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    child.on("error", fail);
    child.on("exit", (code) => done({ code: code ?? 1, output }));
  });
}
