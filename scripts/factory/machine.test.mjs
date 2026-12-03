import assert from "node:assert/strict";
import { test } from "node:test";
import {
  apply,
  LIMITS,
  newItem,
  order,
  role,
  TransitionError,
  troubles,
  verifierModel,
} from "./machine.mjs";

const SHA = "a1b2c3d";
const SHA2 = "e4f5a6b";
const step = (extra = {}) =>
  newItem({
    id: "s91-2",
    kind: "step",
    title: "Setup at install",
    source: { stage: 91, step: 2 },
    ...extra,
  });
const run = (item, ...events) =>
  events.reduce((i, e) => apply(i, typeof e === "string" ? { type: e } : e), item);
const toVerify = (extra) => run(step(extra), "start", "contract-ok", "built");

test("a clean item goes from queued to done", () => {
  const i = run(
    toVerify(),
    { type: "verify-pass", sha: SHA },
    { type: "ci-passed", sha: SHA },
    { type: "merged", sha: SHA },
  );
  assert.equal(i.station, "done");
  assert.equal(i.verdict.sha, SHA);
  assert.equal(i.bounces, 0);
});

test("drift holds the item for the owner at the contract", () => {
  const i = run(step(), "start", { type: "contract-drift", detail: "predates ADR 1160" });
  assert.equal(i.station, "contract");
  assert.match(i.waiting.reason, /ADR 1160/);
  assert.equal(apply(i, { type: "resolve" }).waiting, null);
});

test("the verifier may bounce an item twice; the third time it waits for the owner", () => {
  let i = toVerify();
  for (let n = 1; n <= LIMITS.bounces; n++) {
    i = run(i, "verify-fail");
    assert.equal(i.station, "build");
    i = run(i, "built");
  }
  i = run(i, "verify-fail");
  assert.equal(i.station, "verify");
  assert.match(i.waiting.reason, /stuck/);
});

test("a verdict needs a commit", () => {
  assert.throws(() => apply(toVerify(), { type: "verify-pass" }), TransitionError);
});

test("CI green on a commit the verifier never saw sends it back to verify", () => {
  const i = run(toVerify(), { type: "verify-pass", sha: SHA }, { type: "ci-passed", sha: SHA2 });
  assert.equal(i.station, "verify");
  assert.equal(i.verdict, null);
});

test("a CI fix is verified again, and the fourth failure waits for the owner", () => {
  let i = run(toVerify(), { type: "verify-pass", sha: SHA });
  for (let n = 1; n <= LIMITS.ciFixes; n++) {
    i = run(i, "ci-failed");
    assert.equal(i.station, "ci-fix");
    i = run(i, { type: "fixed", sha: SHA2 });
    assert.equal(i.station, "verify");
    assert.equal(i.verdict, null);
    i = run(i, { type: "verify-pass", sha: SHA2 });
  }
  i = run(i, "ci-failed");
  assert.equal(i.station, "ci");
  assert.match(i.waiting.reason, /stuck/);
});

test("a new commit after the verdict means verifying again", () => {
  const i = run(toVerify(), { type: "verify-pass", sha: SHA }, { type: "head-moved", sha: SHA2 });
  assert.equal(i.station, "verify");
  assert.equal(
    run(toVerify(), { type: "verify-pass", sha: SHA }, { type: "head-moved", sha: SHA }).station,
    "ci",
  );
});

test("a screen item goes through the design check and the owner's walkthrough", () => {
  let i = run(toVerify({ screens: true, builderModel: "fable", mockupAgreed: true }), {
    type: "verify-pass",
    sha: SHA,
  });
  assert.equal(i.station, "design");
  assert.equal(i.verdict.model, "opus");
  i = run(i, "design-pass");
  assert.equal(i.station, "walkthrough");
  assert.equal(i.waiting.reason, "watch the walkthrough");
  const back = run(i, { type: "walkthrough-comment", detail: "0:42 the empty state" });
  assert.equal(back.station, "build");
  assert.equal(back.ownerRework, 1);
  assert.equal(run(i, "walkthrough-approve").station, "ci");
});

test("the verifier is the other model from the builder", () => {
  assert.equal(verifierModel({ builderModel: "opus" }), "fable");
  assert.equal(verifierModel({ builderModel: "fable" }), "opus");
});

