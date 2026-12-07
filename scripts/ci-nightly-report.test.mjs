import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, failureText } from "./ci-nightly-report.mjs";

test("a failing night opens an issue, or comments on the one open", () => {
  assert.deepEqual(decide("failure", []), { act: "open" });
  assert.deepEqual(decide("failure", [12, 15]), { act: "comment", issue: 12 });
});

test("a green night closes every open issue, and a cancelled one does nothing", () => {
  assert.deepEqual(decide("success", [12, 15]), { act: "close", issues: [12, 15] });
  assert.deepEqual(decide("success", []), { act: "none" });
  assert.deepEqual(decide("cancelled", [12]), { act: "none" });
});

const base = {
  repo: "o/r",
  sha: "bbbbbbbbbbbb",
  runUrl: "https://example.test/run",
  failed: ["Full suite / Unit runner"],
};

test("the text names what failed and the commits since the last green night", () => {
  const text = failureText({
    ...base,
    lastGreen: "aaaaaaaaaaaa",
    commits: [{ sha: "cccccccccccc", message: "Stage 1: a thing\n\nbody" }],
  });
  assert.match(text, /failed on `main` at bbbbbbb/);
  assert.match(text, /- Full suite \/ Unit runner/);
  assert.match(text, /compare\/aaaaaaaaaaaa\.\.\.bbbbbbbbbbbb/);
  assert.match(text, /- ccccccc Stage 1: a thing$/m);
  assert.doesNotMatch(text, /body/);
});

test("with no green night yet, or no new commit, the text says so", () => {
  assert.match(failureText({ ...base, lastGreen: null, commits: [] }), /No earlier night passed/);
  assert.match(
    failureText({ ...base, lastGreen: "aaaaaaaaaaaa", commits: [] }),
    /none: the same commit passed before/,
  );
});

test("a long range is cut, saying how many more", () => {
  const commits = Array.from({ length: 70 }, (_, i) => ({
    sha: `${i}`.padStart(12, "0"),
    message: "m",
  }));
  assert.match(failureText({ ...base, lastGreen: "aaaaaaaaaaaa", commits }), /… and 10 more/);
});
