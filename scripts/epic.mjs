#!/usr/bin/env node
// Epics from the command line (ADR 2910, skills/README.md):
//
//   pnpm epic new "<name>" "<what it covers>"   open one, not started
//   pnpm epic start <number>                    its PRD has begun
//   pnpm epic add <number> <issue>              put an issue under it
//   pnpm epic done <number> <line> <proof>      tick the next line, with a link that proves it
//   pnpm epic undo <number> "<why>"             untick the last line
//   pnpm epic waits <number> "<what>" | --clear what the owner has to do next
//   pnpm epic list [<number>] [--json]          where each is up to; changes nothing
//
// <proof> is a link. Two other answers are taken: "nothing to change" for a retro, and
// "not needed: <why>" for the two screens lines of a feature with no screens.
// Lines are ticked in order. From line 5 the epic's own issues are closed, and from line 6 every
// pull request is merged and reviewed, with an answer to every finding. A script that reads the list
// runs `node scripts/epic.mjs list --json`: pnpm prints lines of its own first. Needs the gh CLI;
// COS_REPO names another repository.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  cleanMerge,
  epicProblem,
  isEpic,
  labelled,
  MAY_BE_UNNEEDED,
  newBody,
  nextStep,
  onlyWords,
  PRIVATE_REPO,
  readSteps,
  readWaits,
  reviewIn,
  STAGES,
  STEPS,
  stageFor,
  stagesOf,
  unanswered,
  unpackRecord,
  unread,
  writeStep,
  writeWaits,
} from "./epics.mjs";
import { issuesNamed } from "./work-tracking.mjs";

const REPO = process.env.COS_REPO ?? "timoconnellaus/composable-os";
const RETROS = [2, 4, 8];
/** An issue under an epic with one of these does not hold up "Back end and tests built". */
const NOT_THE_BUILD = ["bug", "later"];
/** A pull request with this needs no review; its description says why. */
const NO_REVIEW = "no-review";

/** What `<proof>` may be for a line: a link, or the words that stand in for one. Null when neither. */
export function readProof(n, words) {
  if (/^https:\/\/[^\s()<>]+$/.test(words ?? "")) return { proof: words, note: null };
  if (RETROS.includes(n) && words === "nothing to change") return { proof: null, note: words };
  if (MAY_BE_UNNEEDED.includes(n) && /^not needed: \S+(?: \S+){2,}$/.test(words ?? ""))
    return { proof: null, note: words };
  return null;
}

/** Why a line cannot be ticked now, or null. `pulls` is what `pullsOf` gives. */
export function refusal(steps, n, { issues, pulls }) {
  const next = nextStep(steps);
  if (!next) return "All eight lines are done.";
  if (n !== next.n) {
    if (steps[n - 1].done) return `Line ${n} is already done. The next is ${next.n}. ${next.name}.`;
    return `Line ${n} comes after ${next.n}. ${next.name}, which is not done.`;
  }
  if (n >= 5) {
    if (!issues.length)
      return `Nothing is under this epic. Put its issues there: pnpm epic add <number> <issue>.`;
    const left = issues.filter(
      (i) => i.state === "open" && !NOT_THE_BUILD.some((label) => labelled(i, label)),
    );
    if (left.length)
      return `Still open under this epic: ${left.map((i) => `#${i.number}`).join(", ")}.`;
  }
  if (n >= 6) {
    if (!pulls.some((p) => p.state === "closed"))
      return `No merged pull request names this epic or an issue under it ("Part of #12").`;
    const wrong = pulls.flatMap((p) => {
      if (p.state === "open") return [`#${p.number} is still open`];
      if (!p.needsReview) return [];
      if (!p.review) return [`#${p.number} has no review`];
      if (p.unread) return [`#${p.number} changed after its review`];
      if (p.geminiOwed) return [`#${p.number} still owes its Gemini review`];
      const left = p.unanswered.public + p.unanswered.private;
      return left
        ? [`#${p.number} has ${left} finding${left === 1 ? "" : "s"} with no answer`]
        : [];
    });
    if (wrong.length) return `${wrong.join("; ")}.`;
  }
  return null;
}

