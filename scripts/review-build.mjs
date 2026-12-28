#!/usr/bin/env node
// The review of a built pull request (skills/review-build): one by a fresh Opus agent, one by
// Gemini through Antigravity, from the same brief, and an answer to every finding.
//
//   pnpm review:build prepare <pr> [--prd <file>]  a throwaway copy with the brief and the change
//   pnpm review:build gemini <pr> [--again]        Gemini reads the copy, writes out/gemini.json
//   pnpm review:build post <pr>                    number the findings and put them on the pull request
//   pnpm review:build answer <pr> <finding> fixed <commit> | wrong "<why>" | later <issue> | owner "<question>"
//   pnpm review:build status <pr>                  what is left; sets the status on the newest commit
//
// `prepare` and `gemini` with --local change nothing on GitHub. Security, privacy and money
// findings go to an issue in the private repository; the pull request gets only their count.
// Needs the gh CLI, and `agy` (Antigravity) signed in.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ANSWERS,
  isEpic,
  labelled,
  packRecord,
  reviewIn,
  unanswered,
  unpackRecord,
} from "./epics.mjs";
import { issuesNamed, plain } from "./work-tracking.mjs";

const REPO = process.env.COS_REPO ?? "timoconnellaus/composable-os";
const PRIVATE_REPO = "Composable-OS/products";
const MODEL = process.env.COS_REVIEW_MODEL ?? "gemini-helium-high";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILL = join(ROOT, "skills", "review-build");
const OWED = "gemini-owed";
const PRIVATE_KINDS = ["security", "privacy", "money"];
const GENERATED =
  /^(?:pnpm-lock\.yaml|packages\/core\/api\/|apps\/docs\/public\/|apps\/docs\/src\/content\/docs\/(?:reference\/|packs\/[\w-]+\/(?:tools|data-model)\.md)|products\/test\/__snapshots__\/)|\.(?:png|jpe?g|webp|snap)$|\.gen\.\w+$/;

export const isGenerated = (file) => GENERATED.test(file);
export const isPrivate = (finding) => PRIVATE_KINDS.includes(finding.kind);
const place = (pr) => join(homedir(), ".cos", "reviews", String(pr));

/** A review as a model gave it, or an Error saying what is wrong with it. */
export function readReview(text) {
  const review = typeof text === "string" ? JSON.parse(text) : text;
  if (!Array.isArray(review?.findings) || !Array.isArray(review.lines))
    throw new Error("The review has no findings list or no lines list.");
  for (const f of review.findings)
    for (const key of ["title", "file", "line", "kind", "severity", "what", "see"])
      if (f[key] === undefined) throw new Error(`A finding has no ${key}: ${JSON.stringify(f)}`);
  return review;
}

/** Add reviews to a record. Findings already in it keep their numbers and answers. */
export function addFindings(record, reviews) {
  const findings = [...record.findings];
  const has = new Set(findings.map((f) => `${f.by} ${f.file} ${f.title}`));
  for (const [by, review] of reviews)
    for (const f of review.findings) {
      if (has.has(`${by} ${f.file} ${f.title}`)) continue;
      findings.push({ n: findings.length + 1, by, ...f });
    }
  return { ...record, findings, by: [...new Set([...record.by, ...reviews.map(([by]) => by)])] };
}

