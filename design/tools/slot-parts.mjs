#!/usr/bin/env node
// Merges components that are one part with different contents into a single component with a
// slot: node design/tools/slot-parts.mjs <file.figcraft> --name "Schedule cell"
//   --mains "^Cell( \\d+)?$" [--frames "^cell$"] [--main-id <id>] [--fuzz 1] [--dry]
//
// --mains names the file's own components to merge (a pattern on the component's name), and
// --frames the plain frames inside screens to take with them (a pattern on the layer's name; only
// frames whose children are all instances). Members are grouped by the part's own look: layout,
// spacing, fill, outline and bindings, not what it holds. Each group becomes one component on the
// page "Components": a frame "content" that is a slot. Every instance of the old components, and
// every frame, is swapped for an instance of it that holds the same children. The old components go.
// --main-id uses a component that already exists (one from the library) in place of making one.
//
// Every screen is rendered before and after. A group is refused, and the file left as it was, when
// a pixel differs by more than --fuzz percent (1 by default: the extra frame can move an edge's
// anti-aliasing by a shade). It needs FigCraft installed.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(name);
  if (at < 0) return fallback;
  const [, value] = args.splice(at, 2);
  return value;
};
const dry = args.includes("--dry");
if (dry) args.splice(args.indexOf("--dry"), 1);
// --accept takes a group whose pictures change, and lists the screens: for a change that is meant.
const accept = args.includes("--accept");
if (accept) args.splice(args.indexOf("--accept"), 1);
const partName = flag("--name", null);
const mainsPattern = flag("--mains", null);
const framesPattern = flag("--frames", null);
const givenMain = flag("--main-id", null);
const fuzz = flag("--fuzz", "1");
const file = args[0];
if (!file || !partName || (!mainsPattern && !framesPattern)) {
  console.error(
    'usage: node design/tools/slot-parts.mjs <file.figcraft> --name "<name>" [--mains <pattern>] [--frames <pattern>] [--main-id <id>] [--fuzz 1] [--dry]',
  );
  process.exit(2);
}
const scratch = mkdtempSync(join(tmpdir(), "slot-parts-"));

function run(target, steps) {
  if (steps.length === 0) return [];
  const script = join(scratch, "script.json");
  writeFileSync(script, JSON.stringify(steps));
  let out;
  try {
    out = execFileSync(CLI, ["run", script, "--in", target, "--out", target, "--in-place"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 1 << 30,
    });
  } catch (error) {
    out = String(error.stdout ?? "");
    if (!out.includes("{")) throw new Error(String(error.stderr ?? error.message).slice(0, 300));
  }
  const lines = out
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line));
  const failed = lines.find((line) => line.ok === false || line.error);
  if (failed) throw new Error(String(failed.command) + ": " + String(failed.error).slice(0, 300));
  return lines.map((line) => line.result);
}

function read(target) {
  const doc = JSON.parse(
    execFileSync("unzip", ["-p", target, "document.json"], {
      encoding: "utf8",
      maxBuffer: 1 << 30,
    }),
  );
  const { pages, nodes } = doc;
  const pageOf = (id) => {
    let node = nodes[id];
    while (node && !pages.includes(node.parent)) node = nodes[node.parent];
    return node?.parent;
  };
  const screens = [];
  const inScreen = new Set();
  const mark = (id) => {
    inScreen.add(id);
    for (const child of nodes[id]?.children ?? []) mark(child);
  };
  const screensIn = (id) => {
    for (const child of nodes[id].children ?? []) {
      const node = nodes[child];
      if (node.type === "section") screensIn(child);
      else if (node.type === "frame") {
        screens.push(child);
        for (const inner of node.children ?? []) mark(inner);
      }
    }
  };
  for (const page of pages) {
    const name = nodes[page].name;
    if (name !== "Cover" && name !== "Components") screensIn(page);
  }
  return { doc, pages, nodes, pageOf, screens, inScreen };
}

const isInstance = (node) => node?.kind?.type === "instance";
// An instance someone placed, not one that came inside another instance.
const placed = (node) => isInstance(node) && node.source === node.kind.component;

/** The part's own look, whatever it holds. */
function look(node) {
  const skip = new Set([
    "id",
    "parent",
    "children",
    "name",
    "transform",
    "width",
    "height",
    "child_layout",
    "type",
    "description",
    "props",
    "prop_refs",
    "var_modes",
    "mirror",
    "source",
    "overrides",
    "kind",
    "visible",
  ]);
  const out = {};
  for (const key of Object.keys(node).sort()) if (!skip.has(key)) out[key] = node[key];
  return JSON.stringify(out);
}