test("order: bugs, factory fixes, urgent, the owner's ranking, then stage number", () => {
  const mk = (id, kind, source, urgent = false) => ({
    ...newItem({ id, kind, title: id, source }),
    urgent,
  });
  const items = [
    mk("s30-6", "step", { stage: 30, step: 6 }),
    mk("s91-2", "step", { stage: 91, step: 2 }),
    mk("s29-6", "step", { stage: 29, step: 6 }),
    mk("s36-2", "step", { stage: 36, step: 2 }, true),
    mk("f1", "factory"),
    mk("b702", "bug", { issue: 702 }),
  ];
  assert.deepEqual(
    order(items, [91]).map((i) => i.id),
    ["b702", "f1", "s36-2", "s91-2", "s29-6", "s30-6"],
  );
});

test("role follows the station", () => {
  assert.equal(role({ station: "contract" }), "contract");
  assert.equal(role({ station: "build" }), "builder");
  assert.equal(role({ station: "ci-fix" }), "ci-fixer");
  assert.equal(role({ station: "ci" }), "idle");
});

test("a screen item without an agreed mockup is designed first, and the owner agrees it", () => {
  let i = run(step({ screens: true, builderModel: "fable" }), "start", "contract-ok");
  assert.equal(i.station, "mockup");
  assert.equal(role(i), "designer");
  i = run(i, { type: "mockup-ready", detail: "3 options, picked B" });
  assert.equal(i.waiting.reason, "agree the mockup");
  const changed = run(i, { type: "mockup-change", detail: "too dense on the phone" });
  assert.equal(changed.station, "mockup");
  assert.equal(changed.designRework, 1);
  i = run(i, "mockup-approve");
  assert.equal(i.station, "build");
  assert.equal(i.mockupAgreed, true);
});

test("a screen item whose mockup was agreed at intake goes straight to build", () => {
  const i = run({ ...step({ screens: true }), mockupAgreed: true }, "start", "contract-ok");
  assert.equal(i.station, "build");
});

test("a session that can't finish holds the item for the owner, saying why", () => {
  const i = run(toVerify(), { type: "blocked", detail: "the failure is in a test" });
  assert.equal(i.station, "verify");
  assert.match(i.waiting.reason, /blocked: the failure is in a test/);
  assert.equal(apply(i, { type: "resolve" }).waiting, null);
});

test("a clean item has no troubles; one with a bounce, a CI fix or a block has them", () => {
  const clean = run(
    toVerify(),
    { type: "verify-pass", sha: SHA },
    { type: "ci-passed", sha: SHA },
    { type: "merged", sha: SHA },
  );
  assert.deepEqual(troubles(clean), []);
  const rough = run(
    toVerify(),
    { type: "verify-fail", detail: "1. missing test" },
    "built",
    { type: "verify-pass", sha: SHA },
    { type: "ci-failed", sha: SHA },
    { type: "blocked", detail: "the test is wrong" },
  );
  assert.deepEqual(troubles(rough), [
    "1 verifier bounce",
    "1 CI fix",
    "a session was blocked 1 time(s)",
  ]);
});

test("a PR that conflicts with main goes to the CI fixer, on its own count", () => {
  const atCi = run(toVerify(), { type: "verify-pass", sha: SHA });
  const i = apply(atCi, { type: "conflict", detail: "conflicts with main" });
  assert.equal(i.station, "ci-fix");
  assert.equal(i.conflicts, 1);
  assert.equal(i.ciFixes, 0);
  assert.equal(role(i), "ci-fixer");
  let j = atCi;
  for (let k = 0; k < LIMITS.conflicts; k++)
    j = run(apply(j, { type: "conflict" }), "fixed", { type: "verify-pass", sha: SHA });
  const stuck = apply(j, { type: "conflict" });
  assert.match(stuck.waiting.reason, /conflicted with main/);
});

test("a PR on which no CI runs waits for the owner", () => {
  const atCi = run(toVerify(), { type: "verify-pass", sha: SHA });
  const i = apply(atCi, { type: "ci-silent", detail: "no check started in 31 min" });
  assert.equal(i.station, "ci");
  assert.match(i.waiting.reason, /no CI/);
});