/** One epic as the dashboard reads it. Of a private finding there is only a count. */
export function epicJson(epic, issues, pulls) {
  const steps = readSteps(epic.body);
  const waits = readWaits(epic.body);
  const next = steps && nextStep(steps);
  return {
    number: epic.number,
    title: epic.title,
    url: epic.html_url,
    state: epic.state,
    stage: stagesOf(epic)[0] ?? null,
    steps: (steps ?? []).map(({ n, name, done, proof, note }) => ({ n, name, done, proof, note })),
    next: next ? { n: next.n, name: next.name } : null,
    subIssues: {
      open: issues.filter((i) => i.state === "open").length,
      closed: issues.filter((i) => i.state === "closed").length,
    },
    openPullRequests: pulls
      .filter((p) => p.state === "open")
      .map(({ number, title, url, draft }) => ({ number, title, url, draft })),
    unansweredFindings: {
      public: pulls.reduce((sum, p) => sum + p.unanswered.public, 0),
      private: pulls.reduce((sum, p) => sum + p.unanswered.private, 0),
    },
    waitsOnOwner: [
      ...(waits ? [{ what: waits, url: epic.html_url }] : []),
      ...pulls
        .filter((p) => p.unanswered.owner)
        .map((p) => ({
          what: `${p.unanswered.owner} review finding${p.unanswered.owner === 1 ? "" : "s"} to decide on #${p.number}`,
          url: p.url,
        })),
    ],
    problem: epicProblem(epic),
  };
}

