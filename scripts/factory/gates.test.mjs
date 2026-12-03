import assert from "node:assert/strict";
import { test } from "node:test";
import {
  closeGate,
  gateEvent,
  mockupGate,
  mockupRound,
  sceneSummary,
  walkthroughGate,
  walkthroughParts,
} from "./gates.mjs";

const item = { id: "s91-5", title: "Quote templates" };
const now = "2026-12-03T03:20:00.000Z";

test("the same test at both widths plays as one part; a long video's parts stay apart", () => {
  const parts = walkthroughParts([
    {
      file: "/r/a-desktop/video.mp4",
      source: "a-desktop/video.mp4",
      width: "desktop",
      seconds: 40,
    },
    { file: "/r/a-phone/video.mp4", source: "a-phone/video.mp4", width: "phone", seconds: 44 },
    {
      file: "/g/2/v-part00.mp4",
      source: "b-desktop/video.mp4",
      width: "desktop",
      seconds: 300,
      part: 1,
      of: 2,
    },
    {
      file: "/g/2/v-part01.mp4",
      source: "b-desktop/video.mp4",
      width: "desktop",
      seconds: 90,
      part: 2,
      of: 2,
    },
  ]);
  assert.equal(parts.length, 3);
  assert.deepEqual(
    parts[0].videos.map((v) => [v.width, v.px]),
    [
      ["desktop", 1280],
      ["phone", 390],
    ],
  );
  assert.equal(parts[0].seconds, 44);
  assert.match(parts[2].title, /part 2 of 2/);
  assert.ok(parts.every((p) => p.videos.every((v) => v.file && !v.blob)));
});

test("a walkthrough gate lists the scenes and their checks, and a new recording is a new round", () => {
  const parts = walkthroughParts([
    { file: "/r/a-phone/video.mp4", source: "a-phone/video.mp4", width: "phone", seconds: 10 },
  ]);
  const scenes = [{ example: "They open the list", width: 390, findings: [], known: ["x"] }];
  const first = walkthroughGate(item, { parts, scenes, now });
  assert.equal(first.id, "s91-5-walkthrough");
  assert.equal(first.round, 1);
  assert.match(
    first.summary,
    /\*\*They open the list\*\* at 390px: checks pass \(1 known on main\)/,
  );
  const second = walkthroughGate(item, { parts, scenes, previous: closeGate(first, now), now });
  assert.equal(second.round, 2);
  assert.equal(second.status, "open");
  assert.throws(() => walkthroughGate(item, { parts: [], scenes, now }), /no walkthrough video/);
});

test("scenes with findings say what was found", () => {
  assert.match(
    sceneSummary([{ example: "E", width: 1280, findings: ["layout: x"] }]),
    /E\*\* at 1280px: layout: x/,
  );
});

const critiqued = {
  pick: "b",
  why: "B puts today's jobs first",
  options: [
    {
      id: "a",
      title: "List first",
      file: "a.html",
      scores: [
        { line: "1 The job in two seconds", verdict: "pass" },
        { line: "2 One main action", verdict: "weak" },
      ],
      strongest: "Dense",
      weakest: "Busy",
    },
    {
      id: "b",
      title: "Today first",
      file: "b.html",
      scores: [
        { line: "1 The job in two seconds", verdict: "pass" },
        { line: "2 One main action", verdict: "fail" },
      ],
    },
  ],
};

test("a mockup round carries the critic's verdicts as scores, never invented ones", () => {
  const r = mockupRound(critiqued, { round: 1, dir: "/g/mockup-1" });
  assert.equal(r.pick, "b");
  assert.equal(r.options[0].label, "A");
  assert.equal(r.options[0].file, "/g/mockup-1/a.html");
  assert.deepEqual(r.options[0].scores, [
    { criterion: "1 The job in two seconds (pass)", score: 5 },
    { criterion: "2 One main action (weak)", score: 3 },
  ]);
  assert.equal(r.options[0].overall, 4);
  assert.equal(r.options[1].overall, 3);
});

test("options without the critic's scores are refused, unless there is one (a pattern's binding)", () => {
  const bare = {
    options: [
      { id: "a", file: "a.html" },
      { id: "b", file: "b.html" },
    ],
  };
  assert.throws(() => mockupRound(bare, { round: 1, dir: "/d" }), /no critic's scores/);
  const one = mockupRound({ options: [{ id: "a", file: "a.html" }] }, { round: 1, dir: "/d" });
  assert.equal(one.options[0].overall, null);
  assert.deepEqual(one.options[0].scores, []);
  assert.throws(
    () => mockupRound({ ...critiqued, pick: "z" }, { round: 1, dir: "/d" }),
    /not one of the options/,
  );
  assert.throws(
    () =>
      mockupRound(
        { options: [{ id: "a", file: "a.html", scores: [{ line: "1", verdict: "great" }] }] },
        { round: 1, dir: "/d" },
      ),
    /not pass, weak or fail/,
  );
});

test("another round keeps the earlier rounds for reference", () => {
  const r1 = mockupRound(critiqued, { round: 1, dir: "/d1" });
  const g1 = mockupGate(item, { round: r1, why: critiqued.why, now });
  const r2 = mockupRound(critiqued, { round: 2, request: "Less scrolling", dir: "/d2" });
  const g2 = mockupGate(item, { round: r2, previous: closeGate(g1, now), now });
  assert.equal(g2.round, 2);
  assert.deepEqual(
    g2.mockup.rounds.map((r) => [r.round, r.request]),
    [
      [1, null],
      [2, "Less scrolling"],
    ],
  );
  assert.equal(g2.status, "open");
});

test("a walkthrough's decision becomes the machine's event, with the comments as Markdown", () => {
  const parts = walkthroughParts([
    { file: "/v.mp4", source: "a-phone/video.mp4", width: "phone", seconds: 90 },
  ]);
  const gate = walkthroughGate(item, { parts, scenes: [], now });
  assert.deepEqual(gateEvent(gate, { round: 1, decision: "approve" }), {
    type: "walkthrough-approve",
    detail: undefined,
  });
  const e = gateEvent(gate, {
    round: 1,
    decision: "changes",
    comment: "Too dense overall",
    comments: [{ part: "1", width: "phone", seconds: 62, text: "The empty state says nothing" }],
  });
  assert.equal(e.type, "walkthrough-comment");
  assert.match(e.detail, /- \*\*1:02\*\* in The walkthrough, phone: The empty state says nothing/);
  assert.match(e.detail, /Too dense overall/);
  // A decision on another round, or on a closed gate, doesn't apply.
  assert.equal(gateEvent(gate, { round: 2, decision: "approve" }), null);
  assert.equal(gateEvent(closeGate(gate, now), { round: 1, decision: "approve" }), null);
});

test("a mockup's pick is mockup-approve with the option; another round is mockup-change", () => {
  const gate = mockupGate(item, { round: mockupRound(critiqued, { round: 1, dir: "/d" }), now });
  const pick = gateEvent(gate, {
    round: 1,
    decision: "pick",
    option: "a",
    comment: "Keep it dense",
  });
  assert.equal(pick.type, "mockup-approve");
  assert.equal(pick.option.file, "/d/a.html");
  assert.match(pick.detail, /Picked A: List first \(the critic picked B\)/);
  assert.match(pick.detail, /Keep it dense/);
  const more = gateEvent(gate, { round: 1, decision: "another-round", comment: "Less scrolling" });
  assert.equal(more.type, "mockup-change");
  assert.equal(more.request, "Less scrolling");
  assert.equal(gateEvent(gate, { round: 1, decision: "pick", option: "zz" }), null);
});
