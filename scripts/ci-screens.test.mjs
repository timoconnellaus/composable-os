import assert from "node:assert/strict";
import { test } from "node:test";
import { touchesScreens } from "./ci-screens.mjs";

test("a screen, a part, a token or the lists run the job", () => {
  for (const path of [
    "apps/screens/waiting/jobs/plan-day.tsx",
    "packages/ui/src/components/button.tsx",
    "packs/jobs/blocks/jobs-schedule/day-view.tsx",
    "blocks/native-base/button.tsx",
    "apps/app/src/routes/_app.tsx",
    "design/tokens/tokens.css",
    "design/mockups.json",
    "design/known-faults.json",
    "packages/sdk/src/display.ts",
    "apps/app/pack-blocks-plugin.ts",
    "pnpm-lock.yaml",
    ".github/workflows/ci.yml",
  ])
    assert.equal(touchesScreens(["docs/roadmap.md", path]), true, path);
});

test("what no screen draws does not", () => {
  for (const path of [
    "packages/core/src/invoke.ts",
    "design/README.md",
    "design/apps/gym/story.md",
    "packages/ui/README.md",
    "packs/jobs/blocks/jobs-schedule/day.test.ts",
    "apps/runner/src/index.ts",
  ])
    assert.equal(touchesScreens([path]), false, path);
});

test("an unknown change runs it", () => {
  assert.equal(touchesScreens(["", "  "]), true);
});
