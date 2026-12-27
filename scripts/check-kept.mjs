// What a pull request may add to and never take back, read against where it left `main`. `pnpm lint`
// sees one version of the files; this needs two, so CI runs it with the two commits.
//
// - A decision record (docs/adr/) is never deleted: one that changed says so in a dated note, and
//   the reason for what is there now stays readable (docs/adr/README.md). A new name is fine.
// - A migration on `main` is never edited, renamed or deleted: a database that ran it never runs it
//   again, so the change would reach new clients only. Write another migration.
// - The count of old finds a check still lets through only goes down, but where a rule in
//   scripts/rules/ itself changed to look for more.
//
//   node scripts/check-kept.mjs <base> [<head>]
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/**
 * The files that count what a check lets through. Not the shared parts': its `--begin` adds a kind
 * of element to a list that exists (scripts/check-shared-parts.mjs).
 */
const COUNTS =
  /^scripts\/(?:rules\/[\w-]+\.left|(?!shared-parts)[\w-]+-(?:baseline|left))\.json$|^design\/known-faults\.json$/;

const RECORD = /^docs\/adr\/(\d{4})-(.*)\.md$/;

/**
 * What is wrong with the changes of `git diff --name-status --no-renames`: `[status, path]` each.
 * A record given another name is deleted and added under the same number; one given a free number,
 * when two took the same, is deleted and added under the same name.
 */
export function takenBack(changes) {
  const added = new Set(
    changes
      .filter(([status]) => status === "A")
      .flatMap(([, path]) => RECORD.exec(path)?.slice(1) ?? []),
  );
  const problems = [];
  for (const [status, path] of changes) {
    const record = RECORD.exec(path)?.slice(1);
    if (record && status === "D" && !record.some((part) => added.has(part)))
      problems.push(
        `${path}: a decision record is never deleted. Say what changed in a dated note, or mark it superseded.`,
      );
    if (/^packages\/db\/postgres\/migrations\/.*\.sql$/.test(path) && status !== "A")
      problems.push(
        `${path}: a migration on main is never changed: a database that ran it won't run it again. Write another.`,
      );
  }
  return problems;
}

/** Every number in a file of counts, added up; null for a file that is not there. */
export function total(json) {
  if (json === null) return null;
  const add = (value) => {
    if (typeof value === "number") return value;
    if (Array.isArray(value)) return value.reduce((sum, v) => sum + (add(v) || 1), 0);
    if (value && typeof value === "object")
      return Object.values(value).reduce((sum, v) => sum + add(v), 0);
    return 0;
  };
  return add(JSON.parse(json));
}

/** The rule a file of counts is for, when it is one of scripts/rules'. */
const ruleOf = (path) => /^(scripts\/rules\/[\w-]+)\.left\.json$/.exec(path)?.[1];

/**
 * Whether a file of counts went up. A rule that begins with this change, or now looks for more (its
 * own file changed too), counts what it found that day. A rule with no file of counts allows none.
 */
export function raised(path, before, after, changed = []) {
  if (ruleOf(path) && changed.includes(`${ruleOf(path)}.mjs`)) return null;
  const allowed = total(before ?? (ruleOf(path) ? "{}" : null));
  if (allowed === null || after === null || total(after) <= allowed) return null;
  return `${path}: allows ${total(after)} where main allows ${allowed}. The count only goes down: fix the new one instead.`;
}

function main([base, head = "HEAD"]) {
  if (!base) throw new Error("usage: node scripts/check-kept.mjs <base> [<head>]");
  const git = (...args) =>
    execFileSync("git", args, {
      encoding: "utf8",
      maxBuffer: 1 << 28,
      stdio: ["ignore", "pipe", "ignore"],
    });
  const changes = git(
    "-c",
    "core.quotepath=off",
    "diff",
    "--name-status",
    "--no-renames",
    base,
    head,
  )
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"));
  const at = (commit, path) => {
    try {
      return git("show", `${commit}:${path}`);
    } catch {
      return null;
    }
  };
  const paths = changes.map(([, path]) => path);
  const problems = [
    ...takenBack(changes),
    ...paths
      .filter((path) => COUNTS.test(path))
      .map((path) => raised(path, at(base, path), at(head, path), paths))
      .filter(Boolean),
  ];
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exit(1);
  console.log("kept: ok (no record deleted, no migration changed, no count raised)");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
