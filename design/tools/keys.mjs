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
// name survives a layer that was made again. Where one screen shows the same words under two
// names, or in a layer that keeps its library name (a tab's count beside a list's), those layers
// are recorded by where they sit in the screen as well, and by id only when that is not enough.
// Running it twice changes nothing the second time, and --check lists nothing after --save. Name
// a new layer in FigCraft (a new screen's too), then --save.
//
// Accepting a library update also drops a picture a screen put in a part's layer (a Photo's
// picture), so --save records each layer's image fill and every run puts a lost one back.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { CLI, filesFrom, load, productOf } from "./doc.mjs";

const KEY = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9-]+)+$/;
const FIELD = /^\{[A-Za-z_][\w.]*\}$/;
// A word key whose words hold values names its words too: "gym.session.setOf: Set {n} of {total}".
const KEYED = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9-]+)+: .*\{[A-Za-z_]\w*\}/;
const named = (name) => KEY.test(name ?? "") || FIELD.test(name ?? "") || KEYED.test(name ?? "");
const COMPONENTS = "Components";
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const scratch = mkdtempSync(join(tmpdir(), "design-keys-"));

const recordOf = (file) => join(dirname(file), productOf(file), "keys.json");

/** A layer's place in its screen: the names of the layers it is in, a keyed one written "*". */
const step = (design, id) => {
  const name = design.nameOf(id) ?? "layer";
  return named(name) ? "*" : name;
};

/** Every text layer and labelled instance of the file's screens and parts: where it is, its words and its name. */
function texts(design) {
  const out = [];
  for (const screen of design.screens()) {
    const where = `${screen.page} / ${screen.name}`;
    const walk = (id, path) => {
      const node = design.nodes[id];
      if (!node) return;
      // An icon button has no text layer: its label is read out, and the instance carries the key.
      const label = design.isInstance(id)
        ? design.up(id, (layer) => layer.kind?.props?.label)
        : null;
      const base = { id, where, path, page: screen.page, pageId: screen.pageId };
      if (label && String(label).trim())
        out.push({ ...base, words: `@${design.partName(id)}: ${label}`, name: design.nameOf(id) });
      if (design.isText(id)) {
        const words = design.words(id);
        if (words?.trim()) out.push({ ...base, words, name: design.nameOf(id) });
      }
      const inside = `${path} / ${step(design, id)}`;
      for (const child of node.children ?? []) walk(child, inside);
    };
    walk(screen.id, "");
  }
  return out;
}

const imageOf = (node) => (node?.fills ?? []).find((fill) => fill.type === "image" && fill.image);

/**
 * The layers of the file's screens that could hold a picture of their own: each with where it
 * sits (its screen, the names down to it, and which of the layers so placed it is).
 */
