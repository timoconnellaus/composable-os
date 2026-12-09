#!/usr/bin/env node
// Fails when a layer inside a screen or a component still has a name that says nothing about what
// it is (design/README.md, How the design files are laid out: "A part is named for what it is").
// "Frame 12", "Rectangle 3", "Group 4", "text 4", "T", "V 2", "Cell 23" and "undefined" are what a
// tool or a duplicate leaves behind, and a part made from such a layer by componentize.mjs takes
// its name. A layer is named by what it is: `price`, `ExerciseRow`, `fact2`.
//
// It reads each file's document.json, so it needs no FigCraft and runs in `pnpm lint`:
// `node design/tools/names.mjs [file ...]` (default: the library and each product's file).
//
// What it reads: every layer set out on a page, inside a screen, a component or a board, whose name
// is its own (a layer an instance brings carries its component's name, and is reported there,
// unless the screen renamed it). The library's parts kept in a product file for its instances are
// the library's, and are reported in the library.
import { counted, filesFrom, load, report } from "./doc.mjs";

/** Names that say nothing about the layer. */
const GENERIC = [
  // A layer type numbered as a tool numbers a copy.
  /^(frame|rectangle|rect|group|ellipse|vector|polygon|star|text|component|instance|image|slice|layer|shape|union|subtract|intersect|exclude) ?\d+$/i,
  // A word that only says where the layer sits, with a number.
  /^(line|cell|item|row|column|col|box|container|wrapper|name|label|copy|content|value|icon|div|span)[ _-]?\d+$/i,
  // One letter, alone or numbered ("T", "V 2").
  /^[a-z]( ?\d+)?$/i,
  // What a script writes when it names a layer from a value it did not have.
  /^(undefined|null|nan|untitled|unnamed|\s*)$/i,
];

/** A layer named only for its own type: a frame "frame", a text "text", a group "Group". */
const TYPE_NAMES = {
  frame: /^frame$/i,
  text: /^text$/i,
  group: /^group$/i,
  vector: /^vector$/i,
  rectangle: /^(rectangle|rect)$/i,
  ellipse: /^ellipse$/i,
  polygon: /^polygon$/i,
  star: /^star$/i,
  line: /^line$/,
  instance: /^instance$/i,
  component: /^component$/i,
};
// "line" in lower case is a row's second line of text (WorkRow's `line`), a name of what it is;
// only the tool's own "Line" for a drawn line is a type name, so the test above is case-sensitive.
TYPE_NAMES.line = /^Line$/;

function isGeneric(design, node) {
  if (GENERIC.some((test) => test.test(node.name))) return true;
  const type = design.isText(node.id) ? "text" : (node.type ?? node.kind?.type);
  return TYPE_NAMES[type]?.test(node.name) ?? false;
}

/** Names that pass, each with why. */
const EXCEPTIONS = [
  {
    // An icon's path comes with the icon set and is never touched by hand: the icon is named.
    test: (layer, component) =>
      /^Vector( \d+)?$/.test(layer.name) && /^(icon\/|Native \/ Icon \/)/.test(component ?? ""),
  },
  {
    // A layer named for the property it shows (`label1` shows the property `label1`): the
    // property's name is what the code passes, so the two read the same.
    test: (layer) => Object.values(layer.prop_refs ?? {}).includes(layer.name),
  },
  {
    // A part that is one text (`Native / Text`, `PaperText`) has nothing else to call it.
    test: (layer, _component, design) =>
      layer.name === "text" && design.isText(layer.id) && onlyTextOfItsPart(design, layer.id),
  },
];

function onlyTextOfItsPart(design, id) {
  let part = design.nodes[id].parent;
  while (part != null && design.nodes[part] && design.nodes[part].type !== "component")
    part = design.nodes[part].parent;
  if (design.nodes[part]?.type !== "component") return false;
  let texts = 0;
  const walk = (at) => {
    if (design.isText(at)) texts++;
    for (const child of design.nodes[at]?.children ?? []) walk(child);
  };
  walk(part);
  return texts === 1;
}

function lint(file) {
  const design = load(file);
  const problems = [];
  for (const screen of design.screens()) {
    const walk = (id) => {
      const node = design.nodes[id];
      if (!node) return;
      if (id !== screen.id && node.name != null && isGeneric(design, node)) {
        const component = design.componentAround(id);
        if (!EXCEPTIONS.some((rule) => rule.test(node, component, design))) {
          const where = component ? `component "${component}"` : `"${screen.name}"`;
          const type = node.type ?? node.kind?.type ?? "layer";
          problems.push(
            `${design.label}, page "${screen.page}", ${where}: "${node.name}" (${type})`,
          );
        }
      }
      for (const child of node.children ?? []) walk(child);
    };
    walk(screen.id);
  }
  return counted(problems);
}

const files = filesFrom(process.argv.slice(2));
report(files.flatMap(lint), {
  what: (n) => `layer${n === 1 ? "" : "s"} with a name that says nothing`,
  fix: "name each for what it is (design/README.md, How the design files are laid out), and run this again.",
  clean: `No unnamed layers in ${files.length} file${files.length === 1 ? "" : "s"}.`,
});