function gh(args, input) {
  const run = spawnSync("gh", ["api", ...args], {
    encoding: "utf8",
    input: input ? JSON.stringify(input) : undefined,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (run.status !== 0) {
    if (/HTTP (404|410)/.test(run.stderr)) return null;
    throw new Error(`gh api ${args.join(" ")} failed:\n${run.stderr}`);
  }
  return run.stdout.trim() ? JSON.parse(run.stdout) : null;
}
const send = (method, path, body) => gh(["-X", method, path, "--input", "-"], body);
const all = (path) =>
  (
    gh([`${path}${path.includes("?") ? "&" : "?"}per_page=100`, "--paginate", "--slurp"]) ?? []
  ).flat();

/** Every issue under one, at any depth. */
const subIssues = (n) =>
  all(`repos/${REPO}/issues/${n}/sub_issues`).flatMap((i) => [
    i,
    ...(i.sub_issues_summary?.total === 0 ? [] : subIssues(i.number)),
  ]);

function unreadOf(number, review) {
  const kept = review.private?.issue
    ? unpackRecord(gh([`repos/${PRIVATE_REPO}/issues/${review.private.issue}`])?.body)
    : null;
  return unread(
    review.read,
    [...review.findings, ...(kept?.findings ?? [])],
    all(`repos/${REPO}/pulls/${number}/commits`),
    (c) => cleanMerge(REPO, c),
  ).length;
}

/** The pull requests for an epic or its issues, opened since the epic was, with their reviews. */
function pullsOf(epic, issues) {
  const parts = new Map([epic, ...issues].map((i) => [i.number, i]));
  const numbers = new Set();
  for (const n of parts.keys())
    for (const event of all(`repos/${REPO}/issues/${n}/timeline`)) {
      const from = event.event === "cross-referenced" ? event.source?.issue : null;
      if (from?.pull_request && from.repository?.full_name === REPO) numbers.add(from.number);
    }
  return [...numbers].flatMap((number) => {
    const pr = gh([`repos/${REPO}/pulls/${number}`]);
    const named = issuesNamed(pr.body, REPO).filter((n) => parts.has(n));
    // One closed without merging did nothing; one older than the epic was built the old way.
    if (!named.length || pr.created_at < epic.created_at) return [];
    if (pr.state === "closed" && !pr.merged_at) return [];
    const review = reviewIn(all(`repos/${REPO}/issues/${number}/comments`));
    const files = all(`repos/${REPO}/pulls/${number}/files`);
    return {
      number,
      title: pr.title,
      url: pr.html_url,
      state: pr.state,
      draft: pr.draft,
      review,
      unanswered: review ? unanswered(review) : { public: 0, private: 0, owner: 0 },
      unread: review ? unreadOf(number, review) : 0,
      geminiOwed: labelled(pr, "gemini-owed") || !review?.by.includes("gemini"),
      needsReview:
        !onlyWords(files) &&
        !labelled(pr, NO_REVIEW) &&
        !named.every((n) => labelled(parts.get(n), "bug")),
    };
  });
}

function readEpic(n) {
  const epic = gh([`repos/${REPO}/issues/${n}`]);
  if (!epic || epic.pull_request || !isEpic(epic)) throw new Error(`#${n} is not an epic.`);
  return epic;
}

function save(epic, body, stage, says, close = false) {
  const keep = epic.labels.map((l) => l.name).filter((l) => !STAGES.includes(l));
  send("PATCH", `repos/${REPO}/issues/${epic.number}`, {
    body,
    labels: [...keep, stage],
    ...(close ? { state: "closed", state_reason: "completed" } : {}),
  });
  if (says) send("POST", `repos/${REPO}/issues/${epic.number}/comments`, { body: says });
}

function run([command, first, ...rest]) {
  const usage = () =>
    new Error(
      "Usage: pnpm epic new | start | add | done | undo | waits | list. See scripts/epic.mjs.",
    );
  if (command === "list") {
    const args = [first, ...rest].filter(Boolean);
    const only = args.find((a) => /^\d+$/.test(a));
    // The label search takes one label at a time.
    const epics = only
      ? [readEpic(only)]
      : STAGES.flatMap((s) =>
          all(`repos/${REPO}/issues?state=all&labels=${encodeURIComponent(s)}`),
        ).filter((e, i, list) => list.findIndex((other) => other.number === e.number) === i);
    const told = epics
      .sort((a, b) => a.number - b.number)
      .map((epic) => {
        const issues = subIssues(epic.number);
        return epicJson(epic, issues, pullsOf(epic, issues));
      });
    if (args.includes("--json"))
      return console.log(
        JSON.stringify({ repo: REPO, readAt: new Date().toISOString(), epics: told }, null, 2),
      );
    for (const e of told) {
      console.log(`#${e.number} ${e.title} (${e.stage})${e.problem ? `: ${e.problem}` : ""}`);
      for (const s of e.steps) console.log(`  ${s.done ? "done" : "    "} ${s.n}. ${s.name}`);
      for (const w of e.waitsOnOwner) console.log(`  Waits on the owner: ${w.what}`);
    }
    return;
  }
  if (command === "new") {
    if (!first || !rest[0]) throw usage();
    const made = send("POST", `repos/${REPO}/issues`, {
      title: first,
      body: newBody(rest[0]),
      labels: [STAGES[0]],
    });
    return console.log(made.html_url);
  }
  if (!/^\d+$/.test(first ?? "")) throw usage();
  const epic = readEpic(first);
  const steps = readSteps(epic.body);
  if (!steps) throw new Error(`#${first} does not have its eight lines.`);
  const stage = stagesOf(epic)[0];

  if (command === "start") {
    if (stage !== STAGES[0]) throw new Error(`#${first} has already started (${stage}).`);
    save(epic, epic.body, STAGES[1], "The PRD has begun.");
  } else if (command === "add") {
    const part = /^\d+$/.test(rest[0] ?? "") && gh([`repos/${REPO}/issues/${rest[0]}`]);
    if (!part || part.pull_request) throw new Error(`#${rest[0]} is not an issue.`);
    // GitHub refuses one that is already under another issue, which is what we want.
    send("POST", `repos/${REPO}/issues/${first}/sub_issues`, { sub_issue_id: part.id });
  } else if (command === "waits") {
    if (!rest[0]) throw usage();
    save(epic, writeWaits(epic.body, rest[0] === "--clear" ? null : rest[0]), stage, null);
  } else if (command === "done") {
    const n = Number(rest[0]);
    if (!STEPS[n - 1]) throw usage();
    if (stage === STAGES[0]) throw new Error(`Start it first: pnpm epic start ${first}`);
    const proof = readProof(n, rest.slice(1).join(" "));
    if (!proof)
      throw new Error(
        `Line ${n} needs a link that proves it${RETROS.includes(n) ? ', or "nothing to change"' : ""}${MAY_BE_UNNEEDED.includes(n) ? ', or "not needed: <why>"' : ""}.`,
      );
    const issues = n >= 5 ? subIssues(first) : [];
    const why = refusal(steps, n, { issues, pulls: n >= 6 ? pullsOf(epic, issues) : [] });
    if (why) throw new Error(why);
    const step = { ...steps[n - 1], done: true, ...proof };
    const after = steps.with(n - 1, step);
    save(
      epic,
      writeWaits(writeStep(epic.body, step), null),
      stageFor(after, stage),
      `Done: ${n}. ${step.name} (${proof.proof ?? proof.note}).`,
      n === STEPS.length,
    );
  } else if (command === "undo") {
    const last = steps.findLast((s) => s.done);
    if (!last || !rest[0]) throw usage();
    if (epic.state === "closed") throw new Error(`#${first} is closed. Open it again first.`);
    const step = { ...last, done: false, proof: null, note: null };
    save(
      epic,
      writeStep(epic.body, step),
      stageFor(steps.with(last.n - 1, step), stage),
      `Not done after all: ${last.n}. ${last.name}. ${rest.join(" ")}`,
    );
  } else throw usage();
  console.log(epic.html_url);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
