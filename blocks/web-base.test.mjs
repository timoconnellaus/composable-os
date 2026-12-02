// The web base layer is packages/ui and nothing else (blocks/web-base.mjs): what a base-layer
// block depends on and needs is read from its imports, and a hand-written one is refused.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { asBlock, COMPONENTS, strays, webBase } from "./web-base.mjs";

const versions = { "radix-ui": "1.8.1", "lucide-react": "1.67.0", "@scope/kit": "2.0.0" };

test("a component's imports of packages/ui point at the blocks beside it", () => {
  const made = asBlock(
    [
      'import { Button } from "@composable-os/ui/components/button";',
      'import { cn } from "@composable-os/ui/lib/utils";',
      'import { XIcon } from "lucide-react";',
      'import { Dialog } from "radix-ui";',
      'import { thing } from "@scope/kit/part";',
      'import type * as React from "react";',
    ].join("\n"),
    { components: ["button", "dialog"], versions },
  );
  assert.match(made.text, /from "\.\.\/ui-button\/button\.tsx"/);
  assert.match(made.text, /from "\.\.\/ui-utils\/utils\.ts"/);
  assert.doesNotMatch(made.text, /@composable-os\/ui/);
  // Read from the imports, never kept by hand: a client app has React itself.
  assert.deepEqual(made.dependsOn, ["ui-button", "ui-utils"]);
  assert.deepEqual(made.packages, ["@scope/kit", "lucide-react", "radix-ui"]);
});

test("a component that imports one outside the base layer is refused", () => {
  assert.throws(
    () =>
      asBlock('import { Sidebar } from "@composable-os/ui/components/sidebar";', {
        components: ["button"],
        versions,
      }),
    /not in the base layer: add it to COMPONENTS/,
  );
});

test("an import a client app cannot have is refused", () => {
  assert.throws(
    () =>
      asBlock('import { useIsMobile } from "@composable-os/ui/hooks/use-mobile";', { versions }),
    /which a client app does not have/,
  );
  assert.throws(
    () => asBlock('import { toast } from "sonner";', { versions }),
    /which packages\/ui does not depend on/,
  );
});

test("every base-layer block is written whole, with what it needs", () => {
  const out = webBase();
  for (const name of COMPONENTS) {
    const json = JSON.parse(out.get(`ui-${name}/block.json`));
    assert.deepEqual(json.files, [`${name}.tsx`, "LICENSE"]);
    // Nothing of this repository but the typed client's runtime, which a client app has too.
    assert.doesNotMatch(out.get(`ui-${name}/${name}.tsx`), /@composable-os\/(?!client")/);
    for (const dep of json.dependsOn) assert.ok(out.has(`${dep}/block.json`), `${name}: ${dep}`);
  }
  // The select is drawn with Radix and lucide's icons: `cos add` says to install both.
  const select = JSON.parse(out.get("ui-select/block.json"));
  assert.deepEqual(Object.keys(select.packages), ["lucide-react", "radix-ui"]);
  assert.deepEqual(select.dependsOn, ["ui-utils"]);
  // The date and time pickers word a day and a time with the client's display helpers, in the
  // page's zone: the client is whatever version the app has, as a pack's block says it.
  const picker = JSON.parse(out.get("ui-date-time-picker/block.json"));
  assert.equal(picker.packages["@composable-os/client"], "*");
  assert.ok(picker.dependsOn.includes("ui-popover"));
});

test("the typed client's runtime is the one package of ours a component may import", () => {
  const versions = { "lucide-react": "1.0.0" };
  const made = asBlock('import { formatDay } from "@composable-os/client";', { versions });
  assert.deepEqual(made.packages, ["@composable-os/client"]);
  assert.match(made.text, /from "@composable-os\/client"/);
  assert.throws(
    () => asBlock('import { z } from "@composable-os/sdk";', { versions }),
    /which a client app does not have/,
  );
});

test("the parts a screen is built from are all in the base layer", () => {
  // Issue #577: a block had no dropdown, text area, table or checkbox to import, so it wrote one.
  for (const part of [
    "select",
    "textarea",
    "table",
    "checkbox",
    "radio-group",
    "field",
    "toggle-group",
    "item",
    "empty",
    "date-time-picker",
  ]) {
    assert.ok(COMPONENTS.includes(part), part);
  }
  // A part built on another brings it: `cos add ui-field` copies the label and the separator.
  const out = webBase();
  assert.deepEqual(JSON.parse(out.get("ui-field/block.json")).dependsOn, [
    "ui-label",
    "ui-separator",
    "ui-utils",
  ]);
  assert.match(out.get("ui-toggle-group/toggle-group.tsx"), /from "\.\.\/ui-toggle\/toggle\.tsx"/);
});

test("a ui-* folder that is not from packages/ui is found", () => {
  const dir = mkdtempSync(join(tmpdir(), "web-base-"));
  for (const name of ["ui-button", "ui-mine", "web-sign-in"]) mkdirSync(join(dir, name));
  const written = new Map([["ui-button/button.tsx", ""]]);
  assert.deepEqual(strays(dir, written), ["ui-mine"]);
});
