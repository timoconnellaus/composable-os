// Whether a client repo's apps have their packages installed, checked before cos deploy and
// cos upgrade type-check them (COS-23). An app that isn't would otherwise print every import as a
// type error (`Cannot find module 'react-native'`); instead it gets one line naming the install to
// run. cos never installs.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { installAll } from "./platform-versions.ts";

/** The lockfiles, each with the install command it names. */
const LOCKFILES: [file: string, command: string][] = [
  ["package-lock.json", "npm install"],
  ["pnpm-lock.yaml", "pnpm install"],
  ["yarn.lock", "yarn install"],
  ["bun.lock", "bun install"],
  ["bun.lockb", "bun install"],
];

/**
 * One line for each app (a folder relative to `root`) whose packages are not installed, naming it
 * and the command to run; none when every app's are.
 */
export function notInstalled(root: string, apps: readonly string[]): string[] {
  const lines: string[] = [];
  for (const app of apps) {
    const dir = resolve(root, app);
    if (!existsSync(dir) || installed(dir)) continue;
    lines.push(`${app}: packages not installed. Run: ${installCommand(root, dir)}`);
  }
  return lines;
}

/**
 * An app is installed when every dependency its package.json names is in a node_modules walking up
 * from it, as Node resolves packages, and its tsconfig.json's `extends` resolves.
 */
function installed(dir: string): boolean {
  const manifest = join(dir, "package.json");
  if (existsSync(manifest)) {
    const pkg = readJson(manifest) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    } | null;
    const names = Object.keys({ ...pkg?.dependencies, ...pkg?.devDependencies });
    if (names.some((name) => !packageDir(dir, name))) return false;
  }
  const tsconfig = join(dir, "tsconfig.json");
  return !existsSync(tsconfig) || extendsResolve(tsconfig, new Set());
}

/** The folder of package `name` as Node finds it from `from`: node_modules up to the disk's root. */
function packageDir(from: string, name: string): string | null {
  let at = from;
  for (;;) {
    const candidate = join(at, "node_modules", name);
    if (existsSync(candidate)) return candidate;
    if (dirname(at) === at) return null;
    at = dirname(at);
  }
}

/** Whether every tsconfig a tsconfig extends, followed through relative ones, is there. */
function extendsResolve(config: string, seen: Set<string>): boolean {
  if (seen.has(config)) return true;
  seen.add(config);
  const parsed = readJson(config) as { extends?: string | string[] } | null;
  const bases = parsed?.extends === undefined ? [] : [parsed.extends].flat();
  for (const base of bases) {
    const file = baseFile(dirname(config), base);
    if (!file) return false;
    if (!extendsResolve(file, seen)) return false;
  }
  return true;
}

/** The file an `extends` names from `dir`, as TypeScript looks for it, or null. */
function baseFile(dir: string, base: string): string | null {
  const relativeBase = base.startsWith(".") || base.startsWith("/");
  let target: string;
  if (relativeBase) {
    target = resolve(dir, base);
  } else {
    const parts = base.split("/");
    const name = base.startsWith("@") ? parts.slice(0, 2).join("/") : (parts[0] ?? base);
    const pkg = packageDir(dir, name);
    if (!pkg) return null;
    const sub = base.slice(name.length + 1);
    if (!sub) {
      const field = (readJson(join(pkg, "package.json")) as { tsconfig?: string } | null)?.tsconfig;
      target = join(pkg, field ?? "tsconfig.json");
    } else {
      target = join(pkg, sub);
    }
  }
  return (
    [target, `${target}.json`].find((file) =>
      statSync(file, { throwIfNoEntry: false })?.isFile(),
    ) ?? null
  );
}

/**
 * The install for the app: the lockfile nearest it, walking up to the repo root (with `cd <dir>`
 * when that is not the root), else the repo's package manager as cos upgrade picks it.
 */
function installCommand(root: string, dir: string): string {
  const top = resolve(root);
  let at = dir;
  for (;;) {
    const found = LOCKFILES.find(([file]) => existsSync(join(at, file)));
    if (found) {
      const where = relative(top, at);
      return where ? `cd ${where} && ${found[1]}` : found[1];
    }
    if (at === top || dirname(at) === at) break;
    at = dirname(at);
  }
  return installAll(root);
}

/** A JSON file (comments and trailing commas allowed, as in a tsconfig), or null. */
function readJson(file: string): unknown {
  try {
    const text = readFileSync(file, "utf8")
      .replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_comment, str) => str ?? "")
      .replace(/,(\s*[}\]])/g, "$1");
    return JSON.parse(text);
  } catch {
    return null;
  }
}
