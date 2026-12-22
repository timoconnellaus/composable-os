#!/usr/bin/env node
// Fails when a screen's content is cut off by the screen's edge (design/README.md, Rules: a
// desktop or tablet screen grows to its content). A reviewer never sees the end of a page that
// runs past its frame.
//
// It asks FigCraft for each layer's laid-out box, because a component's inner layers have no box
// in the saved file until auto layout runs, so it needs FigCraft installed and runs from
// design/check.mjs, not in CI: `node design/tools/cutoff.mjs [file ...]`.
//
// A screen is a frame on a page or in a section. A phone screen (440 wide or less) keeps its
// device height and may run off at the bottom, as a page that scrolls does, but not off its sides
// or top, and what a frame inside it clips (a list that scrolls, a map) is that frame's business.
// Shapes are drawn to be clipped and are skipped.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

const CLI = process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const root = new URL("..", import.meta.url).pathname;
const CUT = 2;
const PHONE = 440;
const SHAPES = new Set([
  "VECTOR",
  "RECTANGLE",
  "ELLIPSE",
  "POLYGON",
  "STAR",
  "LINE",
  "ARROW",
  "BOOLEAN_OPERATION",
]);
const scratch = mkdtempSync(join(tmpdir(), "cutoff-"));

function run(file, commands) {
  const script = join(scratch, "script.json");
  writeFileSync(script, JSON.stringify({ commands }));
  const out = execFileSync(CLI, ["run", "--in", file, script], { maxBuffer: 1 << 30 }).toString();
  return out
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .map((step) => {
      if (step.error) throw new Error(`${file}: ${step.command}: ${step.error}`);
      return step.result;
    });
}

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

const FIELDS = ["absoluteBounds", "clip", "children", "name", "visible", "type"];

function lint(file) {
  const name = relative(process.cwd(), file);
  const problems = [];
  const [pages] = run(file, [{ command: "page.list", params: {} }]);
  for (const page of pages) {
    if (page.divider) continue;
    // The screens: frames on the page, or in a section on it, however deep.
    const screens = [];
    const holders = [page.id];
    while (holders.length > 0) {
      const id = holders.shift();
      const [, held] = run(file, [
        { command: "page.select", params: { id: page.id } },
        { command: "node.get", params: { id, fields: FIELDS } },
      ]);
      for (const child of held.children ?? []) {
        if (child.visible === false) continue;
        if (/section/i.test(child.type)) holders.push(child.id);
        else if (/frame|component|instance/i.test(child.type)) screens.push(child);
      }
    }
    if (screens.length === 0) continue;
    // Every layer in every screen, laid out, in one run of FigCraft.
    const found = run(file, [
      { command: "page.select", params: { id: page.id } },
      ...screens.map((screen) => ({
        command: "node.find",
        params: { root: screen.id, limit: 10000 },
      })),
    ]).slice(1);
    const ids = found.flatMap((result) => result.ids);
    const got = run(file, [
      { command: "page.select", params: { id: page.id } },
      ...screens.map((screen) => ({
        command: "node.get",
        params: { id: screen.id, fields: FIELDS },
      })),
      ...ids.map((id) => ({ command: "node.get", params: { id, fields: FIELDS } })),
    ]).slice(1);
    const byId = new Map(got.map((node) => [node.id, node]));
    for (const screen of screens) {
      const frame = byId.get(screen.id)?.absoluteBounds;
      if (!frame) continue;
      const phone = frame.width <= PHONE;
      const cut = [];
      const visit = (id) => {
        const node = byId.get(id);
        if (!node || node.visible === false || SHAPES.has(String(node.type).toUpperCase())) return;
        const box = node.absoluteBounds;
        if (box && box.width > 0 && box.height > 0) {
          const past = Math.max(
            phone ? 0 : box.y + box.height - (frame.y + frame.height),
            box.x + box.width - (frame.x + frame.width),
            frame.y - box.y,
            frame.x - box.x,
          );
          if (past > CUT) {
            cut.push(`"${node.name}" by ${Math.round(past)}`);
            return;
          }
        }
        // A phone's list may scroll inside a clipping frame. A desktop screen shows its whole page,
        // so what a frame inside clips past the screen's edge counts there too.
        if (node.clip && phone) return;
        for (const child of node.children ?? []) visit(child.id);
      };
      for (const child of byId.get(screen.id)?.children ?? []) visit(child.id);
      if (cut.length > 0)
        problems.push(
          `${name}, page "${page.name}": "${screen.name}" cuts off ${cut.slice(0, 3).join(", ")}${cut.length > 3 ? ` and ${cut.length - 3} more` : ""}`,
        );
    }
  }
  return problems;
}

const files = process.argv.slice(2).length > 0 ? process.argv.slice(2) : figcraftFiles(root);
const problems = files.flatMap(lint);
if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(
    `\n${problems.length} screen${problems.length === 1 ? "" : "s"} cut off: let a desktop or tablet screen grow to its content (height hug), keep a phone's content inside its sides, and run this again.`,
  );
  process.exit(1);
}
console.log(`Nothing cut off in ${files.length} file${files.length === 1 ? "" : "s"}.`);
