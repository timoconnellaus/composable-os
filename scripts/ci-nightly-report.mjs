#!/usr/bin/env node
// The nightly full suite's report (ADR 1170, .github/workflows/nightly.yml). When the suite
// fails, one open issue labelled `nightly-failure` says so: what failed, the run, and the commits
// since the last green night (where to look). A later failing night comments on that issue
// instead of opening another. When the suite passes, every open `nightly-failure` issue is closed.
//
// Run by the workflow's report job with: RESULT (the suite job's result), SHA, RUN_ID, REPO,
// GH_TOKEN. Needs the gh CLI.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const LABEL = "nightly-failure";
const COMMITS_MAX = 60;

/** What to do: comment, open, close or nothing, from the suite's result and the open issues. */
export function decide(result, open) {
  if (result === "success") return open.length ? { act: "close", issues: open } : { act: "none" };
  if (result !== "failure") return { act: "none" };
  return open.length ? { act: "comment", issue: open[0] } : { act: "open" };
}

/** The failing night's text: what failed, the run, and the commits since the last green night. */
export function failureText({ repo, sha, runUrl, lastGreen, failed, commits }) {
  const sha7 = sha.slice(0, 7);
  const lines = [
    `The nightly full suite failed on \`main\` at ${sha7} ([the run](${runUrl})).`,
    "",
    "Failed:",
    ...(failed.length ? failed.map((name) => `- ${name}`) : ["- (no job names: see the run)"]),
    "",
  ];
  if (!lastGreen) {
    lines.push("No earlier night passed, so there is no range to look in.");
  } else {
    const range = `${lastGreen.slice(0, 7)}...${sha7}`;
    lines.push(
      `Commits since the last green night ([${range}](https://github.com/${repo}/compare/${lastGreen}...${sha})):`,
      "",
      ...commits
        .slice(0, COMMITS_MAX)
        .map((c) => `- ${c.sha.slice(0, 7)} ${c.message.split("\n")[0]}`),
    );
    if (commits.length > COMMITS_MAX) lines.push(`- … and ${commits.length - COMMITS_MAX} more`);
    if (!commits.length) lines.push("- none: the same commit passed before (a flaky test?)");
  }
  lines.push(
    "",
    "Fixing main comes before other work (ADR 1170). A release needs a green night for its commit,",
    "or runs the full suite itself.",
  );
  return lines.join("\n");
}

function gh(args, { json = true } = {}) {
  const run = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`gh ${args.join(" ")} failed:\n${run.stderr}`);
  return json ? JSON.parse(run.stdout) : run.stdout;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { RESULT, SHA, RUN_ID, REPO } = process.env;
  const runUrl = `https://github.com/${REPO}/actions/runs/${RUN_ID}`;
  const open = gh([
    "issue",
    "list",
    "-R",
    REPO,
    "--label",
    LABEL,
    "--state",
    "open",
    "--json",
    "number",
  ]).map((i) => i.number);
  const plan = decide(RESULT, open);
  console.log(`suite: ${RESULT}; open ${LABEL} issues: ${open.join(", ") || "none"}; ${plan.act}`);
  if (plan.act === "close") {
    for (const n of plan.issues) {
      gh(
        [
          "issue",
          "close",
          String(n),
          "-R",
          REPO,
          "--comment",
          `The nightly full suite passed at ${SHA.slice(0, 7)} ([the run](${runUrl})).`,
        ],
        { json: false },
      );
    }
  } else if (plan.act === "comment" || plan.act === "open") {
    const greens = gh([
      "api",
      `repos/${REPO}/actions/workflows/nightly.yml/runs?status=success&branch=main&per_page=1`,
    ]);
    const lastGreen = greens.workflow_runs?.[0]?.head_sha ?? null;
    const jobs = gh(
      [
        "api",
        "--paginate",
        `repos/${REPO}/actions/runs/${RUN_ID}/jobs?per_page=100`,
        "--jq",
        ".jobs[]",
      ],
      { json: false },
    )
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));
    const failed = jobs.filter((j) => j.conclusion === "failure").map((j) => j.name);
    const commits =
      lastGreen && lastGreen !== SHA
        ? (gh(["api", `repos/${REPO}/compare/${lastGreen}...${SHA}`]).commits ?? []).map((c) => ({
            sha: c.sha,
            message: c.commit.message,
          }))
        : [];
    const body = failureText({ repo: REPO, sha: SHA, runUrl, lastGreen, failed, commits });
    if (plan.act === "comment") {
      gh(["issue", "comment", String(plan.issue), "-R", REPO, "--body", body], { json: false });
    } else {
      gh(
        [
          "label",
          "create",
          LABEL,
          "-R",
          REPO,
          "--force",
          "--color",
          "B60205",
          "--description",
          "The nightly full suite fails on main",
        ],
        { json: false },
      );
      gh(
        [
          "issue",
          "create",
          "-R",
          REPO,
          "--label",
          LABEL,
          "--title",
          "The nightly full suite fails on main",
          "--body",
          body,
        ],
        { json: false },
      );
    }
  }
}
