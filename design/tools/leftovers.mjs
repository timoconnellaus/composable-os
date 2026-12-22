#!/usr/bin/env node
// Fails on what a screen keeps that nobody sees or that points at nothing: a layer hidden inside a
// screen, a frame with nothing in it, and an instance whose main component is gone (orphaned). A
// hidden layer is a leftover a later change trips over (it comes back, or is copied into the next
// screen), an empty frame is a box with no job, and an orphan cannot follow the library.
//
// It reads each file's document.json, so it needs no FigCraft and runs in `pnpm lint`:
// `node design/tools/leftovers.mjs [file ...]` (default: the library and each product's file).
// A broken link to a library is design/check.mjs's (library.list), and is not checked here.
//
// What counts:
// - Hidden: a layer the screen drew itself and hid, or a part's sample content left in a slot and
//   hidden there instead of being replaced. Hiding a part's own layer by its property or by hand
//   (a dialog with no line under its title hides the line) is how a part is used, and passes.
// - Empty: a frame, on a page or in a screen, with nothing shown in it and nothing painted, that
//   holds no place in an auto layout; a section with nothing in it. Inside a component an empty
//   frame is the empty state of its part (an unticked item's indicator), and passes.
// - Orphaned: an instance whose component is in no page and no library copy in the file.
import { counted, filesFrom, load, report } from "./doc.mjs";

/** Hidden layers that pass, each with why. */
const HIDDEN_PASSES = [
  {
    // FigCraft keeps a slot's placeholder and hides it while the slot holds something.
    test: (design, id) =>
      design.nameOf(id) === "placeholder" && isSlot(design, design.nodes[id].parent),
  },
  {
    // A phone's table drops a column by hiding its head and its cells (U46).
    test: (design, id) => ["DataTableHead", "DataTableCell"].includes(design.partName(id)),
  },
];

function isSlot(design, id) {
  return (
    design.up(id, (node) =>
      node.prop_refs?.slot || node.overrides?.includes("slot") ? true : null,
    ) === true
  );
}

const painted = (paints) =>
  (paints ?? []).some((paint) => paint.visible !== false && (paint.opacity ?? 1) > 0);

function lint(file) {
  const design = load(file);
  const { nodes } = design;
  const problems = [];
  const at = (screen) => `${design.label}, page "${screen.page}", "${screen.name}"`;
  for (const screen of design.screens()) {
    const where = at(screen);
    // Hidden layers, inside a screen (a frame; a component's hidden layers are its states).
    if (screen.node.type === "frame") {
      const walk = (id) => {
        const node = nodes[id];
        if (!node) return;
        // A component's hidden layers are its states, shown by its properties.
        if (id !== screen.id && ["component", "componentSet"].includes(node.type)) return;
        if (id !== screen.id && node.visible === false) {
          const own = !node.mirror && !node.prop_refs?.visible;
          const leftInSlot =
            node.mirror &&
            node.overrides?.includes("visible") &&
            !node.prop_refs?.visible &&
            isSlot(design, node.parent);
          if ((own || leftInSlot) && !HIDDEN_PASSES.some((rule) => rule.test(design, id)))
            problems.push(
              `${where}: ${own ? "a hidden layer" : "a part's sample content hidden in a slot"} "${design.nameOf(id) ?? node.type}"${node.mirror ? ` (${design.partName(id) ?? "layer"} in "${design.nameOf(node.parent)}")` : ""}`,
            );
          return;
        }
        for (const child of node.children ?? []) walk(child);
      };
      walk(screen.id);
    }
    // Empty frames: on the page or in a section, or inside a screen or a component.
    const empty = (id) => {
      const node = nodes[id];
      if (!node || node.mirror || node.type !== "frame") return false;
      if ((node.children ?? []).some((child) => design.shown(child))) return false;
      if (painted(node.fills) || painted(node.strokes)) return false;
      if ((node.effects ?? []).some((effect) => effect.visible !== false)) return false;
      if (isSlot(design, id)) return false;
      // A frame that holds a place in an auto layout (a spacer, an indent, an empty cell of a
      // grid) has a job.
      const parent = nodes[node.parent];
      const laidOut =
        parent?.layout?.mode && parent.layout.mode !== "none" && !node.child_layout?.absolute;
      return !laidOut;
    };
    // A component's empty frame is the empty state of its part (an unticked item's indicator).
    const look = (id) => {
      if (id !== screen.id && ["component", "componentSet"].includes(nodes[id]?.type)) return;
      if (empty(id))
        problems.push(
          `${id === screen.id ? `${design.label}, page "${screen.page}"` : where}: an empty frame "${design.nameOf(id)}"`,
        );
      for (const child of nodes[id]?.children ?? []) look(child);
    };
    look(screen.id);
  }
  for (const node of Object.values(nodes)) {
    const page = design.pageOf(node.id);
    if (!page) continue;
    if (node.type === "section" && (node.children ?? []).length === 0)
      problems.push(`${design.label}, page "${page.name}": an empty section "${node.name}"`);
    // Orphaned: an instance with no main component in the file.
    if (node.kind?.type === "instance" && !nodes[node.kind.component])
      problems.push(
        `${design.label}, page "${page.name}": an orphaned instance "${design.nameOf(node.id)}" (its component ${node.kind.component} is gone)`,
      );
  }
  return counted(problems);
}

const files = filesFrom(process.argv.slice(2));
report(files.flatMap(lint), {
  what: (n) => `leftover${n === 1 ? "" : "s"}`,
  fix: "delete what is hidden or empty, replace a slot's sample content instead of hiding it, and swap an orphan for its part.",
  clean: `No leftovers in ${files.length} file${files.length === 1 ? "" : "s"}.`,
});
