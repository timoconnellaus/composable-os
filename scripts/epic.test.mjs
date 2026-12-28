import assert from "node:assert/strict";
import { test } from "node:test";
import { epicJson, readProof, refusal } from "./epic.mjs";
import {
  epicProblem,
  newBody,
  onlyWords,
  packRecord,
  readSteps,
  readWaits,
  reviewIn,
  STEPS,
  stageFor,
  unanswered,
  writeStep,
  writeWaits,
} from "./epics.mjs";

const link = "https://github.com/o/r/pull/1";
/** A body with the first `count` lines ticked. */
const ticked = (count) =>
  STEPS.slice(0, count).reduce(
    (body, { name }, i) => writeStep(body, { n: i + 1, name, done: true, proof: link }),
    newBody("About."),
  );
const epic = (body, ...labels) => ({
  number: 9,
  title: "Classes",
  html_url: "https://github.com/o/r/issues/9",
  state: "open",
  body,
  labels: labels.map((name) => ({ name })),
});
const none = { issues: [], pulls: [] };

test("a new epic has eight lines, none done, and a tick keeps its proof", () => {
  const steps = readSteps(newBody("About."));
  assert.equal(steps.length, 8);
  assert.ok(steps.every((s) => !s.done && !s.proof));
  const one = readSteps(ticked(1))[0];
  assert.deepEqual(one, { n: 1, name: "PRD agreed", done: true, proof: link, note: null });
  assert.deepEqual(readSteps(ticked(1).replaceAll("\n", "\r\n"))[0], one);
});

test("a body with a line missing, renamed or out of order is not read", () => {
  const body = newBody("About.");
  assert.equal(readSteps(body.replace("- [ ] 7. Live\n", "")), null);
  assert.equal(readSteps(body.replace("7. Live", "7. Launched")), null);
  assert.equal(readSteps(null), null);
});

test("the stage follows the first line not done", () => {
  const at = (count) => stageFor(readSteps(ticked(count)), "epic: prd");
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7, 8].map(at),
    ["prd", "prd", "screens", "screens", "build", "build", "build", "deployed", "deployed"].map(
      (s) => `epic: ${s}`,
    ),
  );
  assert.equal(stageFor(readSteps(ticked(0)), "epic: not started"), "epic: not started");
});

test("an epic whose lines and label disagree is found", () => {
  assert.equal(epicProblem(epic(ticked(2), "epic: screens")), null);
  assert.equal(epicProblem(epic("Words", "building")), null);
  assert.match(epicProblem(epic(ticked(2), "epic: build")), /its lines say "epic: screens"/);
  assert.match(epicProblem(epic(ticked(2), "epic: screens", "epic: prd")), /two stage labels/);
  assert.match(epicProblem(epic("Words", "epic: prd")), /eight lines/);
  assert.match(epicProblem(epic(ticked(8), "epic: deployed")), /still open/);
  const skipped = writeStep(newBody("A"), { n: 3, name: STEPS[2].name, done: true, proof: link });
  assert.match(epicProblem(epic(skipped, "epic: prd")), /later line ticked/);
  const bare = newBody("A").replace("[ ] 1", "[x] 1");
  assert.match(epicProblem(epic(bare, "epic: prd")), /no proof/);
  const shut = { ...epic(ticked(2), "epic: screens"), state: "closed" };
  assert.match(epicProblem(shut), /closed and "Screens agreed" is not done/);
  assert.equal(epicProblem({ ...shut, state_reason: "not_planned" }), null);
});

test("a line is ticked only in order, and with proof", () => {
  assert.equal(refusal(readSteps(ticked(0)), 1, none), null);
  assert.match(refusal(readSteps(ticked(0)), 3, none), /comes after 1\. PRD agreed/);
  assert.match(refusal(readSteps(ticked(2)), 1, none), /already done/);
  assert.match(refusal(readSteps(ticked(8)), 8, none), /All eight/);
  assert.ok(readProof(1, link));
  assert.equal(readProof(1, "Tim said so"), null);
  assert.equal(readProof(1, "not needed: it is a small feature"), null);
  assert.equal(readProof(1, "https://a.test/x) [y](https://b.test"), null);
  assert.ok(readProof(2, "nothing to change"));
  assert.ok(readProof(3, "not needed: nobody sees this change"));
  assert.equal(readProof(7, "nothing to change"), null);
});

