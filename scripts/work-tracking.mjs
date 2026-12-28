#!/usr/bin/env node
// Every piece of work has an issue (ADR 1950, .github/workflows/work-tracking.yml). Two modes:
//
//   --pr      A pull request names the issue it finishes ("Closes #12") or is one part of
//             ("Part of #12"). A PRD it adds names an open epic. When its issue is under an epic, the
//             epic's PRD is agreed before anything that runs is changed (ADR 2910). Run on each pull
//             request with REPO, PR and GH_TOKEN.
//   --daily   One open issue labelled `tracking` lists the pull requests with no issue, the issues
//             being built with nothing new, the pull requests that have gone quiet, and the epics
//             whose lines and stage label disagree. It is closed when there is nothing to list. Run once a day with REPO and GH_TOKEN; with
//             DRY_RUN=1 it prints the list and writes nothing.
//
// Needs the gh CLI. Everything a pull request or an issue says is read from the API as data and
// never reaches a shell.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { epicProblem, isEpic, labelled, onlyWords, prdAgreed, STAGES } from "./epics.mjs";

/** A pull request opened before this is left alone by the check; the daily list still shows it. */
export const CHECKED_FROM = "2026-12-26T00:00:00Z";
/** A pull request with this label needs no issue; its description says why. */
export const NO_ISSUE = "no-issue";
/** An issue someone is building now. */
export const BUILDING = "building";
export const REPORT = "tracking";
/** An issue under an epic that needs no agreed PRD: maintenance, or work under way before the epic. */
export const NO_PRD = "no-prd";
export const QUIET_DAYS = 3;
const TITLE = "Work with no issue, or gone quiet";
const DAY = 24 * 60 * 60 * 1000;

const CLOSES = "close[sd]?|fix(?:e[sd])?|resolve[sd]?";

