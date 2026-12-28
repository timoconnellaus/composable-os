// What an epic is (ADR 1950, 2910): an issue with one stage label and eight lines, ticked in order.
// The lines and the label are written only by scripts/epic.mjs; this reads them, and
// scripts/work-tracking.mjs checks them.

import { spawnSync } from "node:child_process";

/** Where security, privacy and money findings are kept. */
export const PRIVATE_REPO = "Composable-OS/products";

/** The label each stage carries. Any one of them makes an issue an epic. */
export const STAGES = [
  "epic: not started",
  "epic: prd",
  "epic: screens",
  "epic: build",
  "epic: deployed",
];
const [NOT_STARTED, PRD, SCREENS, BUILD, DEPLOYED] = STAGES;

/** The eight lines, in order, and the stage an epic is at while each is the next to do. */
export const STEPS = [
  { name: "PRD agreed", stage: PRD },
  { name: "PRD retro done", stage: PRD },
  { name: "Screens agreed", stage: SCREENS },
  { name: "Screens retro done", stage: SCREENS },
  { name: "Back end and tests built", stage: BUILD },
  { name: "Reviews answered on every pull request", stage: BUILD },
  { name: "Live", stage: BUILD },
  { name: "Final retro done", stage: DEPLOYED },
];

/** These have no proof when a feature has no screens. The PRD is never skipped. */
export const MAY_BE_UNNEEDED = [3, 4];

const labels = (issue) => (issue.labels ?? []).map((l) => (typeof l === "string" ? l : l.name));
export const labelled = (issue, label) => labels(issue).includes(label);
export const stagesOf = (issue) => STAGES.filter((stage) => labelled(issue, stage));
export const isEpic = (issue) => stagesOf(issue).length > 0;

const WAITS = /^Waits on the owner: (.+)$/m;
const LINE =
  /^- \[([ xX])\] (\d)\. (.+?)(?: \((?:\[proof\]\((\S+)\)|(not needed: .+|nothing to change))\))?$/;

/** The body a new epic starts with. */
export const newBody = (about) =>
  [
    about,
    "",
    ...STEPS.map(({ name }, i) => `- [ ] ${i + 1}. ${name}`),
    "",
    "The lines and the stage label are changed by `pnpm epic`, never by hand (ADR 2910).",
  ].join("\n");

/** The eight lines as they stand, or null when they are not all there, in order and unaltered. */
export function readSteps(body) {
  const found = (body ?? "")
    .split(/\r?\n/)
    .map((line) => LINE.exec(line.trimEnd()))
    .filter(Boolean);
  if (found.length !== STEPS.length) return null;
  const steps = found.map(([, tick, n, name, url, words]) => ({
    n: Number(n),
    name,
    done: tick !== " ",
    proof: url ?? null,
    note: words ?? null,
  }));
  return steps.every((s, i) => s.n === i + 1 && s.name === STEPS[i].name) ? steps : null;
}

const lineText = ({ n, name, done, proof, note }) => {
  const why = proof ? ` ([proof](${proof}))` : note ? ` (${note})` : "";
  return `- [${done ? "x" : " "}] ${n}. ${name}${why}`;
};

export const writeStep = (body, step) =>
  body
    .split(/\r?\n/)
    .map((line) => (LINE.exec(line.trimEnd())?.[2] === String(step.n) ? lineText(step) : line))
    .join("\n");

export const readWaits = (body) => WAITS.exec((body ?? "").replace(/\r/g, ""))?.[1] ?? null;

/** Put, replace or (with null) take out the line saying what waits on the owner. */
export function writeWaits(body, what) {
  const without = body.replace(/\r/g, "").replace(/^Waits on the owner: .+\n*/m, "");
  return what ? `Waits on the owner: ${what.replace(/\s+/g, " ").trim()}\n\n${without}` : without;
}

/** The first line not done, or null when all eight are. */
export const nextStep = (steps) => steps.find((s) => !s.done) ?? null;

/** The stage the lines say. With nothing ticked the PRD may or may not have begun. */
export function stageFor(steps, now) {
  const next = nextStep(steps);
  if (!next) return DEPLOYED;
  if (next.n === 1 && now === NOT_STARTED) return NOT_STARTED;
  return STEPS[next.n - 1].stage;
}

