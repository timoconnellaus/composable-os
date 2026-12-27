#!/usr/bin/env node
// The web base layer's blocks (stage 24, ADR 0424): packages/ui's shadcn-style components, as
// blocks a client app copies. Each is the component's own source with its import of `cn` pointed
// at the ui-utils block beside it, so a copied block needs nothing from this repository.
//
//   node blocks/web-base.mjs          writes blocks/ui-*/ from packages/ui
//   node blocks/web-base.mjs --check  fails when they differ (part of the blocks' tests)
//
// The primitives under them are Radix (radix-ui), as in packages/ui; blocks are written against
// the styled layer, so a later move to Base UI changes these files and not the blocks above them.
//
// packages/ui is the only source: a component a block needs is added to COMPONENTS here, never
// written in blocks/. What each block depends on and the npm packages it needs are read from its
// imports, and --check also fails on a blocks/ui-* folder this does not write.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ui = join(here, "..", "packages", "ui", "src");
const uiPackage = JSON.parse(
  readFileSync(join(here, "..", "packages", "ui", "package.json"), "utf8"),
);

/** The components of packages/ui that are in the base layer: `ui-<name>` each. */
export const COMPONENTS = [
  "ages-pick",
  "alert",
  "alert-dialog",
  "avatar",
  "badge",
  "birth-date",
  "board",
  "button",
  "card",
  "checkbox",
  "dialog",
  "different-at",
  "empty",
  "empty-state",
  "field",
  "input",
  "item",
  "item-sheet",
  "kbd",
  "label",
  "let-past",
  "line-chart",
  "load-more",
  "messages",
  "needs-pick",
  "page-layout",
  "paper",
  "party-card",
  "photo",
  "pressable",
  "queue",
  "schedule",
  "picker",
  "radio-group",
  "sale-page",
  "record",
  "select",
  "separator",
  "setting-sentence",
  "sheet",
  "sidebar",
  "skeleton",
  "spending-limit",
  "status-step",
  "switch",
  "table",
  "tabs",
  "textarea",
  "timeline",
  "today",
  "toggle",
  "toggle-group",
  "tooltip",
  "wall",
  "today",
  "pressable",
  "week",
  "weekly-times",
  "who-pick",
  "told-card",
  "at-width",
  "set-line",
  "assistant-message",
  "command",
  "contents",
  "dropdown-menu",
  "inline-edit",
  "outline",
  "page-header",
  "page-skeleton",
  "plan-grid",
  "side-panel",
  "side-dock",
  "step-track",
  "to-check",
  "option-card",
  "offer-price",
  "popover",
  "search-select",
  "place-inputs",
  "address-field",
  "conversation",
  "message-writer",
];

/** The hooks of packages/ui a block may use (no part of a screen): one block, `ui-hooks`. */
export const HOOKS = [
  "use-edit-in-place",
  "use-forget-on-leave",
  "use-mobile",
  "use-return-focus",
  "use-scroll-focus",
];

/** What the app has that a block never imports: a client app has its own. */
const PROVIDED = new Set(["react", "react-dom"]);

const IMPORT = /(\bfrom\s+|\bimport\s+)"([^"]+)"/g;

/** The npm package a bare import names: `radix-ui`, `@scope/name`. */
const packageOf = (specifier) =>
  specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");

/**
 * One file of packages/ui as a block's: its imports of packages/ui pointed at the blocks beside
 * it, with the blocks it depends on and the npm packages it needs, read from those imports.
 */
