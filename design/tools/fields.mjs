#!/usr/bin/env node
// Names a screen's data in its product file (stage 96, ADR 1220): a text layer that shows record
// data is named {field}, the key of the row the screen's operation returns, so the generator makes
// it a prop (a row's field, in a list) rather than words. Found three ways, on each frame's page:
//
// - words that differ from row to row of a list (the instances of one part side by side, which
//   the generator maps over data): each row's layer is named {field}, by the part's property that
//   shows it (a row's title, a visit chip's time), whatever it was named before;
// - a word key that shows two texts on one page (a word-mismatch), where the texts are data
//   (a date, a time, money, a count, or words with a number in them): the layers it names;
// - a text layer not named by a key whose sample is data by its shape (a date, a time, money).
//
// Words (a label, a heading, a button's) are left for their word keys (stage 94). Nothing but a
// layer's name is changed. After --write, record the names: node design/tools/keys.mjs --save.
//
//   node design/tools/fields.mjs <file.figcraft> [frame id …]     list what would be named
//   --chosen     every frame of the file in the stage 96 inventory (docs/stages/assets/96/screens.md)
//   --write      name them in the file (FigCraft, in place); run again until it names nothing
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { classifyText, DATA, KEY } from "./gen/core.mjs";
import { generate } from "./gen/generate.mjs";
import { children, componentOf, find, node, pageOf, ROOT, readDocument } from "./gen/read.mjs";

const CLI = process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const INVENTORY = join(ROOT, "docs/stages/assets/96/screens.md");
const FIELD = /^\{[A-Za-z_][\w.]*\}$/;
const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith(".figcraft"));
if (!file) {
  console.error(
    "Usage: node design/tools/fields.mjs <file.figcraft> [frame id …] [--chosen] [--write]",
  );
  process.exit(2);
}

/**
 * The frames of the file the inventory lists, by id. A set-up page's rows (a setting and what it
 * says) are words, not data: its frames are left to their word keys.
 */
function chosen() {
  const product = /gym/.test(file) ? "Gym" : "Tradies";
  const ids = [];
  let section = null;
  let setUp = false;
  for (const line of readFileSync(INVENTORY, "utf8").split("\n")) {
    if (line.startsWith("### ")) setUp = /settings/i.test(line);
    const at = line.match(/^(Tradies|Gym) ·/);
    if (at) section = setUp ? null : at[1];
    const row = line.match(/^\| .+? \| (\d+) \| \d+×\d+ \|/);
    if (row && section === product) ids.push(row[1]);
  }
  return ids;
}

const ids = args.includes("--chosen") ? chosen() : args.filter((a) => /^\d+$/.test(a));
const doc = readDocument(file);

/** Every layer under a layer, through the instances it holds. */
function under(n, out = []) {
  for (const k of children(doc, n)) {
    out.push(k);
    under(k, out);
  }
  return out;
}

/** The text layer an instance shows a property in. */
function boundLayer(instanceId, prop) {
  const inst = node(doc, Number(instanceId));
  if (!inst) return null;
  return (
    under(inst).find(
      (m) => m.type === "text" && m.visible !== false && m.prop_refs?.characters === prop,
    ) ?? null
  );
}

/** Whether words are data by their shape: a date, a time, money, a count, a number in them. */
const dataShaped = (words) =>
  DATA.some((d) => d.re.test(String(words ?? "").trim())) || /\d/.test(String(words ?? ""));

const renames = new Map(); // layer id -> {name, words, frame}
const name = (layer, field, frame) => {
  if (!layer || FIELD.test(layer.name ?? "")) return;
  const to = `{${field.replace(/[^A-Za-z0-9_.]/g, "")}}`;
  if (!renames.has(layer.id))
    renames.set(layer.id, { name: to, words: layer.characters ?? "", frame, from: layer.name });
};

