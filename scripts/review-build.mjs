#!/usr/bin/env node
// The review of a built pull request (skills/review-build): one by a fresh Opus agent, one by
// Gemini through Antigravity, from the same brief, and an answer to every finding.
//
//   pnpm review:build prepare <pr> [--prd <file>]  a throwaway copy with the brief and the change
//   pnpm review:build gemini <pr> [--again]        Gemini reads the copy, writes out/gemini.json
//   pnpm review:build post <pr> [--checked] [--opus-only]  show what would be public; --checked posts it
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
  cleanMerge,
  isEpic,
  labelled,
  PRIVATE_REPO,
  packRecord,
  reviewIn,
  unanswered,
  unpackRecord,
  unread,
} from "./epics.mjs";
import { issuesNamed, plain } from "./work-tracking.mjs";

const REPO = process.env.COS_REPO ?? "timoconnellaus/composable-os";
const MODEL = process.env.COS_REVIEW_MODEL ?? "gemini-helium-medium";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILL = join(ROOT, "skills", "review-build");
const OWED = "gemini-owed";
const PRIVATE_KINDS = ["security", "privacy", "money"];
const SCHEMA = JSON.parse(readFileSync(join(SKILL, "schema.json"), "utf8"));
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
  const { properties } = SCHEMA.properties.findings.items;
  for (const f of review.findings) {
    for (const key of ["title", "file", "line", "kind", "severity", "what", "see"])
      if (f[key] === undefined) throw new Error(`A finding has no ${key}: ${JSON.stringify(f)}`);
    // A misspelt kind would put a private finding on the public pull request.
    for (const key of ["kind", "severity"])
      if (!properties[key].enum.includes(f[key]))
        throw new Error(`${key} is one of ${properties[key].enum.join(", ")}, not "${f[key]}".`);
  }
  return review;
}

/**
 * The promises a review calls missing without a finding for each. They may be a private PRD's own
 * words, so they are not made into findings here: whoever posts the review writes one.
 */
export const unwritten = (review) =>
  review.lines.filter(
    (l) => l.verdict === "missing" && !review.findings.some((f) => f.title === l.finding),
  );

/** A finding that matches a private one is private too, whatever this review calls it. */
export const keepPrivate = (review, kept) => ({
  ...review,
  findings: review.findings.map((f) => {
    const had = kept.findings.find((o) => o.file === f.file && o.title === f.title);
    return had ? { ...f, kind: had.kind } : f;
  }),
});

/**
 * Add reviews of one commit to a record. Findings already in it keep their numbers and answers,
 * except one answered "fixed" that a review of a later commit finds again. One found again was
 * there at that later commit, so only a commit after it can be the fix.
 */
export function addFindings(record, reviews, at) {
  const findings = record.findings.map((f) => ({ ...f }));
  for (const [by, review] of reviews)
    for (const f of review.findings) {
      const had = findings.find((o) => o.by === by && o.file === f.file && o.title === f.title);
      if (!had) findings.push({ n: findings.length + 1, by, at, ...f });
      else if ((!had.answer || had.answer.is === "fixed") && had.at !== at)
        Object.assign(had, f, { at, answer: undefined });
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
        `${f.n}. **${plain(f.title)}** (${f.severity}, ${NAMES[f.by] ?? f.by}) \`${String(f.file).replace(/[^\w./@ ()[\]+-]/g, "")}:${f.line}\`\n   ${plain(f.what)}\n   To see it: ${plain(f.see)}\n   ${answerText(f.answer)}`,
    ),
  ];
  if (record.private?.count)
    lines.push(
      "",
      `${record.private.count} more kept privately, ${left.private} without an answer.`,
    );
  if (!record.findings.length && !record.private?.count) lines.push("Nothing found.");
  if (record.cantTell)
    lines.push("", `${record.cantTell} promised could not be judged from the code.`);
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
  const written = files.filter((f) => !isGenerated(f));
  // With no file named, git would give them all.
  put("diff.patch", written.length ? sh("git", ["diff", base, head, "--", ...written]) : "");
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
    ? `\n\nThis is a second look: findings from the first were fixed. Check those fixes and what they touched, not the whole change again. If one is not fixed, give it again with the same file and title.\n\n${fixedBefore(n)}\n`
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

/** What a second look is told was fixed. A private finding of Opus's is not given to Gemini. */
function fixedBefore(n) {
  const found = reviewIn(comments(n));
  const kept = readPrivate(found?.private?.issue)?.findings.filter((f) => f.by === "gemini");
  return [...(found?.findings ?? []), ...(kept ?? [])]
    .filter((f) => f.answer?.is === "fixed")
    .map((f) => `- ${f.title} (${f.file}:${f.line}), fixed in ${f.answer.commit}. ${f.what}`)
    .join("\n");
}

const comments = (n) => all(`repos/${REPO}/issues/${n}/comments`);
const readPrivate = (issue) =>
  issue ? unpackRecord(gh([`repos/${PRIVATE_REPO}/issues/${issue}`])?.body) : null;

const commitsOf = (n) => all(`repos/${REPO}/pulls/${n}/commits`);

