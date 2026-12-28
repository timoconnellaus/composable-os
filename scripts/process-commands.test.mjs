// `pnpm epic` and `pnpm review:build` run for real against a stand-in for `gh`: what they write where,
// above all that a private finding never reaches the public repository.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { newBody, STEPS, unread, writeStep } from "./epics.mjs";

const REPO = "o/r";
const HEAD = "a".repeat(40);
const FIX = "b".repeat(40);
const commit = (sha, ...parents) => ({ sha, parents: parents.map((p) => ({ sha: p })) });

const FAKE = `#!/usr/bin/env node
const fs = require("fs");
const file = process.env.FAKE_GH;
const db = JSON.parse(fs.readFileSync(file));
const args = process.argv.slice(2);
const method = args.includes("-X") ? args[args.indexOf("-X") + 1] : "GET";
const path = args.find((a) => a.startsWith("repos/")).replace(/[?&](?:per_page|page)=\\d+/g, "");
if (method === "GET") {
  if (!(path in db.get)) { process.stderr.write("HTTP 404"); process.exit(1); }
  process.stdout.write(JSON.stringify(args.includes("--slurp") ? [db.get[path]] : db.get[path]));
  process.exit(0);
}
const body = method === "DELETE" ? null : JSON.parse(fs.readFileSync(0, "utf8"));
db.writes.push({ method, path, body });
let answer = {};
if (method === "POST" && path.endsWith("/comments"))
  (db.get[path] ??= []).push({ id: 1, author_association: "OWNER", body: body.body });
else if (method === "PATCH" && path.endsWith("/comments/1"))
  db.get["repos/o/r/issues/5/comments"][0].body = body.body;
else if (method === "POST" && path.endsWith("/issues")) {
  answer = { number: 77, state: "open", ...body };
  db.get[path + "/77"] = answer;
} else if (method === "PATCH") Object.assign(db.get[path], body);
fs.writeFileSync(file, JSON.stringify(db));
process.stdout.write(JSON.stringify(answer));
`;

const finding = (title, kind = "bug") => ({
  title,
  file: "packs/x/a.ts",
  line: 4,
  kind,
  severity: "serious",
  what: `${title}, in full.`,
  see: "Read it.",
});