for (const id of ids) {
  const suggest = [];
  const spec = { file, id, page: true, literal: true, suggest };
  let r;
  try {
    r = generate(spec, { format: false });
  } catch {
    // A frame with no shell is its own page.
    r = generate({ ...spec, page: undefined }, { format: false });
  }
  for (const s of suggest) {
    for (const ref of s.layers) {
      const layer = ref.id != null ? node(doc, Number(ref.id)) : boundLayer(ref.instance, ref.prop);
      if (layer?.type === "text") name(layer, s.field, id);
    }
  }
  // A word key showing two texts, where they are data: every layer of that key on the page.
  for (const f of r.faults) {
    if (f.kind !== "word-mismatch") continue;
    const key = f.message.match(/^"([^"]+)"/)?.[1];
    const texts = [...f.message.matchAll(/"([^"]*)"/g)].slice(1).map((m) => m[1]);
    if (!key || !texts.every(dataShaped)) continue;
    const frame = find(doc, id);
    const field = key.split(".").pop();
    for (const m of under(frame))
      if (m.type === "text" && m.name === key && m.visible !== false) {
        const bound = m.prop_refs?.characters;
        name(m, bound && !/^(label|text|value)$/.test(bound) ? bound : field, id);
      }
  }
  // The same part's same property named {field} elsewhere on the page: a key there showing words
  // with a number in them is that field too (the first row a list does not reach, drawn alone).
  {
    const frame = find(doc, id);
    const at = new Map();
    const texts = under(frame).filter((m) => m.type === "text" && m.visible !== false);
    const place = (m) => {
      let host = node(doc, m.parent);
      while (host && host.type !== "instance") host = node(doc, host.parent);
      const prop = m.prop_refs?.characters;
      return host && prop ? `${componentOf(doc, host)?.name}|${prop}` : null;
    };
    for (const m of texts) {
      const p = place(m);
      const named = FIELD.test(m.name ?? "") ? m.name : renames.get(m.id)?.name;
      if (p && named) at.set(p, named.slice(1, -1));
    }
    for (const m of texts) {
      const p = place(m);
      if (p && at.has(p) && KEY.test(m.name ?? "") && /\d/.test(m.characters ?? ""))
        name(m, at.get(p), id);
    }
  }
  // Data by its shape, in a layer not named by a key.
  let plain;
  try {
    plain = generate({ file, id, page: true }, { format: false });
  } catch {
    plain = generate({ file, id }, { format: false });
  }
  for (const f of plain.faults) {
    if (f.kind !== "text-not-key" || f.id == null) continue;
    const layer = node(doc, Number(f.id));
    if (layer?.type !== "text" || KEY.test(layer.name ?? "")) continue;
    const k = classifyText(layer.name, layer.characters);
    if (k.kind !== "data") continue;
    const bound = layer.prop_refs?.characters;
    name(layer, bound ?? layer.name, id);
  }
}

const list = [...renames].sort((a, b) => a[0] - b[0]);
for (const [layerId, r] of list)
  console.log(
    `${file} #${r.frame} layer ${layerId} "${String(r.words).slice(0, 40).replace(/\n/g, " ")}" (${r.from}) is ${r.name}`,
  );
console.log(
  `${list.length} layer${list.length === 1 ? "" : "s"} to name {field} in ${ids.length} frames.`,
);

if (args.includes("--write") && list.length) {
  const pages = new Map();
  for (const [layerId, r] of list) {
    const page = pageOf(doc, layerId);
    if (!page) continue;
    if (!pages.has(page.id)) pages.set(page.id, []);
    pages.get(page.id).push({ command: "node.set", params: { id: String(layerId), name: r.name } });
  }
  const steps = [];
  for (const [pageId, commands] of pages)
    steps.push(
      { command: "page.select", params: { id: String(pageId) } },
      { command: "command.batch", params: { onError: "continue", commands } },
    );
  const script = join(mkdtempSync(join(tmpdir(), "design-fields-")), "script.json");
  writeFileSync(script, JSON.stringify(steps));
  const abs = resolve(ROOT, file);
  const done = spawnSync(CLI, ["run", script, "--in", abs, "--out", abs, "--in-place"], {
    maxBuffer: 1 << 30,
  });
  const lines = done.stdout
    .toString()
    .split("\n")
    .filter((l) => l.startsWith("{"))
    .map((l) => JSON.parse(l));
  const failed = lines.filter((l) => l.ok === false);
  if (done.status !== 0 || failed.length) {
    console.error(
      `FigCraft failed: ${JSON.stringify(failed[0] ?? done.stderr.toString()).slice(0, 600)}`,
    );
    process.exit(1);
  }
  console.log(
    `${file}: ${list.length} layers named. Record them: node design/tools/keys.mjs --save ${file}`,
  );
}
