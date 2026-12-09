#!/usr/bin/env node
// Fails when a control on a phone screen is smaller than a finger: under 44 by 44 (Apple's Human
// Interface Guidelines; WCAG 2.5.5). A phone screen is a frame 440 wide or narrower
// (design/tools/cutoff.mjs). A button, a row that opens, a tab, a box to tick, a field or a key
// drawn smaller is built smaller, and is missed or pressed by mistake on the job.
//
// What is a control: an instance of one of the parts in CONTROLS below, as laid out (FigCraft's
// box, since a part's inner layers have no size in the saved file until auto layout runs, so it
// needs FigCraft and runs from design/check.mjs, not `pnpm lint`). A box to tick, a switch or a
// radio inside a row that is itself a control of the full size is the row's, and is not measured
// on its own, and so is a control inside another (a tab inside a record's tab). A control inside a
// hidden layer, drawn disabled, or on a desktop screen is not measured.
//
// A web part is drawn at its desktop size, and has a phone size beside it: `size=touch` (an icon
// button: `size=icon-touch`), 44 high (design/README.md, Rules). On a phone screen every control
// whose part has that size in the library must use it, so a control set to 44 by hand, which the
// code cannot follow, fails too. This part reads the files alone.
//   node design/tools/targets.mjs [file ...]   (default: the library and each product's file)
import { join } from "node:path";
import { designRoot, filesFrom, forEachLayer, load, PHONE, productOf, report } from "./doc.mjs";

const SIZE = 44;
const ROUND = 0.5;
/** The parts a person presses on a phone. */
const CONTROLS = new Set([
  "Button",
  "Native / Button",
  "TabsTrigger",
  "Native / Tab",
  "SliceLink",
  "RecordTab",
  "ToggleGroupItem",
  "Toggle",
  "SelectTrigger",
  "Input",
  "Textarea",
  "Checkbox",
  "Switch",
  "RadioGroupItem",
  "Native / ItemRow",
  "Native / CheckRow",
  "Native / OptionRow",
  "Native / PickRow",
  "Native / SearchField",
  "Native / Key",
  "Native / Field",
  "Native / DatePickerField",
  "Native / SessionItem",
  "Native / Segments",
  "WorkRow",
  "OptionCard",
  "BoardCard",
  "RowAction",
  "ToastAction",
  "SidebarMenuButton",
  "DropdownMenuItem",
  "DialogClose",
  "SheetClose",
]);
/** A row whose whole area is pressed; what ticks inside it is the row's. */
const ROWS = new Set([
  "Native / ItemRow",
  "Native / CheckRow",
  "Native / OptionRow",
  "Native / PickRow",
  "Native / SessionItem",
  "WorkRow",
  "OptionCard",
]);
const ROWS_OWN = new Set(["Checkbox", "Switch", "RadioGroupItem", "Toggle"]);

const TOUCH = /\bsize=(icon-)?touch\b/;
/** The parts that have a phone size: the library's sets with a `size=touch` variant. */
function touchParts() {
  const library = load(join(designRoot, "library.figcraft"));
  const parts = new Set();
  for (const node of Object.values(library.nodes))
    if (
      node.type === "componentSet" &&
      (node.children ?? []).some((id) => TOUCH.test(library.nodes[id]?.name ?? ""))
    )
      parts.add(node.name);
  return parts;
}
const HAS_TOUCH = touchParts();