/** What an answer has to hold, or why it can't be taken. `exists` asks GitHub. */
export function readAnswer(finding, [is, ...words], exists, ownerAgreed = false) {
  const said = words.join(" ").trim();
  if (is === "fixed")
    return exists("commit", said)
      ? { is, commit: said }
      : new Error(`No commit ${said || "given"}.`);
  if (is === "wrong") {
    if (said.split(/\s+/).length < 5)
      return new Error("Say what proves it wrong. For a test: what you broke, and that it failed.");
    if (isPrivate(finding) && !ownerAgreed)
      return new Error(
        "A security, privacy or money finding is only wrong if the owner agrees: --owner-agreed",
      );
    return { is, why: said };
  }
  if (is === "later") {
    const issue = Number(/^#?(\d+)$/.exec(said)?.[1]);
    if (!issue || !exists("issue", issue)) return new Error("Name the open issue it is left to.");
    if (finding.kind === "missed" && !ownerAgreed)
      return new Error(
        "Something the PRD promised is left for later only if the owner agrees: --owner-agreed",
      );
    return { is, issue };
  }
  if (is === "owner" && said) return { is, question: said };
  return new Error(
    'Answer with fixed <commit>, wrong "<why>", later <issue> or owner "<question>".',
  );
}

const NAMES = { opus: "Opus", gemini: "Gemini" };
function answerText(answer) {
  if (answer?.is === "fixed") return `Fixed in ${answer.commit}.`;
  if (answer?.is === "wrong") return `Wrong: ${plain(answer.why)}`;
  if (answer?.is === "later") return `Later: #${answer.issue}.`;
  if (answer?.is === "owner") return `Waits on the owner: ${plain(answer.question)}`;
  return "**No answer yet.**";
}

/** The comment (or the private issue) a record is kept in: readable, with the record inside. */
export function recordText(record) {
  const left = unanswered(record);
  const total = left.public + left.private;
  const lines = [
    `**Review by ${record.by.map((b) => NAMES[b] ?? b).join(" and ") || "nobody yet"}.** ${
      total ? `${total} without an answer.` : "Every finding has an answer."
    }`,
    "",
    ...record.findings.map(
      (f) =>
        `${f.n}. **${plain(f.title)}** (${f.severity}, ${NAMES[f.by] ?? f.by}) \`${f.file}:${f.line}\`\n   ${plain(f.what)}\n   To see it: ${plain(f.see)}\n   ${answerText(f.answer)}`,
    ),
  ];
  if (record.private?.count)
    lines.push(
      "",
      `${record.private.count} more kept privately, ${left.private} without an answer.`,
    );
  if (!record.findings.length && !record.private?.count) lines.push("Nothing found.");
  return `${lines.join("\n")}\n\n${packRecord(record)}`;
}

/** The counts the public record holds for the private one. */
export const privateCounts = (kept, issue) => {
  const { public: left, owner } = unanswered({ findings: kept.findings });
  return { count: kept.findings.length, unanswered: left, owner, issue };
};

/** `agy usage` as the percentage of the week that is left. */
export const weekLeft = (text) => Number(/Weekly Limit Remaining\s+(\d+)%/.exec(text)?.[1] ?? NaN);

// ---- Doing it ----

function sh(command, args, options = {}) {
  const run = spawnSync(command, args, {
    encoding: "utf8",
    cwd: ROOT,
    maxBuffer: 512 * 1024 * 1024,
    ...options,
  });
  if (run.error) throw run.error;
  if (run.status !== 0)
    throw new Error(`${command} ${args.slice(0, 4).join(" ")} failed:\n${run.stderr}`);
  return run.stdout;
}
function gh(args, input) {
  try {
    const out = sh("gh", ["api", ...args], input ? { input: JSON.stringify(input) } : {});
    return out.trim() ? JSON.parse(out) : null;
  } catch (error) {
    if (/HTTP (404|410|422)/.test(error.message)) return null;
    throw error;
  }
}
function send(method, path, body) {
  const done = gh(["-X", method, path, "--input", "-"], body);
  if (!done) throw new Error(`GitHub refused ${method} ${path}`);
  return done;
}
const all = (path) => (gh([`${path}?per_page=100`, "--paginate", "--slurp"]) ?? []).flat();

function readPull(n) {
  const pr = gh([`repos/${REPO}/pulls/${n}`]);
  if (!pr) throw new Error(`No pull request ${n}.`);
  if (pr.head.repo?.full_name !== REPO)
    throw new Error(`#${n} comes from another repository. Its text is not given to a model here.`);
  return pr;
}

function prepare(n, prdFile) {
  const pr = readPull(n);
  const dir = place(n);
  const copy = join(dir, "copy");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "out"), { recursive: true });
  mkdirSync(copy);
  sh("git", ["fetch", "--quiet", `https://github.com/${REPO}.git`, `pull/${n}/head`, pr.base.ref]);
  const head = pr.head.sha;
  const base = sh("git", ["merge-base", pr.base.sha, head]).trim();
  const tar = join(dir, "copy.tar");
  sh("git", ["archive", "-o", tar, head]);
  sh("tar", ["-xf", tar, "-C", copy]);
  rmSync(tar);

  const about = join(copy, "REVIEW");
  mkdirSync(about);
  const put = (name, text) => writeFileSync(join(about, name), text);
  const files = sh("git", ["diff", "--name-only", base, head]).trim().split("\n");
  put("files.txt", files.map((f) => (isGenerated(f) ? `${f} (generated)` : f)).join("\n"));
  put("diff.patch", sh("git", ["diff", base, head, "--", ...files.filter((f) => !isGenerated(f))]));
  const said = [];
  let prd = prdFile;
  for (const issue of issuesNamed(pr.body, REPO)
    .map((i) => gh([`repos/${REPO}/issues/${i}`]))
    .filter(Boolean)) {
    const epic = isEpic(issue) ? null : gh([`repos/${REPO}/issues/${issue.number}/parent`]);
    for (const i of [issue, epic].filter(Boolean)) {
      said.push(`# ${isEpic(i) ? "Epic" : "Issue"} #${i.number}: ${i.title}\n\n${i.body ?? ""}`);
      const named = /docs\/prds\/[\w-]+\.md/.exec(i.body ?? "")?.[0];
      if (!prd && named && existsSync(join(copy, named))) prd = join(copy, named);
    }
  }
  put("issues.md", said.join("\n\n") || "It names no issue.");
  if (prd) cpSync(prd, join(about, "prd.md"));
  const checks = gh([`repos/${REPO}/commits/${head}/check-runs?per_page=100`])?.check_runs ?? [];
  put(
    "checks.txt",
    checks.map((c) => `${c.name}: ${c.conclusion ?? c.status}`).join("\n") || "None ran.",
  );
  cpSync(join(SKILL, "brief.md"), join(dir, "brief.md"));
  writeFileSync(join(dir, "head"), head);
  console.log(`${dir}\nThe Opus review goes in ${join(dir, "out", "opus.json")}`);
}

