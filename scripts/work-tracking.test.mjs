import assert from "node:assert/strict";
import { test } from "node:test";
import { newBody, STEPS, writeStep } from "./epics.mjs";
import {
  CHECKED_FROM,
  checkEpics,
  checkOrder,
  checkPull,
  decide,
  findings,
  issuesNamed,
  plain,
  reportText,
} from "./work-tracking.mjs";

const repo = "o/r.x";
const named = (body) => issuesNamed(body, repo);

test("an issue is named by GitHub's own closing words, or by 'Part of'", () => {
  assert.deepEqual(named("Words.\n\nCloses #12"), [12]);
  assert.deepEqual(named("fixes: #3, resolved #4 and part of #5. Closes #3"), [3, 4, 5]);
  assert.deepEqual(named("Closes o/r.x#7"), [7]);
  assert.deepEqual(named("Closes https://github.com/o/r.x/issues/8"), [8]);
});

test("a mention, another repository, a comment or an example names nothing", () => {
  assert.deepEqual(named("See #12. Follows #13."), []);
  assert.deepEqual(named("Closes other/repo#7 and closes o/rzx#7"), []);
  assert.deepEqual(named("<!-- Closes #1 -->\n`Closes #2`\n```\nCloses #3\n```"), []);
  assert.deepEqual(named("It discloses #4"), []);
  assert.deepEqual(named(null), []);
});

const pr = (more) => ({
  number: 1,
  title: "A change",
  body: "",
  user: { type: "User" },
  labels: [],
  created_at: "2027-01-02T00:00:00Z",
  updated_at: "2027-01-02T00:00:00Z",
  ...more,
});
const issues = {
  5: { state: "open" },
  6: { state: "closed" },
  7: { state: "open", pull_request: {} },
};
const check = (more) => checkPull(pr(more), repo, (n) => issues[n] ?? null);

test("a pull request passes when it names an open issue", () => {
  assert.equal(check({ body: "Closes #5" }).ok, true);
  assert.equal(check({ body: "Part of #5" }).ok, true);
  assert.equal(check({ body: "Closes #6, closes #5" }).ok, true);
});

