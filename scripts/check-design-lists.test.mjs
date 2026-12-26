// An entry of design/mockups.json or design/parts.json names what exists
// (scripts/check-design-lists.mjs), and the repository itself passes.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { exportsOf, problems, statesOf } from "./check-design-lists.mjs";
import { scratchDir } from "./scratch-dir.mjs";

/** A repository with one screen and one part, and the entries given over the right ones. */
function repo({ mockup = {}, part = {} } = {}) {
  const dir = scratchDir("design-lists-");
  const files = {
    "a/view.tsx": "export function View() { return null; }",
    "a/view.fixture.ts": "export const fixture = { main: {}, 'no-one': {} };",
    "ui/button.tsx": "function Button() {}\nexport { Button };",
    "design/mockups.json": JSON.stringify({
      shells: { staff: {} },
      mockups: [
        {
          folder: "f",
          name: "n",
          view: "a/view.tsx#View",
          fixture: "a/view.fixture.ts#no-one",
          shell: "staff",
          ...mockup,
        },
      ],
    }),
    "design/parts.json": JSON.stringify({
      parts: [{ name: "Button", ref: "ui/button.tsx#Button", ...part }],
    }),
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

test("entries that name what is there pass", () => {
  assert.deepEqual(problems(repo()), []);
});

test("a missing file, export, state or shell is named", () => {
  assert.deepEqual(problems(repo({ mockup: { view: "a/gone.tsx#View" } })), [
    "design/mockups.json, f/n: a/gone.tsx is not there",
  ]);
  assert.deepEqual(problems(repo({ mockup: { view: "a/view.tsx#Old" } })), [
    "design/mockups.json, f/n: a/view.tsx has no export Old",
  ]);
  assert.deepEqual(problems(repo({ mockup: { fixture: "a/view.fixture.ts#old" } })), [
    "design/mockups.json, f/n: a/view.fixture.ts has no state old",
  ]);
  assert.deepEqual(problems(repo({ mockup: { shell: "old" } })), [
    "design/mockups.json, f/n: the list has no shell old",
  ]);
  assert.deepEqual(problems(repo({ part: { ref: "ui/button.tsx#Old" } })), [
    "design/parts.json, Button: ui/button.tsx has no export Old",
  ]);
  assert.deepEqual(problems(repo({ part: { ref: "ui/button.tsx" } })), [
    'design/parts.json, Button: "ui/button.tsx" is not a path#name',
  ]);
});

test("names that cannot be read off the file are not refused", () => {
  assert.equal(exportsOf('export * from "./other";'), null);
  assert.equal(statesOf("export const fixture = { ...other, main: {} };"), null);
  assert.deepEqual(
    [...statesOf("export const fixture = { main: {} } satisfies States;")],
    ["main"],
  );
});

test("the repository's own lists pass", () => {
  assert.deepEqual(problems(join(dirname(fileURLToPath(import.meta.url)), "..")), []);
});

test("a shared part with no entry fails, and so does a reason nothing needs any more", () => {
  const dir = repo();
  mkdirSync(join(dir, "packages/ui/src/components"), { recursive: true });
  writeFileSync(join(dir, "packages/ui/src/components/slider.tsx"), "export function Slider() {}");
  assert.match(problems(dir, {})[0], /slider\.tsx: has no entry in design\/parts\.json/);
  assert.deepEqual(problems(dir, { "slider.tsx": "why" }), []);
  assert.match(
    problems(dir, { "slider.tsx": "why", "gone.tsx": "why" })[0],
    /gone\.tsx, which is gone/,
  );
});