/** What is wrong with an epic, in words, or null. */
export function epicProblem(issue) {
  const stages = stagesOf(issue);
  if (!stages.length) return null;
  if (stages.length > 1) return "has two stage labels";
  const steps = readSteps(issue.body);
  if (!steps) return "does not have its eight lines";
  const next = nextStep(steps);
  if (!next) return issue.state === "closed" ? null : "is finished and still open";
  // One the owner drops is closed as not planned.
  if (issue.state === "closed")
    return issue.state_reason === "not_planned" ? null : `is closed and "${next.name}" is not done`;
  if (steps.slice(next.n).some((s) => s.done))
    return `has a later line ticked before "${next.name}"`;
  if (steps.some((s) => s.done && !s.proof && !s.note)) return "has a line ticked with no proof";
  const should = stageFor(steps, stages[0]);
  return should === stages[0] ? null : `is labelled "${stages[0]}" and its lines say "${should}"`;
}

const isWords = (f) =>
  /^[^/]+\.md$/.test(f) ||
  (/^(?:docs|skills|\.kim|\.claude\/skills)\//.test(f) && !/\.(?:[cm]?[jt]sx?|sh|py)$/.test(f));
/** Whether every file is words, a picture or a drawing: nothing that runs. `files` is GitHub's list. */
export const onlyWords = (files) =>
  files.length > 0 &&
  files.every((f) => [f.filename, f.previous_filename].filter(Boolean).every(isWords));

/** Whether an epic's first line is ticked, with its proof. */
export const prdAgreed = (epic) => {
  const first = readSteps(epic.body)?.[0];
  return !!(first?.done && first.proof);
};

// ---- Review findings (scripts/review-build.mjs) ----

const MARK = "review-build:";
export const ANSWERS = ["fixed", "wrong", "later"];

export const packRecord = (record) =>
  `<!-- ${MARK}${JSON.stringify(record).replace(/--/g, "-\\u002d")} -->`;

/** The review a comment holds, or null. */
export function unpackRecord(text) {
  // The last one: what comes before it is a reviewer's words.
  const at = (text ?? "").lastIndexOf(`<!-- ${MARK}`);
  const json = at < 0 ? null : /^<!-- [\w-]+:(\{.*\}) -->/.exec(text.slice(at))?.[1];
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** The review on a pull request. The repo is public, so only the owner's own comment counts. */
export function reviewIn(comments) {
  const last = comments
    .filter((c) => c.author_association === "OWNER" && unpackRecord(c.body))
    .at(-1);
  return last ? { id: last.id, url: last.html_url, ...unpackRecord(last.body) } : null;
}

/**
 * The commits nobody has read: every one that is not in the history of a commit a reviewer read,
 * apart from those an answer names as its fix and merges that changed nothing of their own.
 * `commits` is GitHub's list for the pull request, which mixes merged branches by date, so the
 * parents are followed. `findings` are the public and the private ones.
 */
export function unread(read, findings, commits, clean = () => false) {
  const bySha = new Map(commits.map((c) => [c.sha, c]));
  const seen = new Set();
  const left = [...(read ?? [])];
  while (left.length) {
    const sha = left.pop();
    if (seen.has(sha)) continue;
    seen.add(sha);
    left.push(...(bySha.get(sha)?.parents ?? []).map((p) => p.sha));
  }
  const fixes = findings.map((f) => f.answer?.commit).filter(Boolean);
  return commits.filter(
    (c) =>
      !seen.has(c.sha) &&
      !fixes.some((f) => c.sha.startsWith(f)) &&
      !(c.parents.length > 1 && clean(c)),
  );
}

/** Whether a merge is what git makes of its two parents by itself, with nothing edited in it. */
export function cleanMerge(repo, { sha, parents }) {
  const git = (...args) => spawnSync("git", args, { encoding: "utf8" });
  if (parents.length !== 2) return false;
  if (git("fetch", "--quiet", `https://github.com/${repo}.git`, sha).status !== 0) return false;
  const made = git("merge-tree", "--write-tree", ...parents.map((p) => p.sha));
  const is = git("rev-parse", `${sha}^{tree}`);
  return made.status === 0 && is.status === 0 && made.stdout.trim() === is.stdout.trim();
}

const open = (f) => !ANSWERS.includes(f.answer?.is);
/** How many findings have no answer: the public ones, and the count kept for the private ones. */
export function unanswered(review) {
  const left = review.findings.filter(open);
  return {
    public: left.length,
    private: review.private?.unanswered ?? 0,
    owner: left.filter((f) => f.answer?.is === "owner").length + (review.private?.owner ?? 0),
  };
}