test("a pull request that names none fails, and is told what to write", () => {
  const said = check({ body: "Words" });
  assert.equal(said.ok, false);
  assert.match(said.says, /names no issue\. Add a line to its description: "Closes #12"/);
  assert.match(check({ body: "Closes #6" }).says, /#6 is already closed/);
  assert.match(check({ body: "Closes #7" }).says, /#7 is a pull request/);
  assert.match(check({ body: "Closes #99" }).says, /#99 does not exist/);
});

test("one opened before the check, a bot's, and one labelled no-issue are let through", () => {
  assert.equal(check({ created_at: "2026-12-25T23:59:59Z" }).ok, true);
  assert.equal(check({ created_at: CHECKED_FROM }).ok, false);
  assert.equal(check({ user: { type: "Bot" } }).ok, true);
  assert.equal(check({ labels: [{ name: "no-issue" }] }).ok, true);
});

const now = Date.parse("2027-01-10T00:00:00Z");
const recent = "2027-01-09T12:00:00Z";
const old = "2027-01-07T00:00:00Z";

test("the daily list finds work with no issue and work gone quiet", () => {
  const found = findings({
    repo,
    now,
    pulls: [
      pr({ number: 1, updated_at: recent }),
      pr({ number: 2, updated_at: old, body: "Part of #20" }),
      pr({ number: 3, updated_at: recent, labels: [{ name: "no-issue" }] }),
    ],
    issues: [
      { number: 20, title: "Has a pull request", labels: [{ name: "building" }], updated_at: old },
      { number: 21, title: "Has none", labels: [{ name: "building" }], updated_at: old },
      { number: 23, title: "Waiting", labels: [], updated_at: old },
      { number: 24, title: "An epic", labels: [{ name: "epic: build" }], updated_at: old },
      { number: 22, title: "Just started", labels: [{ name: "building" }], updated_at: recent },
    ],
  });
  const numbers = Object.fromEntries(
    Object.entries(found).map(([k, items]) => [k, items.map((i) => i.number)]),
  );
  assert.deepEqual(numbers, { untracked: [1], stalled: [21], quietPulls: [2], epics: [24] });
  const text = reportText(found, { repo, now });
  assert.match(text, /- \[21\]\(https:\/\/redirect\.github\.com\/o\/r\.x\/issues\/21\) Has none/);
  assert.match(text, /\[2\]\(\S+\/pull\/2\) A change \(nothing new for 3 days\)/);
  assert.match(text, /\[1\]\(\S+\) A change \(changed today\)/);
  assert.match(text, /\/issues\/24\) An epic .*: does not have its eight lines/);
});

test("what is built under an epic waits for its PRD; everything else is let through", () => {
  const epic = (number, body) => ({ number, body, state: "open", labels: [{ name: "epic: prd" }] });
  const before = epic(30, newBody("About."));
  const after = epic(
    31,
    writeStep(before.body, { n: 1, name: STEPS[0].name, done: true, proof: "https://a.test" }),
  );
  const all = {
    30: before,
    31: after,
    40: { number: 40, labels: [] },
    41: { number: 41, labels: [] },
    42: { number: 42, labels: [] },
    43: { labels: [{ name: "bug" }] },
  };
  const parents = { 40: before, 41: after, 43: before };
  const order = (body, file = "packs/x/a.ts", more = {}, patch = "") =>
    checkOrder(
      pr({ body, ...more }),
      [{ filename: file, patch }],
      repo,
      (n) => all[n] ?? null,
      (n) => parents[n] ?? null,
    ).ok;
  assert.equal(order("Part of #40"), false);
  assert.equal(order("Part of #30"), false);
  assert.equal(order("Closes #42, part of #40"), false);
  assert.equal(order("Part of #41"), true);
  assert.equal(order("Closes #42"), true, "an issue under no epic");
  assert.equal(order("Closes #43"), true, "a bug");
  assert.equal(order("Part of #40", "docs/prds/x.md"), true, "the PRD itself");
  assert.equal(order("Part of #40", "a.ts", { labels: [{ name: "no-prd" }] }), true);
  parents[42] = { number: 40, labels: [] };
  assert.equal(order("Part of #42"), false, "two levels down");
  parents[42] = { number: 41, labels: [] };
  assert.equal(order("Part of #42"), true, "two levels down, and agreed");
  delete parents[42];
  all[31].body = all[31].body.replace(" ([proof](https://a.test))", "");
  assert.equal(order("Part of #41"), false, "ticked by hand, with no proof");
  all[31].body = after.body = writeStep(before.body, {
    ...STEPS[0],
    n: 1,
    done: true,
    proof: "https://a.test",
  });
  assert.equal(order("Closes #31"), false, "an epic is not closed by a pull request");
  const split = "@@\n+PRD:\n+epic #30\n";
  assert.equal(order("Closes #42", "docs/stages/300-x.md", {}, split), false);
  const spec = (n) => order("Closes #42", "docs/stages/300-x.md", {}, `@@\n+PRD: epic #${n}\n`);
  assert.equal(spec(31), true);
  assert.equal(spec(30), false);
  assert.equal(spec(42), false);
});

test("a PRD a pull request adds names an open epic", () => {
  const epics = {
    5: { state: "open", labels: [] },
    8: { state: "open", labels: [{ name: "epic: prd" }] },
  };
  const prd = (n, more) => [
    {
      filename: "docs/prds/x.md",
      status: "added",
      patch: `@@\n+# PRD: X\n+\n+Epic: #${n}\n`,
      ...more,
    },
  ];
  const ok = (files) => checkEpics(files, (n) => epics[n] ?? null).ok;
  assert.equal(ok(prd(8)), true);
  assert.equal(ok(prd(5)), false);
  assert.equal(ok(prd(9)), false);
  assert.equal(ok(prd(9, { filename: "docs/other.md" })), true);
  assert.equal(ok(prd(9, { status: "removed" })), true);
  assert.equal(ok(prd(9, { patch: "@@\n+More words.\n" })), true);
});

test("a title cannot notify anyone, link to an item or change the list", () => {
  const text = plain("Hi @someone, see #4 [x](https://a.test)\n- <b>");
  assert.doesNotMatch(text, /@someone|#4|https:\/\/|\n|(?<!\\)[[\]<>]/);
});

test("the report is opened once, rewritten while there is something, then closed", () => {
  assert.equal(
    reportText({ untracked: [], stalled: [], quietPulls: [], epics: [] }, { repo, now }),
    null,
  );
  assert.deepEqual(decide("text", []), { act: "open" });
  assert.deepEqual(decide("text", [4]), { act: "rewrite", issue: 4 });
  assert.deepEqual(decide(null, [4]), { act: "close", issues: [4] });
  assert.deepEqual(decide(null, []), { act: "none" });
});
