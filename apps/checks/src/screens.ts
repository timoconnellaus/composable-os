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
// An extension with no screen code passes: there is nothing for the lint to read.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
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

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

/** The screen lint's issues in the extension folder `dir`. */
export async function screenIssues(id: string, dir: string): Promise<SandboxIssue[]> {
  const { handWritten, PARTS, localFormatters, lintBlocks } = await loadLints();
  const issue = (message: string, file?: string, line?: number): SandboxIssue => ({
    extension: id,
    check: "screens",
    ...(file ? { file } : {}),
    ...(line ? { line } : {}),
    message,
  });
  const shown = (path: string) => relative(dir, path).split(sep).join("/");
  const out: SandboxIssue[] = [];
  const files = walk(dir).filter((f) => !/\.(test|spec|config)\.[jt]sx?$/.test(f));
  const blockDirs = new Set<string>();
  for (const file of files) {
    const path = shown(file);
    if (path.endsWith("/block.json") || path === "block.json") {
      blockDirs.add(join(file, ".."));
    }
  }
  const nativeBlock = (file: string) =>
    [...blockDirs].some((d) => {
      if (!file.startsWith(d + sep)) return false;
      try {
        return JSON.parse(readFileSync(join(d, "block.json"), "utf8")).skin === "native";
      } catch {
        return false;
      }
    });
  for (const file of files) {
    const path = shown(file);
    const screen =
      file.endsWith(".tsx") || path.startsWith("client/") || path.startsWith("blocks/");
    if (!/\.(tsx?|jsx?|mjs)$/.test(file) || !screen) continue;
    const text = readFileSync(file, "utf8");
    if (file.endsWith(".tsx") && !nativeBlock(file)) {
      for (const { line, element } of handWritten(text, file)) {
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
  const folders = [...blockDirs].filter((d) => existsSync(d) && statSync(d).isDirectory());
  if (folders.length) {
    const root = join(PACKAGE_DIR, "..", "..");
    for (const line of lintBlocks(folders, root)) {
      // `<file from the checkout>:<line>: <rule>: <message>`, shown from the extension's folder.
      const match = /^(.+?):(\d+): (.*)$/s.exec(line);
      if (match?.[1] && match[3]) {
        out.push(issue(match[3], shown(join(root, match[1])), Number(match[2])));
      } else {
        out.push(issue(line));
      }
    }
  }
  return out;
}
