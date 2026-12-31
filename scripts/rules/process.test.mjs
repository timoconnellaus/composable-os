import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { find, headerLine, prd, spec } from "./process.mjs";

const AGREED = "# PRD: X\n\nEpic: #12\n\nStatus: **PRD agreed (owner, 2026-12-30)**\n\n## Why\n";
const page = "<p>Classes</p>";
const compared = (text) =>
  JSON.stringify({ checks: [{ hash: createHash("sha256").update(text).digest("hex") }] });
const files = {
  "docs/prds/x.md": AGREED,
  "docs/prds/draft.md": "# PRD: D\n\nEpic: #13\nStatus: **draft, not agreed**\n",
  ".kim/mockups/gym/x.html": page,
  ".kim/compared/gym/x.json": compared(page),
  ".kim/mockups/gym/old.html": page,
  ".kim/compared/gym/old.json": compared("<p>Before</p>"),
  ".kim/mockups/gym/never.html": page,
};
const read = (file) => files[file] ?? null;
const PRD = "PRD: [X](../prds/x.md)";
const SCREENS = "Screens: [`x`](../../.kim/mockups/gym/x.html#one),\nagreed (owner, 2026-12-30)";
const check = (...header) =>
  spec("docs/stages/201-x.md", `# Stage 201: X\n\n${header.join("\n")}\n\n## Status\n`, read);
const NOW = "Status: **spec agreed (owner, 2026-12-31)**";

test("a header line is read with what it wraps onto, and only above the first section", () => {
  assert.deepEqual(headerLine("# T\n\nScreens: one,\ntwo\nStatus: x\n", "Screens"), {
    line: 3,
    text: "one, two",
  });
  assert.equal(headerLine("# T\n\n## Status\n\nStatus: x\n", "Status"), null);
});

test("a PRD names its epic and says whether the owner agreed it", () => {
  assert.deepEqual(prd("p.md", AGREED), []);
  assert.deepEqual(prd("p.md", files["docs/prds/draft.md"]), []);
  assert.equal(prd("p.md", AGREED.replace("Epic: #12\n", "")).length, 1);
  assert.equal(prd("p.md", AGREED.replace("#12", "the bookings one")).length, 1);
  assert.equal(prd("p.md", "# PRD: X\n\nEpic: #12\nStatus: agreed\n").length, 1);
  assert.equal(prd("p.md", "# X\n").length, 3);
});

test("no PRD is published until the owner says so", () => {
  const found = find({
    files: ["docs/prds/README.md", "docs/prds/x.md", "docs/prds/gym/x.html"],
    read,
  });
  assert.deepEqual(
    found.map((f) => f.file),
    ["docs/prds/x.md", "docs/prds/gym/x.html"],
  );
});

test("a spec not marked ready, or agreed before this began, is left alone", () => {
  assert.deepEqual(check("Status: **proposed, 2026-12-31. Not agreed: do not build.**"), []);
  assert.deepEqual(check("Status: **spec agreed** (owner, 2026-12-25)."), []);
  assert.deepEqual(check('Status: **proposed.** Build it when this says "spec agreed".'), []);
});

test("a spec marked ready names its agreed PRD and its compared, agreed screens", () => {
  assert.deepEqual(check(PRD, SCREENS, NOW), []);
  assert.deepEqual(check("PRD: epic #12", SCREENS, NOW), []);
  assert.equal(check("PRD: the epic", SCREENS, NOW).length, 1);
  assert.equal(check(NOW).length, 2);
  assert.equal(check("PRD: [D](../prds/draft.md)", SCREENS, NOW).length, 1);
  assert.equal(check("PRD: [N](../prds/none.md)", SCREENS, NOW).length, 1);
  assert.equal(check(PRD, "Screens: .kim/mockups/gym/x.html", NOW).length, 1);
  for (const name of ["old", "never", "gone"])
    assert.equal(
      check(PRD, `Screens: .kim/mockups/gym/${name}.html, agreed (owner, 2026-12-30)`, NOW).length,
      1,
      name,
    );
});

test("where there is nothing to name, it says why", () => {
  const no = "not needed: nobody sees this change";
  assert.deepEqual(check(`PRD: ${no}`, `Screens: ${no}`, NOW), []);
  assert.equal(check("PRD: not needed", "Screens: not needed:", NOW).length, 2);
});

test("a spec with no date or no status line can't slip past", () => {
  assert.equal(check("Status: **spec agreed**").length, 1);
  assert.equal(check("Intro.").length, 1);
});