function layers(design) {
  const out = [];
  for (const screen of design.screens()) {
    const where = `${screen.page} / ${screen.name}`;
    const seen = new Map();
    const walk = (id, path) => {
      const node = design.nodes[id];
      if (!node) return;
      const at = `${path} / ${step(design, id)}`;
      const n = seen.get(at) ?? 0;
      seen.set(at, n + 1);
      out.push({ id, where, pageId: screen.pageId, at: `${at} #${n}` });
      for (const child of node.children ?? []) walk(child, at);
    };
    walk(screen.id, "");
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

const sorted = (object) =>
  Object.fromEntries(Object.entries(object).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
const sortedTwice = (object) =>
  sorted(Object.fromEntries(Object.entries(object).map(([key, inner]) => [key, sorted(inner)])));
const put = (record, where, key, value) => {
  record[where] ??= {};
  record[where][key] = value;
};
const spot = (text) => `${text.path}\n${text.words}`;

function save(file) {
  const design = load(file);
  const every = texts(design);
  const all = every.filter((text) => named(text.name));
  // The words of a screen that one name covers: every layer showing them has that name.
  const groups = new Map();
  for (const text of every) {
    const key = `${text.where}\n${text.words}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(text);
  }
  const places = {};
  const paths = {};
  const ids = {};
  for (const group of groups.values()) {
    const names = new Set(group.map((text) => (named(text.name) ? text.name : null)));
    if (names.size === 1) {
      const [name] = names;
      if (name) put(places, group[0].where, group[0].words, name);
      continue;
    }
    // The same words under two names, or in a layer that keeps its library name: by where each sits.
    const spots = new Map();
    for (const text of group) {
      if (!spots.has(spot(text))) spots.set(spot(text), new Set());
      spots.get(spot(text)).add(named(text.name) ? text.name : null);
    }
    for (const text of group) {
      if (!named(text.name)) continue;
      if (spots.get(spot(text)).size === 1) put(paths, text.where, spot(text), text.name);
      else ids[text.id] = text.name;
    }
  }
  // A picture a screen put in a layer (the layer's own image fill, not its part's).
  const fills = {};
  for (const layer of layers(design)) {
    const image = imageOf(design.nodes[layer.id]);
    if (!image) continue;
    put(fills, layer.where, layer.at, { image: image.image, mode: image.scale_mode ?? "fill" });
  }
  const record = {
    places: sortedTwice(places),
    paths: sortedTwice(paths),
    ids: sorted(ids),
    fills: sortedTwice(fills),
  };
  writeFileSync(recordOf(file), `${JSON.stringify(record, null, 2)}\n`); // as Biome formats it
  const pictures = Object.values(fills).reduce((sum, inner) => sum + Object.keys(inner).length, 0);
  console.log(
    `${file}: ${all.length} named text layers and ${pictures} pictures recorded in ${recordOf(file)}`,
  );
}

/** The names to put back: [{id, pageId, name}], for the parts' page or for the screens. */
function missing(file, record, parts) {
  const out = [];
  for (const text of texts(load(file))) {
    if ((text.page === COMPONENTS) !== parts || named(text.name)) continue;
    const name =
      record.ids?.[text.id] ??
      record.paths?.[text.where]?.[spot(text)] ??
      record.places?.[text.where]?.[text.words];
    if (name)
      out.push({ id: text.id, pageId: text.pageId, name, where: text.where, words: text.words });
  }
  return out;
}

/** The file's pictures, kept beside the scratch scripts: an update can drop the last use of one. */
function keepImages(file) {
  const folder = join(scratch, `images-${productOf(file)}`);
  mkdirSync(folder, { recursive: true });
  spawnSync("unzip", ["-oq", file, "images/*", "-d", folder]);
  return join(folder, "images");
}

/** The recorded pictures their layers have lost: [{id, pageId, where, at, image, mode}]. */
function lostPictures(file, record) {
  const out = [];
  if (!record.fills || !Object.keys(record.fills).length) return out;
  const design = load(file);
  for (const layer of layers(design)) {
    const fill = record.fills[layer.where]?.[layer.at];
    if (!fill) continue;
    if (design.up(layer.id, (node) => imageOf(node) ?? null)) continue;
    out.push({ ...layer, ...fill });
  }
  return out;
}

function apply(file) {
  if (!existsSync(recordOf(file))) {
    console.log(`${file}: no ${recordOf(file)} (record the names with --save)`);
    return 0;
  }
  const record = JSON.parse(readFileSync(recordOf(file), "utf8"));
  const images = flag("--check") ? null : keepImages(file);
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
  const lost = lostPictures(file, record);
  if (flag("--check")) {
    for (const item of lost)
      console.error(`${file}, ${item.where}: the picture in${item.at} is gone`);
    return count + lost.length;
  }
  const pages = new Map();
  for (const item of lost) {
    const path = join(images, item.image);
    if (!existsSync(path)) {
      console.error(
        `${file}, ${item.where}: the picture in${item.at} is gone, and the file no longer holds it`,
      );
      process.exitCode = 1;
      continue;
    }
    if (!pages.has(item.pageId)) pages.set(item.pageId, []);
    pages.get(item.pageId).push({
      command: "image.place",
      params: { path, target: String(item.id), mode: item.mode === "fit" ? "fit" : "fill" },
    });
    pictures += 1;
  }
  const steps = [];
  for (const [pageId, commands] of pages)
    steps.push({ command: "page.select", params: { id: pageId } }, ...commands);
  if (steps.length) run(file, steps);
  return count;
}

let total = 0;
let pictures = 0;
for (const file of filesFrom(args)) {
  if (!productOf(file)) continue;
  if (flag("--save")) save(file);
  else {
    const before = pictures;
    const count = apply(file);
    total += count;
    if (flag("--check")) continue;
    console.log(
      `${file}: ${count} text layer${count === 1 ? "" : "s"} given the recorded name, ${pictures - before} picture${pictures - before === 1 ? "" : "s"} put back`,
    );
  }
}
if (flag("--check")) {
  if (total) {
    console.error(
      `\n${total} text layers or pictures without what is recorded: run node design/tools/keys.mjs <file>.`,
    );
    process.exitCode = 1;
  } else console.log("Every recorded text layer has its name, and every picture is there.");
}
