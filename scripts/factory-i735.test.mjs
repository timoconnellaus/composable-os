// Issue #735: the builder proves each new test can fail on the wrong branch before it sends
// `built`, lists each test with the break it caught in the PR body, and the verifier checks that
// list against the diff. These read the role briefs the factory puts into each session's prompt.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const roles = join(root, "docs", "factory", "roles");

// Markdown to plain, lower-case words on one line, so the checks hold whatever the wrapping,
// emphasis or quoting.
function plain(md) {
  return md
    .replace(/[*_`>]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const builder = plain(readFileSync(join(roles, "builder.md"), "utf8"));
const verifier = plain(readFileSync(join(roles, "verifier.md"), "utf8"));

function sentences(text) {
  return text.split(/(?<=[.!?:;])\s+/);
}

function someSentence(text, ...patterns) {
  return sentences(text).find((s) => patterns.every((p) => p.test(s)));
}

// What the builder does before it finishes: from "Run before you finish" to the `built` event.
function finishing() {
  const start = builder.indexOf("run before you finish");
  assert.ok(start >= 0, "builder.md still has its 'Run before you finish' step");
  const end = builder.indexOf("built --pr", start);
  assert.ok(end > start, "builder.md still ends the station with `factory event <id> built --pr`");
  return builder.slice(start, end);
}

test("1. Given a builder about to finish, when it reads 'Run before you finish', then it is told to prove each new test can fail, besides lint, typecheck and the area's tests", () => {
  const part = finishing();
  assert.match(part, /pnpm lint/, "lint is still run before finishing");
  assert.match(part, /pnpm typecheck/, "typecheck is still run before finishing");
  assert.match(
    part,
    /(prove|show|check|make sure)[^.]{0,60}\b(each|every)\b[^.]{0,30}\btests?\b[^.]{0,40}\b(can|could|would|does|do|will)\s+fail/,
    "the finishing step tells the builder to prove each new test can fail",
  );
});

test("2. Given a behaviour a new test covers, when the builder prepares to finish, then it names the wrong branch the test guards against (the seam skipped, the context value ignored, the default used, the other reader)", () => {
  const part = finishing();
  assert.match(part, /wrong branch/, "the builder names the wrong branch each test guards against");
  const kinds = [
    [/\bseam\b/, "the seam skipped"],
    [/ignor/, "the context value ignored"],
    [/\bdefault\b/, "the default used"],
    [/\breader\b/, "the other reader"],
  ];
  const missing = kinds.filter(([p]) => !p.test(part)).map(([, name]) => name);
  assert.ok(
    missing.length <= 1,
    `the brief gives the kinds of wrong branch as examples; missing: ${missing.join(", ")}`,
  );
});

test("3. Given a named wrong branch, when the builder checks the test, then it breaks the code that way, runs the test, sees it fail and undoes the break", () => {
  const part = finishing();
  assert.match(part, /\bbreak\b/, "the builder breaks the code the wrong way");
  assert.match(
    part,
    /(run|rerun|re-run)[^.]{0,40}\btest\b|\btest\b[^.]{0,30}\b(fail|go red|goes red)/,
    "the builder runs the test against the break",
  );
  assert.match(
    part,
    /(see|watch|confirm|check)[^.]{0,20}\b(it|the test|they|them)\b[^.]{0,10}\b(fail|go red)/,
    "the builder sees the test fail",
  );
  assert.match(
    part,
    /\b(undo|undoes|revert|reverts|put back|restore|restores|remove|removes)\b[^.]{0,20}\b(the )?break/,
    "the builder undoes the break afterwards",
  );
});

test("4. Given a value that is also the default or the fallback (AUD and USD print 70 the same), when the builder picks test data, then it uses data that differs on each side: a non-default value", () => {
  const part = finishing();
  assert.match(
    part,
    /non-?default|not (the|a) default|isn'?t (the|a) default|other than the default/,
    "the brief asks for a value that is not the default",
  );
  assert.match(
    part,
    /differ|tells? the cases apart|tell (the cases|them) apart/,
    "the brief asks for data that differs on each side",
  );
});

test("5. Given a read that only the writer has made, when the builder picks test data, then it adds a second reader who is not the writer", () => {
  const part = finishing();
  assert.match(
    part,
    /(second|another|other|different) (reader|user|person)[^.]{0,40}not the writer|not the writer|(second|another|other|different) reader/,
    "the brief asks for a reader who is not the writer",
  );
});

test("6. Given a behaviour where order matters, when the builder picks test data, then it uses two records, not one", () => {
  const part = finishing();
  assert.match(
    part,
    /(two|more than one|several) records[^.]{0,40}order|order (matters|counts)/,
    "the brief asks for two records where order matters",
  );
});

test("7. Given the builder's new tests, when it opens the PR, then the PR body lists each test with the break it caught", () => {
  const found = someSentence(
    builder,
    /\bpr\b|pull request/,
    /\b(list|name|names|lists)\b/,
    /\btests?\b/,
    /\bbreak\b/,
  );
  assert.ok(
    found,
    "builder.md tells the builder to list, in the PR body, each test with the break it caught",
  );
});

test("8. Given a test the builder couldn't make fail, when it finishes, then that is a finding and it fixes the test's data rather than sending it as it is", () => {
  const part = finishing();
  const found = someSentence(
    part,
    /(couldn'?t|could not|can'?t|cannot|won'?t|doesn'?t|does not|didn'?t|did not|never)\b[^.]{0,30}\bfail/,
    /finding|fix (its|the|that test'?s?|their) data|change (its|the) data/,
  );
  assert.ok(found, "a test that can't be made to fail is a finding, and its data is fixed");
});

test("9. Given a PR from the builder, when the verifier reads the diff, then it checks the PR's list of tests and breaks against the diff, and still names a case the data can't tell apart", () => {
  assert.match(
    verifier,
    /name the case it can'?t tell apart|name the case[^.]{0,30}can'?t tell apart/,
    "the verifier still names the case a test can't tell apart",
  );
  const found = someSentence(
    verifier,
    /\bbreaks?\b/,
    /\b(list|listed|lists)\b|pr body|pr description/,
  );
  assert.ok(found, "verifier.md checks the PR's list of tests and the break each caught");
});

test("10. Given a PR whose new tests have no break listed, when the verifier reads it, then it bounces it (a finding)", () => {
  const found = someSentence(
    verifier,
    /\bbreaks?\b/,
    /\b(no|without|missing|not|none|lacks?)\b/,
    /bounce|verify-fail|finding|fail/,
  );
  assert.ok(found, "verifier.md bounces a PR whose new tests have no break listed");
});