function renderAll(target, state, dir) {
  mkdirSync(dir, { recursive: true });
  const steps = [];
  let page = null;
  for (const screen of state.screens) {
    const at = state.pageOf(screen);
    if (at !== page) steps.push({ command: "page.select", params: { id: at } });
    page = at;
    steps.push({
      command: "file.export",
      params: { ids: [String(screen)], format: "png", scale: 1, path: join(dir, screen + ".png") },
    });
  }
  const copy = join(scratch, "render.figcraft");
  copyFileSync(target, copy);
  run(copy, steps);
}

function differs(a, b) {
  if (!existsSync(a) || !existsSync(b)) return "no picture";
  // A part at a part-pixel place (a fifth of 976) draws its edge a shade differently once it sits
  // one frame deeper. Such a difference is one pixel wide, so it is gone when the difference is
  // worn down by a pixel; a part that moved or changed is not.
  try {
    const left = execFileSync(
      "magick",
      [
        a,
        b,
        "-compose",
        "difference",
        "-composite",
        "-colorspace",
        "Gray",
        "-threshold",
        fuzz + "%",
        "-morphology",
        "Erode",
        "Square:1",
        "-format",
        "%[fx:int(mean*w*h+0.5)]",
        "info:",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
    if (left === "0") return null;
  } catch {
    // Pictures of different sizes: counted below.
  }
  try {
    execFileSync("magick", ["compare", "-metric", "AE", "-fuzz", fuzz + "%", a, b, "null:"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return null;
  } catch (error) {
    const said = String(error.stderr ?? "")
      .trim()
      .split(" ")[0];
    return said === "0" ? null : said || "differs";
  }
}

function brandOf(state, id) {
  const brand = (state.doc.variables?.collections ?? []).find(
    (collection) => collection.name === "Brand",
  );
  if (!brand) return [];
  for (let node = state.nodes[id]; node; node = state.nodes[node.parent]) {
    const named = brand.modes.find((one) => one.id === node.var_modes?.[brand.id]);
    if (named) return [named.name];
  }
  return [];
}

/** Makes the slot component from one member and returns its id. */
function build(work, state, member, name, componentsPage) {
  const { nodes, pageOf } = state;
  let right = 0;
  for (const child of nodes[componentsPage].children ?? [])
    right = Math.max(right, (nodes[child].transform?.[4] ?? 0) + (nodes[child].width ?? 0));
  const [, copied] = run(work, [
    { command: "page.select", params: { id: pageOf(member) } },
    { command: "edit.duplicate", params: { ids: [String(member)] } },
  ]);
  const copy = copied.ids[0];
  const made = run(work, [
    { command: "page.select", params: { id: pageOf(member) } },
    ...(isInstance(nodes[member])
      ? [{ command: "component.detach", params: { ids: [String(copy)] } }]
      : []),
    { command: "node.reparent", params: { ids: [String(copy)], parent: String(componentsPage) } },
    { command: "page.select", params: { id: componentsPage } },
    {
      command: "node.create",
      params: {
        type: "frame",
        name,
        x: Math.round(right) + 200,
        y: 0,
        props: { layout: "vertical", fill: "none" },
      },
    },
  ]);
  const outer = made.pop().id;
  const inner = read(work).nodes[copy];
  if (!inner.layout || inner.layout.mode === "none")
    throw new Error("the part has no auto layout, so it cannot hug what it holds");
  run(work, [
    { command: "page.select", params: { id: componentsPage } },
    { command: "node.reparent", params: { ids: [String(copy)], parent: String(outer) } },
    ...((inner.children ?? []).length > 0
      ? [{ command: "edit.delete", params: { ids: inner.children.map(String) } }]
      : []),
    // A slot part has no least size of its own: what it holds gives it one.
    {
      command: "node.set",
      params: {
        id: String(copy),
        name: "content",
        visible: true,
        sizingH: "hug",
        sizingV: "hug",
        minHeight: null,
        minWidth: null,
      },
    },
    {
      command: "node.set",
      params: {
        id: String(outer),
        sizingH: "hug",
        sizingV: "hug",
        minHeight: null,
        minWidth: null,
      },
    },
    ...brandOf(state, member).map((mode) => ({
      command: "variable.setMode",
      params: { ids: [String(outer)], collection: "Brand", mode },
    })),
    { command: "component.create", params: { ids: [String(outer)] } },
  ]);
  run(work, [
    { command: "page.select", params: { id: componentsPage } },
    { command: "component.makeSlot", params: { id: String(copy), name: "content" } },
  ]);
  return outer;
}

function merge(group, name, state, componentsPage) {
  const { nodes, pageOf } = state;
  const work = join(scratch, "work.figcraft");
  copyFileSync(file, work);
  const main = givenMain
    ? Number(givenMain)
    : build(work, state, group.members[0], name, componentsPage);
  // Each member's box, for a member with a fixed size.
  const steps = [];
  let page = null;
  const select = (list, id) => {
    if (pageOf(id) !== page) {
      page = pageOf(id);
      list.push({ command: "page.select", params: { id: page } });
    }
  };
  for (const member of group.members) {
    select(steps, member);
    steps.push({ command: "node.get", params: { id: String(member) } });
  }
  const boxes = run(work, steps)
    .filter((result) => result?.absoluteBounds)
    .map((result) => result.absoluteBounds);
  // 1. Each instance becomes a frame again, and gets an instance of the slot component beside it.
  const first = [];
  page = null;
  for (const member of group.members) {
    select(first, member);
    if (isInstance(nodes[member]))
      first.push({ command: "component.detach", params: { ids: [String(member)] } });
    first.push({
      command: "instance.create",
      params: { component: String(main), parent: String(nodes[member].parent) },
    });
  }
  const instances = run(work, first)
    .filter((result, i) => first[i].command === "instance.create")
    .map((result) => result.id);
  // 2. The children move into the slot; the instance takes the member's place, name and size.
  const now = read(work).nodes;
  const second = [];
  page = null;
  group.members.forEach((member, i) => {
    const node = now[member];
    const parent = now[node.parent];
    const instance = instances[i];
    const slot = now[instance].children[0];
    const layout = node.child_layout ?? nodes[member].child_layout ?? {};
    const flows = parent.layout && parent.layout.mode !== "none" && !layout.absolute;
    select(second, member);
    if ((node.children ?? []).length > 0)
      second.push({
        command: "node.reparent",
        params: { ids: node.children.map(String), parent: String(slot) },
      });
    second.push({
      command: "node.reparent",
      params: {
        ids: [String(instance)],
        parent: String(node.parent),
        index: parent.children.indexOf(member),
      },
    });
    const set = { id: String(instance), name: nodes[member].name ?? node.name };
    if (node.visible === false) set.visible = false;
    // A part that hugs children that fill has its size from elsewhere (a least width, its
    // parent): the instance keeps that size and the slot fills it.
    const kids = (node.children ?? []).map((child) => now[child]?.child_layout ?? {});
    const heldH = flows && layout.sizing_h === "hug" && kids.some((kid) => kid.sizing_h === "fill");
    const heldV =
      flows &&
      layout.sizing_v === "hug" &&
      kids.some((kid) => kid.sizing_v === "fill") &&
      kids.every((kid) => kid.sizing_v !== "hug");
    const fillH = !flows || layout.sizing_h !== "hug" || heldH;
    const fillV = !flows || layout.sizing_v !== "hug" || heldV;
    if (flows) {
      if (layout.sizing_h === "fixed" || heldH) set.width = boxes[i].width;
      if (layout.sizing_v === "fixed" || heldV) set.height = boxes[i].height;
    } else {
      if (layout.absolute) set.absolute = true;
      Object.assign(set, {
        x: node.transform?.[4] ?? 0,
        y: node.transform?.[5] ?? 0,
        width: boxes[i].width,
        height: boxes[i].height,
      });
    }
    second.push({ command: "node.set", params: set });
    if (flows)
      second.push({
        command: "node.set",
        params: {
          id: String(instance),
          sizingH: heldH ? "fixed" : layout.sizing_h,
          sizingV: heldV ? "fixed" : layout.sizing_v,
        },
      });
    const inner = {};
    if (fillH) inner.sizingH = "fill";
    if (fillV) inner.sizingV = "fill";
    if (Object.keys(inner).length > 0)
      second.push({ command: "node.set", params: { id: String(slot), ...inner } });
    second.push({ command: "edit.delete", params: { ids: [String(member)] } });
  });
  run(work, second);
  // 3. The old components go.
  if (group.mains.length > 0) {
    const gone = run(work, [
      { command: "page.select", params: { id: componentsPage } },
      { command: "edit.delete", params: { ids: group.mains.map(String) } },
    ]).pop();
    if ((gone?.orphaned ?? []).length > 0)
      throw new Error(gone.orphaned.length + " instances would lose their component");
  }
  // 4. The pictures.
  const after = join(scratch, "after");
  renderAll(work, state, after);
  for (const screen of state.screens) {
    const said = differs(join(scratch, "before", screen + ".png"), join(after, screen + ".png"));
    if (said) {
      // SLOT_KEEP=<dir> keeps the refused file and the two pictures, to see why.
      if (process.env.SLOT_KEEP) {
        mkdirSync(process.env.SLOT_KEEP, { recursive: true });
        copyFileSync(work, join(process.env.SLOT_KEEP, "refused.figcraft"));
        copyFileSync(
          join(scratch, "before", screen + ".png"),
          join(process.env.SLOT_KEEP, "before.png"),
        );
        copyFileSync(join(after, screen + ".png"), join(process.env.SLOT_KEEP, "after.png"));
      }
      if (accept) {
        console.log("changed  " + nodes[screen].name + " (" + said + ")");
        continue;
      }
      throw new Error('"' + nodes[screen].name + '" differs (' + said + ")");
    }
  }
  copyFileSync(work, file);
}

const state = read(file);
const componentsPage = state.pages.find((page) => state.nodes[page].name === "Components");
if (!componentsPage) throw new Error('the file has no page "Components"');
const { nodes } = state;
const mains = mainsPattern
  ? (nodes[componentsPage].children ?? []).filter(
      (id) => nodes[id].type === "component" && new RegExp(mainsPattern).test(nodes[id].name ?? ""),
    )
  : [];
const frames = framesPattern
  ? [...state.inScreen].filter((id) => {
      const node = nodes[id];
      if (
        node.mirror ||
        node.source ||
        node.type !== "frame" ||
        !new RegExp(framesPattern).test(node.name ?? "")
      )
        return false;
      return (
        (node.children ?? []).length > 0 && node.children.every((child) => isInstance(nodes[child]))
      );
    })
  : [];
const groups = new Map();
const groupFor = (key) => {
  if (!groups.has(key)) groups.set(key, { mains: [], members: [], key });
  return groups.get(key);
};
for (const main of mains) groupFor(look(nodes[main])).mains.push(main);
for (const [id, node] of Object.entries(nodes)) {
  if (placed(node) && mains.includes(node.kind.component))
    groupFor(look(nodes[node.kind.component])).members.push(Number(id));
}
for (const frame of frames) groupFor(look(nodes[frame])).members.push(frame);
const ordered = [...groups.values()]
  .filter((group) => group.members.length > 0)
  .sort((a, b) => b.members.length - a.members.length);
const describe = (group) => {
  const node = nodes[group.mains[0] ?? group.members[0]];
  const layout = node.layout ?? {};
  return [
    layout.mode,
    "gap " + layout.gap,
    "padding " + (layout.padding ?? []).join(" "),
    (node.fills ?? []).length ? "filled" : "no fill",
    (node.strokes ?? []).length ? "outlined" : "no outline",
  ].join(", ");
};
if (dry) {
  for (const group of ordered)
    console.log(
      group.members.length +
        " members, " +
        group.mains.length +
        " components: " +
        describe(group) +
        " [" +
        group.mains.map((id) => nodes[id].name).join(", ") +
        "]",
    );
  process.exit(0);
}
renderAll(file, state, join(scratch, "before"));
let made = 0;
let replaced = 0;
const refused = [];
const taken = new Set(
  Object.values(nodes)
    .filter((node) => node.type === "component" || node.type === "componentSet")
    .map((node) => node.name),
);
ordered.forEach((group, i) => {
  let name = i === 0 ? partName : partName + " " + (i + 1);
  for (let n = 2; taken.has(name) && !givenMain; n++) name = partName + " " + (i + n);
  taken.add(name);
  try {
    // A later group reads the file as the earlier one left it.
    merge(group, name, i === 0 ? state : read(file), componentsPage);
    made++;
    replaced += group.members.length;
    console.log(
      "made     " +
        name +
        ": " +
        group.members.length +
        " members, in place of " +
        group.mains.length +
        " components (" +
        describe(group) +
        ")",
    );
  } catch (error) {
    refused.push(name);
    console.log(
      "refused  " +
        name +
        ": " +
        group.members.length +
        " members (" +
        describe(group) +
        "): " +
        error.message,
    );
  }
});
console.log(
  "\n" + made + " made, " + replaced + " members swapped, " + refused.length + " refused.",
);
