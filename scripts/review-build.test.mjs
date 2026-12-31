import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewIn, unanswered, unpackRecord } from "./epics.mjs";
import {
  addFindings,
  isGenerated,
  keepPrivate,
  privateCounts,
  readAnswer,
  readReview,
  recordText,
  unwritten,
  weekLeft,
} from "./review-build.mjs";

const finding = (more) => ({
  title: "The count is wrong",
  file: "packs/x/a.ts",
  line: 4,
  kind: "bug",
  severity: "serious",
  what: "It counts twice.",
  see: "Add one, see two.",
  ...more,
});
const review = (...findings) => ({ summary: "Fine.", lines: [], findings });
const empty = { by: [], findings: [] };

test("a review missing a part of a finding is refused", () => {
  assert.equal(readReview(JSON.stringify(review(finding()))).findings.length, 1);
  assert.throws(() => readReview("{}"), /no findings list/);
  assert.throws(() => readReview(review(finding({ see: undefined }))), /no see/);
  assert.throws(() => readReview(review(finding({ kind: "Security" }))), /kind is one of/);
  const lines = [{ line: "People can cancel", verdict: "missing", where: "-" }];
  assert.equal(unwritten({ ...review(finding({ kind: "missed" })), lines }).length, 1);
  const named = [{ ...lines[0], finding: "The count is wrong" }];
  assert.equal(unwritten({ ...review(finding()), lines: named }).length, 0);
  const kept = { findings: [finding({ kind: "security" })] };
  assert.equal(keepPrivate(review(finding()), kept).findings[0].kind, "security");
});

test("findings are numbered across reviewers, and a second look keeps answers", () => {
  const first = addFindings(empty, [
    ["opus", review(finding())],
    ["gemini", review(finding(), finding({ title: "Another" }))],
  ]);
  assert.deepEqual(
    first.findings.map((f) => [f.n, f.by]),
    [
      [1, "opus"],
      [2, "gemini"],
      [3, "gemini"],
    ],
  );
  first.findings[1].answer = { is: "later", issue: 5 };
  const again = addFindings(first, [["gemini", review(finding(), finding({ title: "New" }))]]);
  assert.equal(again.findings.length, 4);
  assert.deepEqual(again.findings[1].answer, { is: "later", issue: 5 });
  assert.deepEqual(again.by, ["opus", "gemini"]);
  again.findings[1].answer = { is: "fixed", commit: "abcdef1" };
  const found = [["gemini", review(finding())]];
  assert.ok(
    addFindings(again, found, undefined).findings[1].answer,
    "the same review, posted twice",
  );
  assert.equal(addFindings(again, found, "later").findings[1].answer, undefined, "found again");
  const open = addFindings(empty, [["opus", review(finding())]], "one");
  const seen = addFindings(open, [["opus", review(finding())]], "two");
  assert.equal(
    seen.findings[0].at,
    "two",
    "a fix has to come after the last commit it was seen in",
  );
});

test("an answer holds what proves it", () => {
  const exists = (kind, id) => (kind === "commit" ? id === "abcdef1" : id === 12);
  const say = (words, more, agreed) => readAnswer(finding(more), words, exists, agreed);
  const refused = (...args) => say(...args) instanceof Error;
  assert.deepEqual(say(["fixed", "abcdef1"]), { is: "fixed", commit: "abcdef1" });
  assert.ok(refused(["fixed", "1234567"]));
  assert.ok(refused(["fixed"]));
  assert.ok(refused(["wrong", "no it isn't"]));
  assert.equal(say(["wrong", "It is counted once, at line 9."]).is, "wrong");
  assert.deepEqual(say(["later", "#12"]), { is: "later", issue: 12 });
  assert.ok(refused(["later", "13"]));
  assert.ok(refused(["later", "12"], { kind: "missed" }));
  assert.equal(say(["later", "12"], { kind: "missed" }, true).is, "later");
  for (const kind of ["security", "privacy", "money"]) {
    assert.ok(refused(["wrong", "The host refuses it at line 9."], { kind }));
    assert.equal(say(["wrong", "The host refuses it at line 9."], { kind }, true).is, "wrong");
  }
  assert.ok(refused(["skip"]));
});

test("the comment reads back as it was written, and cannot notify anyone", () => {
  const odd = finding({ title: "Ask @someone about #4 --> <b>", what: "See <!-- this -->" });
  const text = recordText(addFindings(empty, [["opus", review(odd)]]));
  const [visible] = text.split("<!-- review-build:");
  assert.doesNotMatch(visible, /@someone|#4|<b>/);
  assert.match(visible, /1 without an answer/);
  const read = reviewIn([{ id: 1, body: text, author_association: "OWNER" }]);
  assert.equal(read.findings[0].title, odd.title);
});

test("the public comment has only the count of what is kept private", () => {
  const kept = addFindings(empty, [
    ["gemini", review(finding({ kind: "security", title: "Anyone can read it" }))],
  ]);
  const text = recordText({ ...empty, by: ["opus"], private: privateCounts(kept, 3) });
  assert.match(text, /1 more kept privately, 1 without an answer/);
  assert.doesNotMatch(text, /Anyone can read it|products/);
  assert.deepEqual(unanswered(unpackRecord(text)), { public: 0, private: 1, owner: 0 });
  kept.findings[0].answer = { is: "fixed", commit: "abcdef1" };
  assert.equal(privateCounts(kept, 3).unanswered, 0);
});

test("generated files are left out of the diff, and hand-written ones are not", () => {
  for (const f of ["pnpm-lock.yaml", "packages/core/api/v1/staff.json", "apps/docs/public/x.webp"])
    assert.ok(isGenerated(f), f);
  for (const f of ["packages/core/src/a.ts", "apps/docs/src/content/docs/index.md", "package.json"])
    assert.ok(!isGenerated(f), f);
});

test("the week's limit is read from what agy prints", () => {
  assert.equal(weekLeft("Gemini Models\tWeekly Limit Remaining\t98%\t2027-01-04"), 98);
  assert.ok(Number.isNaN(weekLeft("Please sign in")));
});
