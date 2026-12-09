#!/usr/bin/env node
// Keeps the names of a product's text layers: a label is named by its word key
// (gym.photos.takeAPhoto) and sample data by its field ({personName}), which is how the code
// generator knows t(key) from a property. Accepting a library update (library.acceptUpdates)
// gives the layers of each changed part their library names back, so the names are kept in a
// file beside the product's pictures and put back from it.
//
//   node design/tools/keys.mjs <file …>            put the recorded names back (saves the file)
//   node design/tools/keys.mjs --accept <file …>   accept the library's updates first, then the same
//   node design/tools/keys.mjs --save <file …>     record the names the file has now
//   node design/tools/keys.mjs --check <file …>    list what would be renamed; change nothing
//
// An icon button's label has no layer, so its instance is named by the key and kept the same way.
// The record is design/apps/<product>/keys.json: for each screen or part (by page and name) and
// each text shown there, its layer's name. A layer is found by its screen and its words, so a
// name survives a layer that was made again; where one screen shows the same words under two
// names, those layers are recorded by id. Running it twice changes nothing the second time. Name
// a new layer in FigCraft (a new screen's too), then --save.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { CLI, filesFrom, load, productOf } from "./doc.mjs";

const KEY = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9-]+)+$/;
const FIELD = /^\{[A-Za-z_][\w.]*\}$/;
const named = (name) => KEY.test(name ?? "") || FIELD.test(name ?? "");
const COMPONENTS = "Components";
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const scratch = mkdtempSync(join(tmpdir(), "design-keys-"));

const recordOf = (file) => join(dirname(file), productOf(file), "keys.json");

/** Every text layer and labelled instance of the file's screens and parts: where it is, its words and its name. */
function texts(design) {
  const out = [];
  for (const screen of design.screens()) {
    const where = `${screen.page} / ${screen.name}`;
    const walk = (id) => {
      const node = design.nodes[id];
      if (!node) return;
      // An icon button has no text layer: its label is read out, and the instance carries the key.
      const label = design.isInstance(id)
        ? design.up(id, (layer) => layer.kind?.props?.label)
        : null;
      if (label && String(label).trim())
        out.push({
          id,
          where,
          page: screen.page,
          pageId: screen.pageId,
          words: `@${design.partName(id)}: ${label}`,
          name: design.nameOf(id),
        });
      if (design.isText(id)) {
        const words = design.words(id);
        if (words?.trim())
          out.push({
            id,
            where,
            page: screen.page,
            pageId: screen.pageId,
            words,
            name: design.nameOf(id),
          });
      }
      for (const child of node.children ?? []) walk(child);
    };
    walk(screen.id);
  }
  return out;
}

function run(file, steps) {
  const script = join(scratch, "script.json");
  writeFileSync(script, JSON.stringify(steps));
  const done = spawnSync(CLI, ["run", script, "--in", file, "--out", file, "--in-place"], {
    maxBuffer: 1 << 30,
  });
  const lines = done.stdout
    .toString()
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line));
  const failed = lines.find((line) => line.ok === false);
  if (done.status !== 0 || failed || lines.length < steps.length)
    throw new Error(
      `${file}: FigCraft failed: ${JSON.stringify(failed ?? done.stderr.toString()).slice(0, 600)}`,
    );
  return lines.map((line) => line.result);
}

function save(file) {
  const places = {};
  const ids = {};
  const clash = new Set();
  const all = texts(load(file)).filter((text) => named(text.name));
  for (const text of all) {
    places[text.where] ??= {};
    const place = places[text.where];
    if (place[text.words] !== undefined && place[text.words] !== text.name)
      clash.add(`${text.where}\n${text.words}`);
    else place[text.words] = text.name;
  }
  for (const text of all) {
    if (!clash.has(`${text.where}\n${text.words}`)) continue;
    delete places[text.where][text.words];
    ids[text.id] = text.name;
  }
  const sorted = (object) =>
    Object.fromEntries(Object.entries(object).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const record = {
    places: sorted(
      Object.fromEntries(Object.entries(places).map(([where, words]) => [where, sorted(words)])),
    ),
    ids: sorted(ids),
  };
  writeFileSync(recordOf(file), `${JSON.stringify(record, null, 1)}\n`);
  console.log(`${file}: ${all.length} named text layers recorded in ${recordOf(file)}`);
}

/** The names to put back: [{id, pageId, name}], for the parts' page or for the screens. */
function missing(file, record, parts) {
  const out = [];
  for (const text of texts(load(file))) {
    if ((text.page === COMPONENTS) !== parts || named(text.name)) continue;
    const name = record.ids[text.id] ?? record.places[text.where]?.[text.words];
    if (name)
      out.push({ id: text.id, pageId: text.pageId, name, where: text.where, words: text.words });
  }
  return out;
}

function apply(file) {
  if (!existsSync(recordOf(file))) {
    console.log(`${file}: no ${recordOf(file)} (record the names with --save)`);
    return 0;
  }
  const record = JSON.parse(readFileSync(recordOf(file), "utf8"));
  if (flag("--accept")) run(file, [{ command: "library.acceptUpdates", params: {} }]);
  let count = 0;
  // A part's layer first: its name reaches every screen that shows the part.
  for (const parts of [true, false]) {
    const todo = missing(file, record, parts);
    if (flag("--check")) {
      for (const item of todo)
        console.error(`${file}, ${item.where}: "${item.words.slice(0, 50)}" is ${item.name}`);
      count += todo.length;
      continue;
    }
    const pages = new Map();
    for (const item of todo) {
      if (!pages.has(item.pageId)) pages.set(item.pageId, []);
      pages
        .get(item.pageId)
        .push({ command: "node.set", params: { id: String(item.id), name: item.name } });
    }
    const steps = [];
    for (const [pageId, commands] of pages)
      steps.push(
        { command: "page.select", params: { id: pageId } },
        { command: "command.batch", params: { onError: "continue", commands } },
      );
    if (steps.length) run(file, steps);
    count += todo.length;
  }
  return count;
}

let total = 0;
for (const file of filesFrom(args)) {
  if (!productOf(file)) continue;
  if (flag("--save")) save(file);
  else {
    const count = apply(file);
    total += count;
    if (flag("--check")) continue;
    console.log(`${file}: ${count} text layer${count === 1 ? "" : "s"} given the recorded name`);
  }
}
if (flag("--check")) {
  if (total) {
    console.error(
      `\n${total} text layers without their recorded name: run node design/tools/keys.mjs <file>.`,
    );
    process.exitCode = 1;
  } else console.log("Every recorded text layer has its name.");
}
