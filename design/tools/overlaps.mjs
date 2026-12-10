#!/usr/bin/env node
// Fails when screens or sections on a FigCraft page overlap, or sit too close for their names to
// read (design/README.md, Rules: "A page is laid out in rows; nothing on it overlaps").
//
// It reads each file's document.json straight from the .figcraft zip, so it needs no FigCraft and
// runs in a second: `node design/tools/overlaps.mjs [file ...]` (default: every .figcraft under
// design/). pnpm lint runs it.
//
// What it compares: the layers that lie side by side on the canvas, that is a page's own layers and
// the layers of each section (and of a section inside one). Each is taken with the strip above it
// where FigCraft draws its name, plus a gutter, so two screens whose names collide fail too. A layer
// that hangs outside its section fails as well. Layers inside a screen are not compared: auto layout
// places them, and a badge over an icon is meant.
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname; // design/
const LABEL = 24; // the name strip above a screen, in canvas units
const GUTTER = 16; // the least room between two screens

function figcraftFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...figcraftFiles(path));
    else if (name.endsWith(".figcraft")) out.push(path);
  }
  return out;
}

function documentOf(file) {
  // A file being saved can be half written: try again for a few seconds.
  for (let attempt = 0; ; attempt++) {
    try {
      const text = execFileSync("unzip", ["-p", file, "document.json"], {
        maxBuffer: 1 << 30,
        stdio: ["ignore", "pipe", "ignore"],
      }).toString();
      return JSON.parse(text);
    } catch (error) {
      if (attempt >= 4) throw new Error(`${file}: cannot read document.json (${error.message})`);
      execFileSync("sleep", ["2"]);
    }
  }
}

const isSection = (node) => node.type === "section";

function boxOf(node) {
  const [, , , , x, y] = node.transform ?? [1, 0, 0, 1, 0, 0];
  return { x, y, width: node.width ?? 0, height: node.height ?? 0 };
}

function lint(file) {
  const doc = documentOf(file);
  const nodes = doc.nodes;
  const problems = [];
  const name = relative(process.cwd(), file);
  for (const pageId of doc.pages ?? []) {
    const page = nodes[pageId];
    if (!page) continue;
    const queue = [{ where: `page "${page.name}"`, parent: null, ids: page.children ?? [] }];
    while (queue.length > 0) {
      const { where, parent, ids } = queue.shift();
      const layers = ids
        .map((id) => nodes[id])
        .filter((node) => node && node.visible !== false && (node.width ?? 0) > 0)
        .map((node) => {
          const box = boxOf(node);
          const labelled = !isSection(node) && node.type !== "text";
          return {
            node,
            box,
            // The name strip above, and half the gutter all round.
            x: box.x - GUTTER / 2,
            y: box.y - (labelled ? LABEL : 0) - GUTTER / 2,
            width: box.width + GUTTER,
            height: box.height + (labelled ? LABEL : 0) + GUTTER,
          };
        });
      for (const layer of layers) {
        if (isSection(layer.node))
          queue.push({
            where: `${where}, section "${layer.node.name}"`,
            parent: layer.node,
            ids: layer.node.children ?? [],
          });
        if (parent) {
          const { x, y, width, height } = layer.box;
          if (x < 0 || y < LABEL || x + width > parent.width || y + height > parent.height)
            problems.push(`${name}, ${where}: "${layer.node.name}" hangs outside the section`);
        }
      }
      for (let i = 0; i < layers.length; i++) {
        for (let j = i + 1; j < layers.length; j++) {
          const a = layers[i];
          const b = layers[j];
          const apart =
            a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y;
          if (!apart)
            problems.push(`${name}, ${where}: "${a.node.name}" and "${b.node.name}" overlap`);
        }
      }
    }
  }
  return problems;
}

const files = process.argv.slice(2).length > 0 ? process.argv.slice(2) : figcraftFiles(root);
const problems = files.flatMap(lint);
if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(
    `\n${problems.length} overlap${problems.length === 1 ? "" : "s"}: lay the page out in rows, ${GUTTER} apart with room for each name, and run this again.`,
  );
  process.exit(1);
}
console.log(`No overlaps in ${files.length} file${files.length === 1 ? "" : "s"}.`);