/** The issues of this repository that a description says it closes or is part of. */
export function issuesNamed(body, repo, words = `${CLOSES}|part of`) {
  const text = (body ?? "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, " ");
  const here = repo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const named = new RegExp(
    String.raw`\b(?:${words}):?\s+(?:(?:${here})?#|https://github\.com/${here}/issues/)(\d+)\b`,
    "gi",
  );
  return [...new Set([...text.matchAll(named)].map((m) => Number(m[1])))];
}

/** What is wrong with the epics named by the PRDs a pull request adds. `files` is GitHub's list. */
export function checkEpics(files, find) {
  const wrong = [];
  for (const { filename, status, patch } of files) {
    if (status === "removed" || !/^docs\/prds\/[^/]+\.md$/.test(filename)) continue;
    const n = Number(/^\+Epic: #(\d+)\s*$/m.exec(patch ?? "")?.[1]);
    if (!n) continue; // The header has not changed, or has no epic, which `pnpm lint` says.
    const issue = find(n);
    if (!issue || issue.pull_request || issue.state !== "open" || !isEpic(issue))
      wrong.push(`#${n}, which it calls its epic, is not an open issue with an "epic:" label`);
  }
  return wrong.length
    ? { ok: false, says: `A PRD here names no epic: ${wrong.join("; ")}.` }
    : { ok: true };
}

/**
 * Whether what this pull request builds has its PRD agreed. Asked only of an issue under an epic:
 * most work has none yet. `parentOf` gives the issue an issue is under, or null. Nor may it close an
 * epic: its last line does that.
 */
export function checkOrder(pr, files, repo, find, parentOf) {
  const wrong = [];
  for (const n of issuesNamed(pr.body, repo, CLOSES))
    if (isEpic(find(n) ?? {}))
      return {
        ok: false,
        says: `#${n} is an epic, which only its last line closes. Say "Part of #${n}".`,
      };
  const epicOf = (issue) => {
    let up = issue;
    while (up && !isEpic(up)) up = parentOf(up.number);
    return up;
  };
  if (!labelled(pr, NO_PRD) && !onlyWords(files))
    for (const n of issuesNamed(pr.body, repo)) {
      const issue = find(n);
      if (!issue || issue.pull_request || labelled(issue, "bug") || labelled(issue, NO_PRD))
        continue;
      const epic = epicOf(issue);
      if (epic && !prdAgreed(epic))
        wrong.push(`the PRD of epic #${epic.number}, which it is part of, is not agreed`);
    }
  // A spec whose PRD is not in this public repository names the epic instead (docs/prds/README.md).
  for (const { filename, patch, changes } of files) {
    if (!/^docs\/stages\/[^/]+\.md$/.test(filename)) continue;
    if (changes && patch === undefined)
      wrong.push(`${filename} is too large a change for GitHub to show, so its PRD can't be read`);
    const n = /^\+PRD:\s*(?:\n\+\s*)?epic #(\d+)\s*$/m.exec(patch ?? "")?.[1];
    if (!n) continue;
    const epic = find(Number(n));
    if (!epic || !isEpic(epic) || !prdAgreed(epic))
      wrong.push(`${filename} names epic #${n}, which is not an epic with its PRD agreed`);
  }
  return wrong.length
    ? {
        ok: false,
        says: `${wrong.join("; ")}. The PRD comes first (AGENTS.md, How a feature is built). A bug fix has the label bug on its issue; other work that needs no PRD has ${NO_PRD}, and its description says why.`,
      }
    : { ok: true };
}

/** Whether a pull request has to name an issue at all, and if not, why. */
export function excused(pr) {
  if (pr.user?.type === "Bot") return "opened by a bot";
  if (labelled(pr, NO_ISSUE)) return `labelled ${NO_ISSUE}`;
  return null;
}

/**
 * What the check says. `find` gives the issue with a number, or null when there is none: GitHub
 * answers a pull request's number with an issue that has `pull_request`.
 */
export function checkPull(pr, repo, find) {
  const why = excused(pr);
  if (why) return { ok: true, says: `Needs no issue: ${why}.` };
  if (pr.created_at < CHECKED_FROM)
    return { ok: true, says: `Opened before ${CHECKED_FROM}, when the check began.` };
  const named = issuesNamed(pr.body, repo);
  const wrong = [];
  for (const n of named) {
    const issue = find(n);
    if (!issue) wrong.push(`#${n} does not exist`);
    else if (issue.pull_request) wrong.push(`#${n} is a pull request, not an issue`);
    else if (issue.state !== "open") wrong.push(`#${n} is already closed`);
    else return { ok: true, says: `Names issue #${n}.` };
  }
  return {
    ok: false,
    says: [
      named.length
        ? `This pull request names no open issue: ${wrong.join("; ")}.`
        : "This pull request names no issue.",
      'Add a line to its description: "Closes #12" for the issue it finishes, or "Part of #12" when more pull requests are to come.',
      `If there is no issue yet, open one first. If it truly needs none, say why in the description and add the label ${NO_ISSUE}.`,
    ].join(" "),
  };
}

const quiet = (item, now) => Math.floor((now - Date.parse(item.updated_at)) / DAY);

/** What the daily list holds, from the open pull requests and the open issues. */
export function findings({ pulls, issues, closed = [], repo, now }) {
  const building = issues.filter((i) => labelled(i, BUILDING));
  const named = new Set(pulls.flatMap((pr) => issuesNamed(pr.body, repo)));
  return {
    untracked: pulls.filter((pr) => !excused(pr) && !issuesNamed(pr.body, repo).length),
    stalled: building.filter((i) => !named.has(i.number) && quiet(i, now) >= QUIET_DAYS),
    quietPulls: pulls.filter((pr) => quiet(pr, now) >= QUIET_DAYS),
    epics: [...issues, ...closed].filter(epicProblem),
  };
}

/** A title as plain text: it cannot notify anyone, link anything or break the list. */
export function plain(title) {
  return title
    .replace(/[\r\n]+/g, " ")
    .replace(/[\\`*_~[\]<>|]/g, "\\$&")
    .replace(/[@#]/g, "$&\u200b")
    .replace(/:\/\//g, ":\u200b//");
}

/** The daily issue's text, or null when there is nothing to list. */
export function reportText(found, { repo, now }) {
  // redirect.github.com, because a plain link would leave a mention on each item listed, and a
  // mention can count as something new on it.
  const line = (kind) => (item) => {
    const url = `https://redirect.github.com/${repo}/${kind === "pull" ? kind : "issues"}/${item.number}`;
    const days = quiet(item, now);
    const since =
      days < 1 ? "changed today" : `nothing new for ${days} day${days === 1 ? "" : "s"}`;
    return `- [${item.number}](${url}) ${plain(item.title)} (${since}${item.draft ? ", draft" : ""})${kind === "epics" ? `: ${epicProblem(item)}` : ""}`;
  };
  const part = (heading, items, kind) =>
    items.length ? [`**${heading}**`, "", ...items.map(line(kind)), ""] : [];
  const lines = [
    ...part("Pull requests with no issue", found.untracked, "pull"),
    ...part("Being built, with no pull request and nothing new", found.stalled, "issues"),
    ...part("Pull requests gone quiet", found.quietPulls, "pull"),
    ...part("Epics whose lines and stage label disagree", found.epics, "epics"),
  ];
  if (!lines.length) return null;
  return [
    ...lines,
    `Quiet means nothing new for ${QUIET_DAYS} days or more. This list is rewritten once a day and closes when it is empty (ADR 1950).`,
  ].join("\n");
}

/** Open, rewrite, close or nothing, from the text and the report issues already open. */
export function decide(text, open) {
  if (text) return open.length ? { act: "rewrite", issue: open[0] } : { act: "open" };
  return open.length ? { act: "close", issues: open } : { act: "none" };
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
  return JSON.parse(run.stdout);
}
const write = (method, path, body) => gh(["-X", method, path, "--input", "-"], body);

/** Every page of a list. */
function all(path) {
  const items = [];
  for (let page = 1; ; page++) {
    const got = gh([`${path}&per_page=100&page=${page}`]);
    if (!got) throw new Error(`${path} was not found`);
    items.push(...got);
    if (got.length < 100) return items;
  }
}

function runPull(repo, number) {
  // Read now, not from the event, so that a re-run sees the description as it is.
  const pr = gh([`repos/${repo}/pulls/${number}`]);
  if (!pr) throw new Error(`Pull request ${number} was not found`);
  const find = (n) => gh([`repos/${repo}/issues/${n}`]);
  const said = checkPull(pr, repo, find);
  console.log(said.ok ? said.says : `::error title=No issue::${said.says}`);
  const files = all(`repos/${repo}/pulls/${number}/files?`);
  const epics = checkEpics(files, find);
  if (!epics.ok) console.log(`::error title=No epic::${epics.says}`);
  const parentOf = (n) => gh([`repos/${repo}/issues/${n}/parent`]);
  const order = checkOrder(pr, files, repo, find, parentOf);
  if (!order.ok) console.log(`::error title=No agreed PRD::${order.says}`);
  return said.ok && epics.ok && order.ok;
}

function runDaily(repo, dry) {
  const now = Date.now();
  const pulls = all(`repos/${repo}/pulls?state=open`);
  const issues = all(`repos/${repo}/issues?state=open`).filter((i) => !i.pull_request);
  // An epic closed before its last line is found here too.
  const closed = STAGES.flatMap((s) =>
    all(`repos/${repo}/issues?state=closed&labels=${encodeURIComponent(s)}`),
  );
  const text = reportText(findings({ pulls, issues, closed, repo, now }), { repo, now });
  const plan = decide(
    text,
    issues.filter((i) => labelled(i, REPORT)).map((i) => i.number),
  );
  console.log(`${plan.act}\n\n${text ?? "Nothing to list."}`);
  if (dry) return;
  if (plan.act === "open")
    write("POST", `repos/${repo}/issues`, { title: TITLE, body: text, labels: [REPORT] });
  if (plan.act === "rewrite") write("PATCH", `repos/${repo}/issues/${plan.issue}`, { body: text });
  if (plan.act === "close")
    for (const n of plan.issues)
      write("PATCH", `repos/${repo}/issues/${n}`, {
        state: "closed",
        body: "Nothing to list: every open pull request has an issue, none has gone quiet, and every epic's lines and label agree.",
      });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { REPO, PR, DRY_RUN } = process.env;
  const mode = process.argv[2];
  if (mode === "--pr" && REPO && /^\d+$/.test(PR ?? "")) {
    if (!runPull(REPO, PR)) process.exitCode = 1;
  } else if (mode === "--daily" && REPO) runDaily(REPO, DRY_RUN === "1");
  else {
    console.error("Usage: REPO=owner/name [PR=12] work-tracking.mjs --pr | --daily");
    process.exitCode = 2;
  }
}
