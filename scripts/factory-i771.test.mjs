// Factory item i771 (issue #771): when a contract's scenarios stop in their shared set-up on main,
// the contract runs a temporary copy without the item's new calls, until every set-up call main
// already has passes, compares the set-up with an existing test of the area, and restores the real
// scenarios before `contract-ok`. These read step 5 of the contract's role brief.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const brief = readFileSync(join(root, "docs", "factory", "roles", "contract.md"), "utf8");

// Markdown to plain, lower-case words on one line, whatever the wrapping, emphasis or quoting.
function plain(md) {
  return md
    .replace(/[*_`>]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

// Step 5 of the numbered steps: from "5." up to step 6.
function stepFive() {
  const lines = brief.split("\n");
  const start = lines.findIndex((l) => /^5\.\s/.test(l));
  assert.ok(start >= 0, "contract.md still has a step 5");
  const end = lines.findIndex((l, i) => i > start && /^6\.\s/.test(l));
  assert.ok(end > start, "contract.md still has a step 6 after step 5");
  return plain(lines.slice(start, end).join("\n"));
}

const sentences = (text) => text.split(/(?<=[.!?:;])\s+/);
const someSentence = (text, ...patterns) =>
  sentences(text).find((s) => patterns.every((p) => p.test(s)));

test("1. Given the contract checking its scenarios, when it reads step 5, then it still runs them on main, wants them to fail for the right reason, and rewrites one that passes", () => {
  const step = stepFive();
  assert.match(step, /factory scenarios <id>? --sha main/);
  assert.match(step, /fail for the right reason/);
  assert.match(step, /passes before the build tests nothing/);
});

test("2. Given scenarios that fail in their shared set-up on main, when the contract reads step 5, then it is told such a failure proves nothing about the lines after it", () => {
  const step = stepFive();
  assert.ok(
    someSentence(
      step,
      /fail(ure|s|ing)?\b/,
      /set-?up/,
      /proves? nothing|proves? little|says? nothing|shows? nothing|tells? (you )?nothing/,
      /\b(after|follow|later|rest|beyond)/,
    ),
    `step 5 says a failure in set-up proves nothing about what follows it:\n${step}`,
  );
});

test("3. Given the examples stop in set-up, even on something this item adds, when the contract reads step 5, then it runs a temporary copy on main with the item's new calls taken out", () => {
  const step = stepFive();
  assert.match(
    step,
    /even (on|at|when|if|where)[^.]{0,60}\b(this|the) item adds/,
    "step 5 covers a set-up stopped on something the item itself adds",
  );
  const sentence = someSentence(
    step,
    /\b(temporary|throwaway|scratch)\b[^.]{0,20}\bcopy\b|\bcopy\b[^.]{0,40}\btemporar/,
    /\bmain\b/,
    /\bnew\b[^.]{0,40}\bcalls?\b|\bcalls?\b[^.]{0,40}\bnew\b/,
    /taken out|removed|left out|without|stripped|commented out|cut/,
  );
  assert.ok(
    sentence,
    `step 5 says to run a temporary copy on main without the item's new calls:\n${step}`,
  );
});

test("4. Given that temporary copy, when it still stops in set-up, then the contract repeats until every set-up call main already has passes", () => {
  const step = stepFive();
  assert.ok(
    someSentence(
      step,
      /\brepeat|\bagain\b|\buntil\b/,
      /\b(every|each|all)\b[^.]{0,30}set-?up calls?|set-?up calls?[^.]{0,30}\b(every|each|all)\b/,
      /main already (has|have)|already on main|main has already/,
      /\bpass(es|ed)?\b/,
    ),
    `step 5 says to repeat until every set-up call main already has passes:\n${step}`,
  );
});

test("5. Given a scenario's set-up, when the contract checks it, then it compares it with an existing test of the same area and its beforeAll", () => {
  const step = stepFive();
  const sentence = someSentence(
    step,
    /compar|check[^.]{0,20}against|match/,
    /set-?up/,
    /existing test|test (already )?on main|an? (existing|current) [^.]{0,20}test/,
    /same area|that area|the area/,
  );
  assert.ok(
    sentence,
    `step 5 says to compare the set-up with an existing test of the area:\n${step}`,
  );
  assert.match(step, /beforeall/, "step 5 points at the existing test's beforeAll");
});

test("6. Given quotes or invoices, when the contract compares set-up, then step 5 names the currency and tax settings an existing test sets (the no_currency miss of s35-6)", () => {
  const step = stepFive();
  assert.ok(
    someSentence(step, /quotes?|invoices?/, /currency/, /\btax\b/),
    `step 5 names the currency and tax settings for quotes and invoices:\n${step}`,
  );
});

test("7. Given the temporary copy has done its job, when the contract hands over, then it restores the real scenarios before contract-ok", () => {
  const step = stepFive();
  assert.ok(
    someSentence(
      step,
      /restore|put back|bring back|reinstate|return to/,
      /\b(real|original|full)\b[^.]{0,20}scenarios/,
      /before[^.]{0,20}contract-ok/,
    ),
    `step 5 says to restore the real scenarios before contract-ok:\n${step}`,
  );
});

test("8. Given the new guidance, when the contract reads its brief, then it sits in step 5 alone and the steps around it keep their numbers", () => {
  const plainBrief = plain(brief);
  const steps = brief
    .split("\n")
    .filter((l) => /^\d+\.\s/.test(l))
    .map((l) => Number(l.match(/^(\d+)\./)[1]));
  assert.deepEqual(steps, [1, 2, 3, 4, 5, 6, 7, 8, 9], "the brief keeps its nine numbered steps");
  const copies = plainBrief.match(/proves? nothing about/g) ?? [];
  assert.ok(copies.length <= 1, "the guidance is written once, not repeated in another step");
  assert.match(stepFive(), /proves? nothing about|proves? little about|says? nothing about/);
});