function setStatus(pr, record) {
  const { public: open, private: kept } = unanswered(record);
  const hidden = readPrivate(record.private?.issue)?.findings ?? [];
  const owed = !record.opusOnly && (labelled(pr, OWED) || !record.by.includes("gemini"));
  const left = open + kept;
  const later = unread(record.read, [...record.findings, ...hidden], commitsOf(pr.number), (c) =>
    cleanMerge(REPO, c),
  ).length;
  send("POST", `repos/${REPO}/statuses/${pr.head.sha}`, {
    context: "Review answered",
    state: left || later || owed ? "pending" : "success",
    description: left
      ? `${left} finding${left === 1 ? "" : "s"} without an answer`
      : later
        ? `${later} commit${later === 1 ? "" : "s"} since the review that no answer names`
        : owed
          ? "Gemini's review is still to come"
          : "Every finding has an answer",
  });
  if (later) console.log(`${later} commits since the review that no answer names: look again.`);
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

function post(n, { checked, opusOnly }) {
  const pr = readPull(n);
  const dir = place(n);
  const at = readFileSync(join(dir, "head"), "utf8");
  const reviews = ["opus", "gemini"]
    .filter((by) => existsSync(join(dir, "out", `${by}.json`)))
    .map((by) => [by, readReview(readFileSync(join(dir, "out", `${by}.json`), "utf8"))]);
  const found = reviewIn(comments(n));
  if (!reviews.length || !(found ?? { by: reviews.map(([by]) => by) }).by.includes("opus"))
    throw new Error("The Opus review is not there yet.");
  for (const [by, r] of reviews)
    if (unwritten(r).length)
      throw new Error(
        `The ${NAMES[by]} review calls these missing and has no finding for them:\n${unwritten(r)
          .map((l) => `- ${l.line}`)
          .join(
            "\n",
          )}\nAdd one for each to ${join(dir, "out", `${by}.json`)}, in words that can be public, and put its title in the line's "finding".`,
      );
  let issue = found?.private?.issue;
  const before = readPrivate(issue) ?? { by: [], findings: [] };
  if (issue && !before.by.length) throw new Error("The private findings could not be read.");
  // The other reviewer may have seen the same thing in this same post and called it a bug.
  const secret = [...before.findings, ...reviews.flatMap(([, r]) => r.findings.filter(isPrivate))];
  const only = (keep) =>
    reviews.map(([by, r]) => {
      const held = keepPrivate(r, { findings: secret });
      return [by, { ...held, findings: held.findings.filter(keep) }];
    });
  const record = addFindings(
    found ?? { by: [], findings: [] },
    only((f) => !isPrivate(f)),
    at,
  );
  record.read = [...new Set([...(record.read ?? []), at])];
  if (opusOnly) record.opusOnly = true;
  record.cantTell = reviews
    .flatMap(([, r]) => r.lines)
    .filter((l) => l.verdict === "cant-tell").length;
  const kept = addFindings(before, only(isPrivate), at);
  if (!checked) {
    const { id: _, url: __, ...shown } = record;
    console.log(recordText(shown).split("\n\n<!-- ")[0]);
    for (const f of record.findings.filter((f) => secret.some((s) => s.file === f.file)))
      console.log(
        `\nLook hard at ${f.n}: ${f.file} has a private finding too. If they are the same thing, change its kind.`,
      );
    return console.log(
      `\nThat is what would be public, and ${kept.findings.length} would be private. If any of it tells a stranger how to get at something, is about money, or quotes a private PRD, change it in ${join(dir, "out")} first: its kind to security, privacy or money, or its words. Then: pnpm review:build post ${n} --checked`,
    );
  }
  if (kept.findings.length) {
    const body = `From the review of ${pr.html_url}\n\n${recordText(kept)}`;
    if (issue) {
      const open = unanswered(kept).public ? { state: "open" } : {};
      send("PATCH", `repos/${PRIVATE_REPO}/issues/${issue}`, { body, ...open });
    } else {
      const title = `Review findings on ${REPO} pull request ${n}`;
      issue = send("POST", `repos/${PRIVATE_REPO}/issues`, { title, body }).number;
    }
    record.private = privateCounts(kept, issue);
  }
  if (reviews.some(([by]) => by === "gemini") && labelled(pr, OWED)) {
    gh(["-X", "DELETE", `repos/${REPO}/issues/${n}/labels/${OWED}`]);
    pr.labels = pr.labels.filter((l) => l.name !== OWED);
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
    if (kind === "commit") {
      if (!/^[0-9a-f]{7,40}$/.test(id)) return false;
      if (unread([finding.at], [], commitsOf(n)).some((c) => c.sha.startsWith(id))) return true;
      // Or one that reached main after it was merged.
      const since = pr.merged_at && gh([`repos/${REPO}/compare/${pr.merge_commit_sha}...${id}`]);
      const main =
        since?.status === "ahead" && gh([`repos/${REPO}/compare/${id}...${pr.base.ref}`]);
      return ["ahead", "identical"].includes(main?.status);
    }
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
  if (command === "post")
    return post(n, {
      checked: flags.includes("--checked"),
      opusOnly: flags.includes("--opus-only"),
    });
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
