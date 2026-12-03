// The screen lint on one extension's files (stage 87 step 4, ADR 1092): the three lints `pnpm lint`
// holds the platform's own screens to, from the checkout's scripts, so a business's screens meet
// the same rules as ours:
//
// - the shared parts (scripts/check-shared-parts.mjs): no hand-written <select>, <textarea>,
//   <table>, <input>, <button>, <label>, error line or pressed button in a web block or any other
//   .tsx. A business's code has no baseline: every one is an issue;
// - the block lint (scripts/check-blocks.mjs): a block holds no rules, and its `dependsOn` matches
//   its imports;
// - the display lint (scripts/check-display.mjs): no money, date or clock formatter written beside
//   the display helpers, in screen code (a .tsx, `client/`, `blocks/`).
//
// Screen code is a .tsx or .jsx anywhere, or any code under a `client/` or `blocks/` folder. An
// extension with no screen code passes: there is nothing for the lint to read.
import { existsSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type { SandboxIssue } from "@composable-os/core";
import { PACKAGE_DIR } from "./run-paths.ts";

interface Lints {
  handWritten(source: string, fileName: string): { line: number; element: string }[];
  PARTS: Record<string, string>;
  localFormatters(source: string): { line: number; rule: string; use: string }[];
  lintBlocks(folders: string[], root: string): string[];
}

let lints: Promise<Lints> | null = null;

/** The checkout's lint scripts, loaded once. */
function loadLints(): Promise<Lints> {
  lints ??= (async () => {
    const scripts = join(PACKAGE_DIR, "..", "..", "scripts");
    const at = (name: string) => pathToFileURL(join(scripts, name)).href;
    const [parts, display, blocks] = await Promise.all([
      import(at("check-shared-parts.mjs")),
      import(at("check-display.mjs")),
      import(at("check-blocks.mjs")),
    ]);
    return {
      handWritten: parts.handWritten,
      PARTS: parts.PARTS,
      localFormatters: display.localFormatters,
      lintBlocks: blocks.lintBlocks,
    };
  })();
  return lints;
}

/**
 * The screen lint's issues in an extension's files, read as text: every file it sent, dot-folders,
 * tests and config files included, so no name keeps a screen from the lint. `dir` is a folder
 * holding all of them, which the block lint reads its blocks from.
 */
export async function screenIssues(
  id: string,
  files: Record<string, string>,
  dir: string,
): Promise<SandboxIssue[]> {
  const { handWritten, PARTS, localFormatters, lintBlocks } = await loadLints();
  const issue = (message: string, file?: string, line?: number): SandboxIssue => ({
    extension: id,
    check: "screens",
    ...(file ? { file } : {}),
    ...(line ? { line } : {}),
    message,
  });
  const out: SandboxIssue[] = [];
  const paths = Object.keys(files).sort();
  const blockDirs = paths
    .filter((p) => p === "block.json" || p.endsWith("/block.json"))
    .map((p) => p.slice(0, -"block.json".length));
  const nativeBlocks = blockDirs.filter((d) => {
    try {
      return JSON.parse(files[`${d}block.json`] ?? "").skin === "native";
    } catch {
      return false;
    }
  });
  for (const path of paths) {
    const screen = /\.[jt]sx$/.test(path) || /(^|\/)(client|blocks)\//.test(path);
    if (!/\.(tsx?|jsx?|mjs|cjs)$/.test(path) || !screen) continue;
    const text = files[path] ?? "";
    if (/\.[jt]sx$/.test(path) && !nativeBlocks.some((d) => path.startsWith(d))) {
      for (const { line, element } of handWritten(text, path)) {
        out.push(
          issue(
            `A hand-written <${element}>: use ${PARTS[element] ?? "the shared part"}. A screen is built from the shared parts.`,
            path,
            line,
          ),
        );
      }
    }
    for (const f of localFormatters(text)) {
      out.push(issue(`A local ${f.rule}: use ${f.use}.`, path, f.line));
    }
  }
  const folders = blockDirs
    .map((d) => join(dir, d))
    .filter((d) => existsSync(d) && statSync(d).isDirectory());
  if (folders.length) {
    const root = join(PACKAGE_DIR, "..", "..");
    for (const line of lintBlocks(folders, root)) {
      // `<file from the checkout>:<line>: <rule>: <message>`, shown from the extension's folder.
      const match = /^(.+?):(\d+): (.*)$/s.exec(line);
      if (match?.[1] && match[3]) {
        out.push(issue(match[3], shown(dir, join(root, match[1])), Number(match[2])));
      } else {
        out.push(issue(line));
      }
    }
  }
  return out;
}

function shown(dir: string, path: string): string {
  return relative(dir, path).split(sep).join("/");
}