function lint(file) {
  const design = load(file);
  const problems = [];
  const untouched = new Map();
  const skipPages = productOf(file) ? ["Cover", "Components"] : ["Cover"];
  const byPage = new Map();
  const groups = new Map();
  for (const screen of design.screens({ skipPages })) {
    if (screen.node.type !== "frame" || !(screen.node.width <= PHONE)) continue;
    // The library's narrow frames are parts (a sidebar, a side panel), not phones: there only the
    // native app's pages are phone screens.
    if (!productOf(file) && !screen.page.startsWith("Native")) continue;
    const walk = (id, row) => {
      if (!design.nodes[id] || !design.shown(id)) return;
      const part = design.isInstance(id) ? design.partName(id) : null;
      if (
        part &&
        CONTROLS.has(part) &&
        !(row && (ROWS_OWN.has(part) || CONTROLS.has(design.partName(row))))
      ) {
        const list = byPage.get(screen.pageId) ?? [];
        list.push({ id, part, screen, row });
        byPage.set(screen.pageId, list);
        const variant = design.nameOf(design.up(id, (node) => node.kind?.component ?? null)) ?? "";
        if (
          HAS_TOUCH.has(part) &&
          !TOUCH.test(variant) &&
          !/\b(disabled=true|state=disabled)\b/.test(variant)
        ) {
          const key = `${part}${variant.includes("=") ? ` (${variant})` : ""}`;
          const seen = untouched.get(key) ?? [];
          seen.push(`"${screen.name}"`);
          untouched.set(key, seen);
        }
      }
      // A control inside another (a tab inside a record's tab) is the outer one's.
      const inRow = row || (part && (ROWS.has(part) || CONTROLS.has(part)) ? id : null);
      for (const child of design.nodes[id].children ?? []) walk(child, inRow);
    };
    walk(screen.id, null);
  }
  for (const [pageId, controls] of byPage) {
    const boxes = forEachLayer(
      file,
      pageId,
      controls.map((control) => control.id),
      (id) => [
        { command: "node.get", params: { id, fields: ["absoluteBounds", "width", "height"] } },
      ],
    );
    const size = (id) => boxes.get(id)?.[0]?.result;
    for (const control of controls) {
      const box = size(control.id);
      if (!box) continue;
      const width = box.absoluteBounds?.width ?? box.width;
      const height = box.absoluteBounds?.height ?? box.height;
      if (width + ROUND >= SIZE && height + ROUND >= SIZE) continue;
      // A control drawn disabled cannot be pressed.
      const variantName =
        design.nameOf(design.up(control.id, (node) => node.kind?.component ?? null)) ?? "";
      if (/\b(disabled=true|state=disabled)\b/.test(variantName)) continue;
      // A row too small is the fault, not what is in it: a control inside a row that is listed
      // is left to the row.
      if (
        control.row &&
        (!size(control.row) ||
          !fits(size(control.row)) ||
          CONTROLS.has(design.partName(control.row)))
      )
        continue;
      const variant =
        design.nameOf(design.up(control.id, (node) => node.kind?.component ?? null)) ?? "";
      const key = `${control.part}${variant.includes("=") ? ` (${variant})` : ""}`;
      const seen = groups.get(key) ?? { where: [], sizes: new Set() };
      seen.where.push(`"${control.screen.name}"`);
      seen.sizes.add(`${Math.round(width)} by ${Math.round(height)}`);
      groups.set(key, seen);
    }
  }
  // One line for each part in one variant, as a part drawn too small is one fault however often
  // it is used: its sizes, where it is, and how many times.
  for (const [key, { where, sizes }] of groups) {
    const screens = [...new Set(where)];
    const drawn = [...sizes];
    problems.push(
      `${design.label}: ${key} is ${drawn.slice(0, 4).join(", ")}${drawn.length > 4 ? ", …" : ""}, ${where.length} time${where.length === 1 ? "" : "s"} on ${screens.length} screen${screens.length === 1 ? "" : "s"} (${screens.slice(0, 3).join(", ")}${screens.length > 3 ? ", …" : ""})`,
    );
  }
  for (const [key, where] of untouched) {
    const screens = [...new Set(where)];
    problems.push(
      `${design.label}: ${key} is not at its phone size (size=touch), ${where.length} time${where.length === 1 ? "" : "s"} on ${screens.length} screen${screens.length === 1 ? "" : "s"} (${screens.slice(0, 3).join(", ")}${screens.length > 3 ? ", …" : ""})`,
    );
  }
  return problems;
}

const fits = (box) =>
  (box.absoluteBounds?.width ?? box.width) + ROUND >= SIZE &&
  (box.absoluteBounds?.height ?? box.height) + ROUND >= SIZE;

const files = filesFrom(process.argv.slice(2));
report(files.flatMap(lint), {
  what: (n) =>
    `control${n === 1 ? "" : "s"} (a part at one size) on a phone smaller than 44 by 44 or not at its phone size`,
  fix: "set each control to size=touch (an icon button: size=icon-touch); a part without that size gets a target of at least 44 by 44 (its row).",
  clean: `Every phone control is at its phone size and at least 44 by 44 in ${files.length} file${files.length === 1 ? "" : "s"}.`,
});
