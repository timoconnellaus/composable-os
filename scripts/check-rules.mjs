// The project's own rules, one file each in scripts/rules/, run together by `pnpm lint`.
//
// A rule a machine can judge is a check, not a sentence in AGENTS.md: it says what is wrong, what to
// do instead and why. To add one, add scripts/rules/<name>.mjs and its test beside it; nothing here
// or in package.json changes, so two pull requests adding rules do not conflict. A rule exports:
//
// - `why`: what to do instead, and why, printed once under what it found;
// - `find(repo)`: what breaks it, `{ file, line, say }` each. `repo` is `{ root, files, read }`:
//   every file git tracks or would add, and a reader that keeps what it read.
//
// What broke a rule when it began is counted by file in scripts/rules/<name>.left.json. The count
// only goes down: a file with more fails, and so does a file with fewer until `--update` takes its
// line down with it. `--update` never raises one.
//
//   node scripts/check-rules.mjs                  every rule
//   node scripts/check-rules.mjs records words    only these
//   node scripts/check-rules.mjs words --list     everything the rule finds, the old ones too
//   node scripts/check-rules.mjs words --update   takes the counts down
//   node scripts/check-rules.mjs words --begin    the day a rule begins, or looks for more: writes
//                                                 its counts (scripts/check-kept.mjs refuses it
//                                                 where the rule did not change)
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RULES = fileURLToPath(new URL("rules/", import.meta.url));

/** The names of the rules: every file of scripts/rules but the tests and the counts. */
export function ruleNames(dir = RULES) {
  return readdirSync(dir)
    .filter((name) => /^[a-z-]+\.mjs$/.test(name))
    .map((name) => name.slice(0, -4))
    .sort();
}

/** The repository at `root`, as the rules read it. */
export function repository(root) {
  const seen = new Map();
  return {
    root,
    // A file deleted and not yet committed is still listed: leave it out.
    files: execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 1 << 28,
    })
      .split("\0")
      .filter((file) => file && existsSync(join(root, file)))
      .sort(),
    read(file) {
      if (!seen.has(file)) seen.set(file, readFileSync(join(root, file), "utf8"));
      return seen.get(file);
    },
  };
}

/** How many a rule found in each file. */
export function countByFile(found) {
  const counts = {};
  for (const { file } of found) counts[file] = (counts[file] ?? 0) + 1;
  return counts;
}

/**
 * What to print of a rule: each find in a file that holds more than it had left, and each file that
 * holds fewer. Empty when every file holds exactly what is left.
 */
export function judge(name, found, left) {
  const counts = countByFile(found);
  const lines = [];
  for (const file of [...new Set([...Object.keys(counts), ...Object.keys(left)])].sort()) {
    const here = counts[file] ?? 0;
    const allowed = left[file] ?? 0;
    if (here > allowed) {
      const old = allowed ? ` (${allowed} of these ${here} were there before the rule)` : "";
      for (const one of found.filter((f) => f.file === file))
        lines.push(`${file}:${one.line}: ${one.say}${old}`);
    } else if (here < allowed) {
      lines.push(
        `${file}: ${here} left where scripts/rules/${name}.left.json says ${allowed}: take it down (node scripts/check-rules.mjs ${name} --update)`,
      );
    }
  }
  return lines;
}

async function main(args) {
  const flags = new Set(args.filter((a) => a.startsWith("--")));
  const names = args.filter((a) => !a.startsWith("--"));
  const unknown = names.filter((name) => !ruleNames().includes(name));
  if (unknown.length) throw new Error(`no such rule: ${unknown.join(", ")}`);
  const repo = repository(join(dirname(fileURLToPath(import.meta.url)), ".."));
  let old = 0;
  for (const name of names.length ? names : ruleNames()) {
    const { why, find } = await import(pathToFileURL(join(RULES, `${name}.mjs`)).href);
    const found = await find(repo);
    if (flags.has("--list")) {
      for (const f of found) console.log(`${f.file}:${f.line}: ${f.say}`);
      continue;
    }
    const path = join(RULES, `${name}.left.json`);
    let left = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
    if (flags.has("--begin") || (flags.has("--update") && existsSync(path))) {
      const counts = countByFile(found);
      left = flags.has("--begin")
        ? counts
        : Object.fromEntries(
            Object.entries(left)
              .map(([file, count]) => [file, Math.min(count, counts[file] ?? 0)])
              .filter(([, count]) => count > 0),
          );
      if (existsSync(path) || Object.keys(left).length)
        writeFileSync(path, `${JSON.stringify(left, null, 2)}\n`);
    }
    old += Object.values(left).reduce((sum, count) => sum + count, 0);
    const lines = judge(name, found, left);
    if (!lines.length) continue;
    process.exitCode = 1;
    console.error(`${name}:`);
    for (const line of lines) console.error(`  ${line}`);
    console.error(`  ${why}\n`);
  }
  if (!process.exitCode && !flags.has("--list")) console.log(`rules: ok (${old} old finds left)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