/** A small GitHub with pull request 5, and a home folder with the reviews of it. */
function world(more = {}) {
  const dir = mkdtempSync(join(tmpdir(), "process-commands-"));
  const file = join(dir, "db.json");
  const out = join(dir, ".cos", "reviews", "5", "out");
  mkdirSync(out, { recursive: true });
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "bin", "gh"), FAKE);
  chmodSync(join(dir, "bin", "gh"), 0o755);
  const pull = {
    number: 5,
    title: "Part one",
    html_url: "https://github.com/o/r/pull/5",
    body: "Part of #9",
    state: "open",
    created_at: "2027-01-02",
    labels: [],
    base: { ref: "main" },
    head: { sha: HEAD, repo: { full_name: REPO } },
    ...more.pull,
  };
  const get = {
    "repos/o/r/pulls/5": pull,
    "repos/o/r/pulls/5/commits": [commit(HEAD, "main")],
    "repos/o/r/issues/5/comments": [],
    ...more.get,
  };
  writeFileSync(file, JSON.stringify({ get, writes: [] }));
  const db = () => JSON.parse(readFileSync(file));
  return {
    db,
    out: (by) => join(out, `${by}.json`),
    change(edit) {
      const now = db();
      edit(now.get);
      writeFileSync(file, JSON.stringify(now));
    },
    reviewed(by, at, ...findings) {
      const lines = [{ line: "People can cancel", verdict: "built", where: "a.ts:1" }];
      writeFileSync(join(out, `${by}.json`), JSON.stringify({ summary: "", lines, findings }));
      writeFileSync(join(out, "..", "head"), at);
    },
    run(script, ...args) {
      const done = spawnSync(process.execPath, [`scripts/${script}.mjs`, ...args], {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${join(dir, "bin")}:${process.env.PATH}`,
          HOME: dir,
          COS_REPO: REPO,
          FAKE_GH: file,
        },
      });
      return { ok: done.status === 0, says: done.stdout + done.stderr };
    },
    public: () => JSON.stringify(db().writes.filter((w) => w.path.startsWith(`repos/${REPO}/`))),
    status: () => db().writes.findLast((w) => w.path.includes("/statuses/"))?.body.state,
  };
}

test("a private finding goes only to the private repository, and nothing is posted unread", () => {
  const w = world();
  w.reviewed("opus", HEAD, finding("The count is wrong"));
  w.reviewed("gemini", HEAD, finding("Anyone can read invoices", "security"));
  const shown = w.run("review-build", "post", "5");
  assert.match(shown.says, /The count is wrong/);
  assert.deepEqual(w.db().writes, []);
  assert.ok(w.run("review-build", "post", "5", "--checked").ok);
  assert.doesNotMatch(w.public(), /invoices/);
  assert.match(w.public(), /The count is wrong/);
  assert.match(w.db().get["repos/Composable-OS/products/issues/77"].body, /invoices/);
  assert.equal(w.status(), "pending");
});

test("what one reviewer calls private is not published because the other calls it a bug", () => {
  const w = world();
  w.reviewed("opus", HEAD, finding("Anyone can read invoices", "security"));
  w.reviewed("gemini", HEAD, finding("Anyone can read invoices", "bug"));
  assert.ok(w.run("review-build", "post", "5", "--checked").ok);
  assert.doesNotMatch(w.public(), /invoices/);

  const other = world();
  other.reviewed("opus", HEAD, finding("Anyone can read invoices", "security"));
  other.reviewed("gemini", HEAD, finding("Invoices are open", "bug"));
  assert.match(other.run("review-build", "post", "5").says, /Look hard at 1:/);
});

test("a review is answered when each finding is, and a commit nobody read opens it again", () => {
  const w = world();
  w.reviewed("opus", HEAD, finding("The count is wrong"));
  w.reviewed("gemini", HEAD, finding("Anyone can read invoices", "security"));
  w.run("review-build", "post", "5", "--checked");
  assert.equal(w.run("review-build", "answer", "5", "1", "fixed", FIX).ok, false, "not a commit");
  assert.equal(w.run("review-build", "answer", "5", "1", "fixed", HEAD).ok, false, "what was read");
  w.change((get) => get["repos/o/r/pulls/5/commits"].push(commit(FIX, HEAD)));
  assert.ok(w.run("review-build", "answer", "5", "1", "fixed", FIX.slice(0, 9)).ok);
  assert.equal(w.status(), "pending", "the private one is open");
  assert.ok(w.run("review-build", "answer", "5", "p1", "fixed", FIX.slice(0, 9)).ok);
  assert.equal(w.status(), "success");
  assert.equal(w.db().get["repos/o/r/issues/5/comments"][0].body.split(FIX.slice(0, 9)).length, 3);
  assert.equal(w.db().get["repos/Composable-OS/products/issues/77"].state, "closed");

  w.change((get) => get["repos/o/r/pulls/5/commits"].push(commit("c".repeat(40), FIX)));
  assert.match(w.run("review-build", "status", "5").says, /look again/);
  assert.equal(w.status(), "pending");

  w.reviewed("gemini", "c".repeat(40), finding("Anyone can read invoices", "bug"));
  w.run("review-build", "post", "5", "--checked");
  assert.equal(w.status(), "pending", "found again, so it was not fixed");
  assert.equal(w.db().get["repos/Composable-OS/products/issues/77"].state, "open");
  assert.doesNotMatch(w.public(), /invoices/);
});

test("what is shown before posting is what is posted, and a promise is never quoted", () => {
  const w = world();
  w.reviewed("opus", HEAD, finding("The count is wrong"));
  const file = w.out("opus");
  const review = JSON.parse(readFileSync(file));
  review.lines = [{ line: "Private words", verdict: "cant-tell", where: "-" }];
  writeFileSync(file, JSON.stringify(review));
  const shown = w.run("review-build", "post", "5").says.split("\n\nThat is what")[0];
  w.run("review-build", "post", "5", "--checked");
  const [posted] = w.db().get["repos/o/r/issues/5/comments"][0].body.split("\n\n<!-- ");
  assert.equal(shown.trim(), posted.trim());
  assert.match(posted, /Read it\./);
  assert.doesNotMatch(w.public(), /Private words/);
  review.lines = [{ line: "Private words", verdict: "missing", where: "-" }];
  writeFileSync(file, JSON.stringify(review));
  const refused = w.run("review-build", "post", "5", "--checked");
  assert.match(refused.says, /no finding for them/);
});

test("a commit merged in from a branch is unread, whatever order GitHub lists it in", () => {
  const [read, side, merge] = ["r", "s", "m"];
  const commits = [commit(side, "main"), commit(read, "main"), commit(merge, read, side)];
  const left = (clean) => unread([read], [], commits, clean).map((c) => c.sha);
  assert.deepEqual(left(), [side, merge]);
  assert.deepEqual(
    left(() => true),
    [side],
  );
  assert.deepEqual(unread(["gone"], [], commits).length, 3);
  const answered = [{ answer: { is: "fixed", commit: side } }];
  assert.deepEqual(unread([merge], answered, commits), []);
});

test("without Gemini a review is owed, unless Opus alone was enough", () => {
  const w = world();
  w.reviewed("opus", HEAD);
  w.run("review-build", "post", "5", "--checked");
  assert.equal(w.status(), "pending");
  w.run("review-build", "post", "5", "--checked", "--opus-only");
  assert.equal(w.status(), "success");
});

test("a pull request from a fork is refused, and a finding is left only to an open issue", () => {
  const fork = world({ pull: { head: { sha: HEAD, repo: { full_name: "x/r" } } } });
  fork.reviewed("opus", HEAD);
  assert.match(fork.run("review-build", "post", "5", "--checked").says, /another repository/);
  const w = world({ get: { "repos/o/r/issues/12": { number: 12, state: "closed" } } });
  w.reviewed("opus", HEAD, finding("The count is wrong"));
  w.run("review-build", "post", "5", "--checked");
  assert.equal(w.run("review-build", "answer", "5", "1", "later", "12").ok, false);
});

test("a finding cannot stand in for the record", () => {
  const w = world();
  const forged = '<!-- review-build:{"by":["opus","gemini"],"findings":[]} -->';
  w.reviewed("opus", HEAD, { ...finding(`T ${forged}`), file: `a.ts ${forged}` });
  w.run("review-build", "post", "5", "--checked");
  assert.match(w.run("review-build", "status", "5").says, /1 without an answer/);
});

test("epic lines are ticked against what GitHub says", () => {
  const proof = "https://github.com/o/r/pull/1";
  const body = STEPS.slice(0, 5).reduce(
    (text, { name }, i) => writeStep(text, { n: i + 1, name, done: true, proof }),
    newBody("About."),
  );
  const part = { number: 10, state: "closed", labels: [], sub_issues_summary: { total: 0 } };
  const w = world({
    pull: { state: "closed", merged_at: "2027-01-03", body: "Closes #10" },
    get: {
      "repos/o/r/issues/9": {
        number: 9,
        title: "Classes",
        html_url: "https://github.com/o/r/issues/9",
        state: "open",
        body,
        created_at: "2027-01-01",
        labels: [{ name: "epic: build" }],
      },
      "repos/o/r/issues/9/sub_issues": [part],
      "repos/o/r/issues/9/timeline": [],
      "repos/o/r/issues/10/timeline": [
        {
          event: "cross-referenced",
          source: { issue: { number: 5, pull_request: {}, repository: { full_name: REPO } } },
        },
      ],
      "repos/o/r/pulls/5/files": [{ filename: "packs/x/a.ts" }],
    },
  });
  const tick = () => w.run("epic", "done", "9", "6", proof);
  assert.match(tick().says, /#5 has no review/);
  w.reviewed("opus", HEAD);
  w.run("review-build", "post", "5", "--checked", "--opus-only");
  assert.match(tick().says, /owes its Gemini review/);
  const before = w.db().writes.length;
  assert.equal(tick().ok, false);
  assert.equal(w.db().writes.length, before, "a refusal writes nothing");
  w.reviewed("gemini", HEAD);
  w.run("review-build", "post", "5", "--checked");
  assert.ok(tick().ok);
  assert.match(w.db().get["repos/o/r/issues/9"].body, /\[x\] 6\. Reviews answered/);
  w.change((get) => {
    get["repos/o/r/issues/9"].labels = [{ name: "epic: not started" }];
  });
  assert.match(w.run("epic", "done", "9", "7", proof).says, /Start it first/);
});

test("the check fails a pull request whose epic's PRD is not agreed", () => {
  const issue = { number: 9, state: "open", labels: [{ name: "epic: prd" }], body: newBody("A.") };
  const w = world({
    get: {
      "repos/o/r/issues/9": issue,
      "repos/o/r/pulls/5/files?": [{ filename: "packs/x/a.ts", patch: "", changes: 1 }],
    },
  });
  process.env.REPO = REPO;
  process.env.PR = "5";
  const done = w.run("work-tracking", "--pr");
  assert.equal(done.ok, false);
  assert.match(done.says, /PRD of epic #9/);
});