export function asBlock(source, { components = COMPONENTS, versions = uiPackage.dependencies }) {
  const dependsOn = new Set();
  const packages = new Set();
  const text = source.replace(IMPORT, (whole, keyword, specifier) => {
    if (specifier === "@composable-os/ui/lib/utils") {
      dependsOn.add("ui-utils");
      return `${keyword}"../ui-utils/utils.ts"`;
    }
    // What the place inputs know of countries and time zones: the ui-places block.
    if (specifier === "@composable-os/ui/lib/places") {
      dependsOn.add("ui-places");
      return `${keyword}"../ui-places/places.ts"`;
    }
    const component = /^@composable-os\/ui\/components\/([a-z-]+)$/.exec(specifier)?.[1];
    if (component) {
      if (!components.includes(component))
        throw new Error(
          `imports ${specifier}, which is not in the base layer: add it to COMPONENTS`,
        );
      dependsOn.add(`ui-${component}`);
      return `${keyword}"../ui-${component}/${component}.tsx"`;
    }
    // A hook of the base layer (HOOKS) is in the ui-hooks block beside it.
    const hook = /^@composable-os\/ui\/hooks\/([a-z-]+)$/.exec(specifier)?.[1];
    if (hook && HOOKS.includes(hook)) {
      dependsOn.add("ui-hooks");
      return `${keyword}"../ui-hooks/${hook}.ts"`;
    }
    if (specifier.startsWith("@composable-os/") || specifier.startsWith("."))
      throw new Error(`imports ${specifier}, which a client app does not have`);
    const name = packageOf(specifier);
    if (!PROVIDED.has(name)) {
      if (!versions[name]) throw new Error(`imports ${name}, which packages/ui does not depend on`);
      packages.add(name);
    }
    return whole;
  });
  return { text, dependsOn: [...dependsOn].sort(), packages: [...packages].sort() };
}

function block(name, files, packages, dependsOn) {
  return `${JSON.stringify(
    {
      name,
      pack: null,
      skin: "web",
      operations: [],
      files: [...files, "LICENSE"],
      dependsOn,
      packages: Object.fromEntries(packages.map((p) => [p, uiPackage.dependencies[p]])),
    },
    null,
    2,
  )}\n`;
}

export function webBase() {
  const out = new Map();
  const utils = asBlock(readFileSync(join(ui, "lib", "utils.ts"), "utf8"), {});
  out.set("ui-utils/utils.ts", utils.text);
  out.set("ui-utils/block.json", block("ui-utils", ["utils.ts"], utils.packages, utils.dependsOn));
  const places = asBlock(readFileSync(join(ui, "lib", "places.ts"), "utf8"), {});
  out.set("ui-places/places.ts", places.text);
  out.set(
    "ui-places/block.json",
    block("ui-places", ["places.ts"], places.packages, places.dependsOn),
  );
  const hooks = HOOKS.map((name) => {
    const made = asBlock(readFileSync(join(ui, "hooks", `${name}.ts`), "utf8"), {});
    out.set(`ui-hooks/${name}.ts`, made.text);
    return made;
  });
  out.set(
    "ui-hooks/block.json",
    block(
      "ui-hooks",
      HOOKS.map((name) => `${name}.ts`),
      [...new Set(hooks.flatMap((h) => h.packages))].sort(),
      [...new Set(hooks.flatMap((h) => h.dependsOn))].sort(),
    ),
  );
  for (const name of COMPONENTS) {
    let made;
    try {
      made = asBlock(readFileSync(join(ui, "components", `${name}.tsx`), "utf8"), {});
    } catch (error) {
      throw new Error(`packages/ui/src/components/${name}.tsx ${error.message}`);
    }
    out.set(`ui-${name}/${name}.tsx`, made.text);
    out.set(
      `ui-${name}/block.json`,
      block(`ui-${name}`, [`${name}.tsx`], made.packages, made.dependsOn),
    );
  }
  return out;
}

/** The `ui-*` folders in `dir` that the base layer does not write: hand-written, so refused. */
export function strays(dir, written) {
  const known = new Set([...written.keys()].map((path) => path.split("/")[0]));
  return readdirSync(dir).filter((name) => name.startsWith("ui-") && !known.has(name));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const check = process.argv.includes("--check");
  const stale = [];
  for (const [path, text] of webBase()) {
    const target = join(here, path);
    if (check) {
      if (!existsSync(target) || readFileSync(target, "utf8") !== text) stale.push(path);
    } else {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, text);
    }
  }
  const stray = strays(here, webBase());
  if (check && stray.length) {
    console.error(
      `blocks/${stray.join(", blocks/")}: not from packages/ui. A base-layer block is a component of packages/ui named in blocks/web-base.mjs, never written here`,
    );
    process.exitCode = 1;
  } else if (stale.length) {
    console.error(
      `blocks/${stale.join(", blocks/")} differ from packages/ui: run node blocks/web-base.mjs`,
    );
    process.exitCode = 1;
  } else console.log(check ? "web base layer: up to date" : "web base layer: written");
}