test("the build is not done while an issue under the epic is open, bugs and later work apart", () => {
  const steps = readSteps(ticked(4));
  const issue = (number, state, ...labels) => ({
    number,
    state,
    labels: labels.map((name) => ({ name })),
  });
  const at = (...issues) => refusal(steps, 5, { issues, pulls: [] });
  assert.match(at(issue(1, "closed"), issue(2, "open")), /#2/);
  assert.equal(at(issue(1, "closed"), issue(2, "open", "bug"), issue(3, "open", "later")), null);
});

test("reviews are answered when every pull request has one and nothing in it is open", () => {
  const steps = readSteps(ticked(5));
  const issues = [{ number: 1, state: "closed", labels: [] }];
  assert.match(refusal(steps, 6, { issues, pulls: [] }), /No merged pull request/);
  const pull = (more) => ({
    number: 7,
    state: "closed",
    needsReview: true,
    review: {},
    unanswered: { public: 0, private: 0, owner: 0 },
    ...more,
  });
  const at = (more) => refusal(steps, 6, { issues, pulls: [pull(more)] });
  assert.equal(at({}), null);
  assert.match(at({ state: "open" }), /No merged/);
  assert.match(at({ review: null }), /no review/);
  assert.equal(at({ review: null, needsReview: false }), null);
  assert.match(at({ geminiOwed: true }), /owes its Gemini review/);
  assert.match(at({ unread: 1 }), /changed after its review/);
  assert.match(refusal(steps, 6, none), /Nothing is under/);
  assert.match(at({ unanswered: { public: 1, private: 0 } }), /1 finding with/);
  assert.match(at({ unanswered: { public: 0, private: 2 } }), /2 findings with/);
});

test("a review counts only in the owner's own comment, and the last one wins", () => {
  const record = (findings) => packRecord({ findings, private: { count: 2, unanswered: 1 } });
  const comment = (body, author_association = "OWNER") => ({ id: 1, body, author_association });
  const tricky = [{ n: 1, title: "a --> b <!-- c" }];
  assert.equal(reviewIn([comment(record([]), "NONE")]), null);
  assert.equal(reviewIn([comment("Words")]), null);
  const read = reviewIn([comment(record([])), comment(`Words\n${record(tricky)}`)]);
  assert.deepEqual(read.findings, tricky);
  assert.deepEqual(unanswered(read), { public: 1, private: 1, owner: 0 });
  read.findings[0].answer = { is: "owner" };
  assert.deepEqual(unanswered(read), { public: 1, private: 1, owner: 1 });
  read.findings[0].answer = { is: "wrong", why: "x" };
  assert.deepEqual(unanswered(read), { public: 0, private: 1, owner: 0 });
});

test("what waits on the owner is one line that can be replaced and taken out", () => {
  const body = newBody("About.");
  const waiting = writeWaits(writeWaits(body, "First"), "Answer the\nquestions");
  assert.equal(readWaits(waiting), "Answer the questions");
  assert.equal(writeWaits(waiting, null), body);
  assert.ok(readSteps(waiting));
});

test("the dashboard gets a count of private findings and nothing else about them", () => {
  const pulls = [
    {
      number: 7,
      title: "Part one",
      url: link,
      state: "open",
      draft: false,
      review: { private: { count: 2, unanswered: 2, issue: "o/private#3" } },
      unanswered: { public: 1, private: 2, owner: 1 },
    },
  ];
  const issues = [{ state: "open" }, { state: "closed" }, { state: "closed" }];
  const told = epicJson(epic(writeWaits(ticked(4), "Look"), "epic: build"), issues, pulls);
  assert.deepEqual(told.subIssues, { open: 1, closed: 2 });
  assert.deepEqual(told.next, { n: 5, name: "Back end and tests built" });
  assert.deepEqual(told.unansweredFindings, { public: 1, private: 2 });
  assert.deepEqual(told.openPullRequests, [
    { number: 7, title: "Part one", url: link, draft: false },
  ]);
  assert.deepEqual(
    told.waitsOnOwner.map((w) => w.what),
    ["Look", "1 review finding to decide on #7"],
  );
  assert.doesNotMatch(JSON.stringify(told), /o\/private/);
});

test("only words, pictures and drawings need no review and no PRD", () => {
  const words = (...names) => onlyWords(names.map((filename) => ({ filename })));
  assert.equal(words("docs/a.md", ".kim/mockups/x.html", "README.md"), true);
  assert.equal(words("docs/a.md", "packs/x/a.ts"), false);
  assert.equal(words("packs/x/README.md"), false);
  assert.equal(words(".claude/skills/x/run.mjs"), false);
  assert.equal(words(), false);
  assert.equal(onlyWords([{ filename: "docs/a.md", previous_filename: "packs/x/a.ts" }]), false);
});
