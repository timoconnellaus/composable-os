#!/usr/bin/env node
// Checks the FigCraft files under design/ (design/README.md, Rules). Run it before committing a
// design: `node design/check.mjs [file ...]`. It needs FigCraft installed (it reads each file
// headless with figcraft-cli), so it runs on a designer's machine, not in CI.
//
// Fails when two top-level layers on a page overlap: a frame or a component set that grew over
// its neighbour hides part of both from whoever reviews the page.
//
// In a product file (one with a "Components" page) it also lists the plain layers inside screens:
// a screen is built only from instances (design/README.md, How the design files are laid out), so
// each plain frame or text there is a part that should be a component. It lists them and does not
// fail, until the count reaches none.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

const CLI = process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const root = new URL(".", import.meta.url).pathname;
const scratch = mkdtempSync(join(tmpdir(), "design-check-"));

function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return filesUnder(path);
    return name.endsWith(".figcraft") ? [path] : [];
  });
}

/** Runs a script of commands on a copy of the file and returns each step's result. */
function run(file, steps) {
  const script = join(scratch, "script.json");
  writeFileSync(script, JSON.stringify(steps));
  const out = execFileSync(
    CLI,
    ["run", script, "--in", file, "--out", join(scratch, "out.figcraft")],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  return out
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line).result);
}

function boxOf(layer) {
  return (
    layer.absoluteBounds ?? { x: layer.x, y: layer.y, width: layer.width, height: layer.height }
  );
}

/** The file's document, read from the .figcraft zip. */
function documentOf(file) {
  return JSON.parse(
    execFileSync("unzip", ["-p", file, "document.json"], {
      encoding: "utf8",
      maxBuffer: 1 << 30,
    }),
  );
}

/** Plain layers inside the screens of a product file, as "page / screen: layer (kind)". */
function plainLayersInScreens(file) {
  const { pages, nodes } = documentOf(file);
  const named = (id) => nodes[id]?.name;
  if (!pages.some((page) => named(page) === "Components")) return [];
  const isInstance = (node) => node.kind?.type === "instance" || node.type === "instance";
  const found = [];
  const walk = (id, where) => {
    const node = nodes[id];
    // A layer an instance brings with it is the component's, not drawn here; what sits in its
    // slots is.
    if (!node) return;
    const fromComponent = node.mirror || node.source;
    if (!fromComponent && !isInstance(node)) found.push(`${where}: ${node.name} (${node.type})`);
    for (const child of node.children ?? []) walk(child, where);
  };
  const screensIn = (id, page) => {
    for (const child of nodes[id].children ?? []) {
      const node = nodes[child];
      if (node.type === "section") screensIn(child, page);
      else if (node.type === "frame") {
        for (const inner of node.children ?? []) walk(inner, `${page} / ${node.name}`);
      }
    }
  };
  for (const page of pages) {
    if (["Cover", "Components"].includes(named(page))) continue;
    screensIn(page, named(page));
  }
  return found;
}

const files = process.argv.length > 2 ? process.argv.slice(2) : filesUnder(root);
const problems = [];
const plain = [];
for (const file of files) {
  plain.push(...plainLayersInScreens(file).map((line) => `${relative(process.cwd(), file)}, ${line}`));
  const [pages] = run(file, [{ command: "page.list", params: {} }]);
  for (const page of pages) {
    if (page.divider) continue;
    const [, shown] = run(file, [
      { command: "page.select", params: { id: page.id } },
      { command: "node.get", params: { id: page.id } },
    ]);
    const layers = (shown.children ?? []).map((layer) => ({ name: layer.name, ...boxOf(layer) }));
    for (let i = 0; i < layers.length; i++) {
      for (let j = i + 1; j < layers.length; j++) {
        const a = layers[i];
        const b = layers[j];
        const apart =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        if (!apart) {
          problems.push(
            `${relative(process.cwd(), file)}, page "${page.name}": "${a.name}" overlaps "${b.name}"`,
          );
        }
      }
    }
  }
}

if (plain.length > 0) {
  console.log(plain.join("\n"));
  console.log(
    `\n${plain.length} plain layer${plain.length === 1 ? "" : "s"} inside screens: each should be an instance of a component.\n`,
  );
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(
    `\n${problems.length} overlap${problems.length === 1 ? "" : "s"}. Move the layers apart and run this again.`,
  );
  process.exit(1);
}
console.log(
  `${files.length} design file${files.length === 1 ? "" : "s"} checked: nothing overlaps.`,
);
