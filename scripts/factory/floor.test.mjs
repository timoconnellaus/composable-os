import assert from "node:assert/strict";
import { test } from "node:test";
import { renderFloor } from "./floor.mjs";
import { apply, newItem } from "./machine.mjs";

test("the floor puts what waits for the owner first, and escapes what it shows", () => {
  const a = apply(
    apply(newItem({ id: "s91-2", kind: "step", title: "Setup <b>at</b> install" }), {
      type: "start",
    }),
    { type: "contract-drift", detail: "ADR 1160 moved" },
  );
  const b = newItem({ id: "fix-1", kind: "bug", title: "A bug" });
  const html = renderFloor({ items: { a, b }, ranking: [], line: "running", parallel: 1 });
  assert.match(html, /Waiting for you \(1\)/);
  assert.match(html, /spec drift: ADR 1160 moved/);
  assert.ok(html.indexOf("Waiting for you") < html.indexOf("On the line"));
  assert.match(html, /Setup &lt;b&gt;at&lt;\/b&gt; install/);
  assert.doesNotMatch(html, /<b>at<\/b>/);
});

test("a stopped line says so", () => {
  const html = renderFloor({ items: {}, ranking: [], line: "main is red", parallel: 1 });
  assert.match(html, /Stopped: main is red/);
  assert.match(html, /Nothing needs you/);
});
