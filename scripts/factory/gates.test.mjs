import assert from "node:assert/strict";
import { test } from "node:test";
import { CHANGES_PROMPT, decision, GATES, walkthroughPage } from "./gates.mjs";

const q = (prompt, answer) => ({ prompt, answer });

test("no answer yet means no decision", () => {
  assert.equal(decision("walkthrough", [q(GATES.walkthrough.prompt, null)]), null);
});

test("approving a walkthrough moves it on", () => {
  assert.deepEqual(decision("walkthrough", [q(GATES.walkthrough.prompt, { value: ["Approve"] })]), {
    type: "walkthrough-approve",
    detail: undefined,
  });
});

test("asking for changes carries the owner's words", () => {
  const d = decision("walkthrough", [
    q(GATES.walkthrough.prompt, "Ask for changes — too dense"),
    q(CHANGES_PROMPT, "0:42 the empty state says nothing"),
  ]);
  assert.equal(d.type, "walkthrough-comment");
  assert.match(d.detail, /too dense/);
  assert.match(d.detail, /0:42 the empty state/);
});

test("a mockup change is a mockup-change", () => {
  const d = decision("mockup", [q(GATES.mockup.prompt, { value: ["Ask for changes"] })]);
  assert.equal(d.type, "mockup-change");
});

test("the walkthrough page escapes what it shows and embeds the videos", () => {
  const html = walkthroughPage(
    { id: "s1-1", title: "A <b>title</b>", pr: 7 },
    {
      videos: [{ file: "x.mp4", width: "phone", bytes: 10 }],
      scenes: [{ example: "They <open> it", width: 390, findings: [], known: [] }],
    },
    () => "AAAA",
  );
  assert.match(html, /A &lt;b&gt;title/);
  assert.match(html, /They &lt;open&gt; it/);
  assert.match(html, /data:video\/mp4;base64,AAAA/);
});