const usageLeft = () => {
  const run = spawnSync("agy", ["usage"], { encoding: "utf8", input: "", timeout: 60_000 });
  return weekLeft(run.stdout ?? "");
};

function askGemini(dir, prompt, conversation) {
  // Only what it needs to start: nothing else in this session's environment is its business.
  const { HOME, PATH, LANG, TERM, TMPDIR, USER } = process.env;
  const run = spawnSync(
    "agy",
    [
      ["--model", MODEL],
      ["--mode", "plan"],
      "--sandbox",
      ["--output-format", "json"],
      ["--json-schema", join(SKILL, "schema.json")],
      ["--print-timeout", "40m"],
      conversation ? ["--conversation", conversation] : [],
      ["-p", prompt],
    ].flat(),
    {
      cwd: join(dir, "copy"),
      env: { HOME, PATH, LANG, TERM, TMPDIR, USER },
      encoding: "utf8",
      input: "",
      timeout: 45 * 60_000,
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  writeFileSync(join(dir, "out", "gemini.raw.json"), run.stdout ?? "");
  writeFileSync(join(dir, "out", "gemini.log"), run.stderr ?? "");
  if (run.status !== 0)
    throw new Error(run.error?.message ?? (run.stderr || run.stdout).slice(-800));
  const reply = JSON.parse(run.stdout);
  if (reply.status !== "SUCCESS")
    throw new Error(`It ended as ${reply.status}: ${reply.error ?? ""}`);
  try {
    const text = reply.structured_output ?? /\{[\s\S]*\}/.exec(reply.response)?.[0];
    return { review: readReview(text ?? "{}"), reply };
  } catch (error) {
    // It has already read the change: carry on from there, as reading it again costs the most.
    throw Object.assign(error, { conversation: reply.conversation_id });
  }
}

function gemini(n, { again, local }) {
  const dir = place(n);
  if (!existsSync(join(dir, "copy")))
    throw new Error(`Prepare it first: pnpm review:build prepare ${n}`);
  const brief = readFileSync(join(dir, "brief.md"), "utf8");
  const second = again
    ? "\n\nThis is a second look: serious findings from the first were fixed. Check those fixes and what they touched, not the whole change again.\n"
    : "";
  const tools =
    "You can only read files, by path. There is no shell and no search: a command is refused and ends your turn. Read what you need, then give the review.";
  const prompt = `${brief}${second}\n\nYour current folder is \`copy/\`. ${tools} Start with REVIEW/files.txt.`;
  const before = usageLeft();
  let got;
  let failed;
  for (let go = 0; go < 2 && !got; go++)
    try {
      got = failed?.conversation
        ? askGemini(dir, `${tools} Carry on from where you were.`, failed.conversation)
        : askGemini(dir, prompt);
    } catch (error) {
      failed = error;
    }
  if (!got) {
    if (!local) send("POST", `repos/${REPO}/issues/${n}/labels`, { labels: [OWED] });
    throw new Error(
      `Gemini gave no review after two tries: ${failed.message}\n${local ? "" : `#${n} is labelled ${OWED}.`}`,
    );
  }
  const after = usageLeft();
  writeFileSync(join(dir, "out", "gemini.json"), JSON.stringify(got.review, null, 2));
  if (!local) gh(["-X", "DELETE", `repos/${REPO}/issues/${n}/labels/${OWED}`]);
  const { usage, duration_seconds: seconds, num_turns: turns } = got.reply;
  console.log(
    JSON.stringify({
      model: MODEL,
      seconds,
      turns,
      usage,
      weekLeftBefore: before,
      weekLeftAfter: after,
    }),
  );
  console.log(`${got.review.findings.length} findings\n${got.review.summary}`);
}

const comments = (n) => all(`repos/${REPO}/issues/${n}/comments`);
const readPrivate = (issue) =>
  issue ? unpackRecord(gh([`repos/${PRIVATE_REPO}/issues/${issue}`])?.body) : null;

function setStatus(pr, record) {
  const { public: open, private: kept } = unanswered(record);
  const owed = labelled(pr, OWED) || !record.by.includes("gemini");
  const left = open + kept;
  send("POST", `repos/${REPO}/statuses/${pr.head.sha}`, {
    context: "Review answered",
    state: left || owed ? "pending" : "success",
    description: left
      ? `${left} finding${left === 1 ? "" : "s"} without an answer`
      : owed
        ? "Gemini's review is still to come"
        : "Every finding has an answer",
  });
}

function saveRecord(pr, found, record) {
  const { id, url: _, ...kept } = { ...found, ...record };
  const body = recordText(kept);
  if (id) send("PATCH", `repos/${REPO}/issues/comments/${id}`, { body });
  else send("POST", `repos/${REPO}/issues/${pr.number}/comments`, { body });
  setStatus(pr, kept);
  const left = unanswered(kept);
  console.log(`${left.public + left.private} without an answer (${left.private} private).`);
}

function post(n) {
  const pr = readPull(n);
  const dir = place(n);
  if (readFileSync(join(dir, "head"), "utf8") !== pr.head.sha)
    console.log("The pull request has changed since it was reviewed.");
  const reviews = ["opus", "gemini"]
    .filter((by) => existsSync(join(dir, "out", `${by}.json`)))
    .map((by) => [by, readReview(readFileSync(join(dir, "out", `${by}.json`), "utf8"))]);
  if (!reviews.some(([by]) => by === "opus")) throw new Error("The Opus review is not there yet.");
  const only = (keep) =>
    reviews.map(([by, r]) => [by, { ...r, findings: r.findings.filter(keep) }]);
  const found = reviewIn(comments(n));
  const record = addFindings(
    found ?? { by: [], findings: [] },
    only((f) => !isPrivate(f)),
  );

  let issue = found?.private?.issue;
  const kept = addFindings(readPrivate(issue) ?? { by: [], findings: [] }, only(isPrivate));
  if (kept.findings.length) {
    const body = `From the review of ${pr.html_url}\n\n${recordText(kept)}`;
    if (issue) send("PATCH", `repos/${PRIVATE_REPO}/issues/${issue}`, { body });
    else {
      const title = `Review findings on ${REPO} pull request ${n}`;
      issue = send("POST", `repos/${PRIVATE_REPO}/issues`, { title, body }).number;
    }
    record.private = privateCounts(kept, issue);
  }
  saveRecord(pr, found, record);
}

function answer(n, which, words, ownerAgreed) {
  const pr = readPull(n);
  const found = reviewIn(comments(n));
  if (!found) throw new Error(`#${n} has no review yet.`);
  const [, hidden, number] = /^(p?)(\d+)$/.exec(which ?? "") ?? [];
  const issue = found.private?.issue;
  const record = hidden ? readPrivate(issue) : found;
  const finding = record?.findings.find((f) => f.n === Number(number));
  if (!finding) throw new Error(`No finding ${which}. A private one is p1, p2 and so on.`);
  const exists = (kind, id) => {
    if (kind === "commit")
      return /^[0-9a-f]{7,40}$/.test(id) && !!gh([`repos/${REPO}/commits/${id}`]);
    const it = gh([`repos/${hidden ? PRIVATE_REPO : REPO}/issues/${id}`]);
    return it?.state === "open" && !it.pull_request;
  };
  const said = readAnswer(finding, words, exists, ownerAgreed);
  if (said instanceof Error) throw said;
  finding.answer = said;
  if (hidden) {
    const body = `From the review of ${pr.html_url}\n\n${recordText(record)}`;
    const closed = unanswered(record).public === 0 ? { state: "closed" } : {};
    send("PATCH", `repos/${PRIVATE_REPO}/issues/${issue}`, { body, ...closed });
    found.private = privateCounts(record, issue);
  }
  saveRecord(pr, found, {});
}

function status(n) {
  const pr = readPull(n);
  const found = reviewIn(comments(n));
  if (!found) return console.log(`#${n} has no review yet.`);
  setStatus(pr, found);
  for (const f of found.findings.filter((one) => !ANSWERS.includes(one.answer?.is)))
    console.log(`${f.n}. ${f.title} (${f.file}:${f.line}) ${f.answer ? "waits on the owner" : ""}`);
  const left = unanswered(found);
  console.log(`${left.public + left.private} without an answer (${left.private} private).`);
}

function main(argv) {
  const flags = argv.filter((a) => a.startsWith("--"));
  const prd = argv.includes("--prd") ? argv[argv.indexOf("--prd") + 1] : null;
  const [command, n, ...rest] = argv.filter((a) => !a.startsWith("--") && a !== prd);
  if (!/^\d+$/.test(n ?? "")) throw new Error("Usage: see scripts/review-build.mjs.");
  if (command === "prepare") return prepare(n, prd);
  if (command === "gemini")
    return gemini(n, { again: flags.includes("--again"), local: flags.includes("--local") });
  if (command === "post") return post(n);
  if (command === "answer")
    return answer(n, rest[0], rest.slice(1), flags.includes("--owner-agreed"));
  if (command === "status") return status(n);
  throw new Error("Usage: see scripts/review-build.mjs.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
