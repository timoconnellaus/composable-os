#!/usr/bin/env node
// Makes the parts a product file draws more than once into components (design/README.md, How the
// design files are laid out): node design/tools/componentize.mjs <file.figcraft> [--page <name>]
// [--min 3] [--limit <groups>] [--dry]
//
// It fingerprints every plain frame inside a screen by its structure (child kinds and order,
// layout, bindings, styles), leaving out what an instance can carry: text, visibility, its own
// size and place, and the properties and variants of the instances inside it. Frames with the same
// fingerprint are a group. For each group of --min or more it makes one component on the page
// "Components", with a text or visibility property for whatever differs, and swaps every member
// for an instance. Inner groups go first, so an outer part is built from the inner ones.
//
// Every screen a group touches is rendered before and after. Any pixel that differs refuses the
// group: the file is left as it was for that group, and the group is listed at the end.
// It needs FigCraft installed. It leaves the library's components alone.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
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
const onlyPage = flag("--page", null);
const min = Number(flag("--min", 3));
const limit = Number(flag("--limit", Number.POSITIVE_INFINITY));
const file = args[0];
if (!file) {
  console.error(
    "usage: node design/tools/componentize.mjs <file.figcraft> [--page <name>] [--min 3] [--limit n] [--dry]",
  );
  process.exit(2);
}
const scratch = mkdtempSync(join(tmpdir(), "componentize-"));

/** Runs a script on the file in place. Returns each step's result; throws on a failed step. */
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

function documentOf(target) {
  const doc = JSON.parse(
    execFileSync("unzip", ["-p", target, "document.json"], {
      encoding: "utf8",
      maxBuffer: 1 << 30,
    }),
  );
  return doc;
}

/** What the script needs to know about the file as it is now. */
function read(target) {
  const doc = documentOf(target);
  const { pages, nodes } = doc;
  const isInstance = (node) => node?.kind?.type === "instance";
  const pageOf = (id) => {
    let node = nodes[id];
    while (node && !pages.includes(node.parent)) node = nodes[node.parent];
    return node?.parent;
  };
  // A screen is a frame in a section, on a page other than Cover and Components.
  const screenOf = new Map();
  const mark = (id, screen) => {
    screenOf.set(id, screen);
    for (const child of nodes[id]?.children ?? []) mark(child, screen);
  };
  const screensIn = (id) => {
    for (const child of nodes[id].children ?? []) {
      const node = nodes[child];
      if (node.type === "section") screensIn(child);
      else if (node.type === "frame") for (const inner of node.children ?? []) mark(inner, child);
    }
  };
  for (const page of pages) {
    const name = nodes[page].name;
    if (name === "Cover" || name === "Components") continue;
    if (onlyPage && name !== onlyPage) continue;
    screensIn(page);
  }
  const plainFrame = (node) => node && !node.mirror && !node.source && node.type === "frame";
  // A part is not most of a screen: the wrapper that holds a screen's whole content stays a frame.
  const share = (id) => {
    const screen = nodes[screenOf.get(id)];
    return (
      ((nodes[id].width ?? 0) * (nodes[id].height ?? 0)) /
      ((screen.width ?? 1) * (screen.height ?? 1))
    );
  };
  const candidates = [...screenOf.keys()].filter(
    (id) => plainFrame(nodes[id]) && (nodes[id].children ?? []).length > 0 && share(id) < 0.4,
  );
  return { doc, pages, nodes, isInstance, pageOf, screenOf, candidates };
}

const BASE = new Set([
  "mirror",
  "id",
  "source",
  "parent",
  "children",
  "overrides",
  "prop_refs",
  "name",
]);

/** The fingerprint functions for one reading of the file. */
function fingerprints(state) {
  const { nodes, isInstance } = state;
  const cleanMemo = new Map();
  // An instance nothing reaches into: only its properties and its variant are its own.
  const clean = (id) => {
    if (cleanMemo.has(id)) return cleanMemo.get(id);
    const under = (child) => {
      const node = nodes[child];
      if (!node?.mirror) return false;
      for (const key of Object.keys(node)) {
        if (BASE.has(key)) continue;
        if (key === "kind" && Object.keys(node.kind?.props ?? {}).length === 0) continue;
        if (key === "var_modes" && Object.keys(node.var_modes ?? {}).length === 0) continue;
        // A bound colour shows resolved on the copy; it is an override only when the copy lists it.
        if ((key === "fills" || key === "strokes") && !(node.overrides ?? []).includes(key))
          continue;
        // A copy inside a resized instance carries the size its layout gives it.
        if (
          ["transform", "width", "height"].includes(key) &&
          !(node.overrides ?? []).some((o) => o === "size" || o === "resizing" || o === "position")
        )
          continue;
        return false;
      }
      return (node.children ?? []).every(under);
    };
    const result = (nodes[id].children ?? []).every(under);
    cleanMemo.set(id, result);
    return result;
  };
  const family = (component) => {
    const main = nodes[component];
    const set = nodes[main?.parent];
    return set?.type === "componentSet" ? "set:" + set.id : "main:" + component;
  };
  const sized = (node, parent, out) => {
    const layout = node.child_layout;
    const free = !parent?.layout || parent.layout.mode === "none" || layout?.absolute;
    if (free) {
      out.x = Math.round(node.transform?.[4] ?? 0);
      out.y = Math.round(node.transform?.[5] ?? 0);
    }
    if (free || layout?.sizing_h === "fixed") out.w = Math.round(node.width ?? 0);
    if (free || layout?.sizing_v === "fixed") out.h = Math.round(node.height ?? 0);
  };
  const memo = new Map();
  const print = (id, root) => {
    if (!root && memo.has(id)) return memo.get(id);
    const node = nodes[id];
    const out = {};
    const skip = new Set([
      "id",
      "parent",
      "children",
      "name",
      "transform",
      "width",
      "height",
      "prop_refs",
      "overrides",
      "mirror",
    ]);
    let descend = true;
    if (isInstance(node)) {
      // Its properties, its variant and whether it shows go to the instance that replaces the frame.
      skip.add("kind");
      skip.add("source");
      if (!nodes[node.parent]?.mirror) skip.add("visible");
      if (clean(id)) {
        out.instance = family(node.kind.component);
        descend = false;
      } else out.instance = "main:" + node.kind.component;
    } else if (!node.mirror) {
      skip.add("visible");
      const ranged = Object.keys(node).some(
        (key) => /range|run|segment/i.test(key) && (node[key]?.length ?? 0) > 0,
      );
      if (!ranged) skip.add("characters");
    }
    if (root) skip.add("child_layout");
    for (const key of Object.keys(node).sort()) {
      if (skip.has(key)) continue;
      // A mode cleared back to Auto leaves an empty list behind: the same as none.
      if (key === "var_modes" && Object.keys(node.var_modes ?? {}).length === 0) continue;
      // An instance or a copy shows a bound colour resolved; it is its own only when listed.
      if (
        (key === "fills" || key === "strokes") &&
        node.mirror &&
        !(node.overrides ?? []).includes(key)
      )
        continue;
      out[key] = node[key];
    }
    // A bound colour is the variable, whatever it resolves to in this frame's theme: a dark screen
    // draws the same part.
    const boundTo = (start) => Object.keys(node.bound ?? {}).some((key) => key.startsWith(start));
    for (const paints of ["fills", "strokes"])
      if (Array.isArray(out[paints]) && boundTo(paints.slice(0, -1)))
        out[paints] = out[paints].map((paint) => ({ ...paint, color: undefined }));
    if (!root) sized(node, nodes[node.parent], out);
    if (descend) out.children = (node.children ?? []).map((child) => print(child, false));
    const text = JSON.stringify(out);
    if (!root) memo.set(id, text);
    return text;
  };
  return { print, clean };
}

/** Groups of candidates with one fingerprint, innermost first. */
function groupsOf(state, refused) {
  const { nodes, candidates } = state;
  const { print, clean } = fingerprints(state);
  const byPrint = new Map();
  for (const id of candidates) {
    const key = print(id, true);
    byPrint.set(key, [...(byPrint.get(key) ?? []), id]);
  }
  const groups = [...byPrint]
    .filter(([, members]) => members.length >= min)
    .map(([key, members]) => ({ key, members }));
  const grouped = new Set(
    groups.filter((group) => !refused.has(group.key)).flatMap((group) => group.members),
  );
  const holdsGrouped = (id, top) => {
    for (const child of nodes[id].children ?? []) {
      if (grouped.has(child) || holdsGrouped(child, false)) return true;
    }
    return false;
  };
  for (const group of groups)
    group.ready = !group.members.some((member) => holdsGrouped(member, true));
  return { groups, clean };
}

const titled = (name) => (name ? name[0].toUpperCase() + name.slice(1) : "Part");

function nameFor(state, members, taken) {
  const counts = new Map();
  for (const member of members) {
    const name = state.nodes[member].name ?? "part";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const base = titled([...counts].sort((a, b) => b[1] - a[1])[0][0]);
  let name = base;
  for (let n = 2; taken.has(name); n++) name = base + " " + n;
  taken.add(name);
  return name;
}

const before = new Map();
function renderScreens(target, state, screens, dir) {
  const steps = [];
  let page = null;
  const paths = new Map();
  for (const screen of screens) {
    const at = state.pageOf(screen);
    if (at !== page) steps.push({ command: "page.select", params: { id: at } });
    page = at;
    const path = join(dir, screen + ".png");
    paths.set(screen, path);
    steps.push({
      command: "file.export",
      params: { ids: [String(screen)], format: "png", scale: 1, path },
    });
  }
  // Exports change nothing, so they run on a copy.
  const copy = join(scratch, "render.figcraft");
  copyFileSync(target, copy);
  run(copy, steps);
  return paths;
}

function samePixels(a, b) {
  if (!existsSync(a) || !existsSync(b)) return "no picture";
  try {
    const out = execFileSync("magick", ["compare", "-metric", "AE", a, b, "null:"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return out.trim().split(" ")[0] === "0" || out.trim() === "" ? null : out.trim();
  } catch (error) {
    const said = String(error.stderr ?? "")
      .trim()
      .split(" ")[0];
    return said === "0" ? null : said || "differs";
  }
}

/** The pairs (member's layer, first member's layer) down two frames of one shape. */
function pairs(state, clean, a, b, out = [], underInstance = false) {
  const { nodes, isInstance } = state;
  out.push([a, b, underInstance]);
  const node = nodes[a];
  if (isInstance(node) && clean(a)) return out;
  const mine = node.children ?? [];
  const theirs = nodes[b].children ?? [];
  for (let i = 0; i < mine.length; i++)
    pairs(state, clean, mine[i], theirs[i], out, underInstance || isInstance(node));
  return out;
}

/** The brand the member's screen is drawn in, so the main component shows in it too. */
function brandOf(state, member) {
  const brand = (state.doc.variables?.collections ?? []).find(
    (collection) => collection.name === "Brand",
  );
  if (!brand) return [];
  for (let node = state.nodes[member]; node; node = state.nodes[node.parent]) {
    const mode = node.var_modes?.[brand.id];
    const named = brand.modes.find((one) => one.id === mode);
    if (named) return [named.name];
  }
  return [];
}

let cursor = null;
function placeFor(state, componentsPage, width, height) {
  if (!cursor) {
    let right = 0;
    for (const child of state.nodes[componentsPage].children ?? []) {
      const node = state.nodes[child];
      right = Math.max(right, (node.transform?.[4] ?? 0) + (node.width ?? 0));
    }
    cursor = { x: Math.round(right) + 400, y: 0, wide: 0 };
  }
  if (cursor.y > 6000) cursor = { x: cursor.x + cursor.wide + 160, y: 0, wide: 0 };
  const at = { x: cursor.x, y: cursor.y };
  cursor.y += Math.round(height) + 80;
  cursor.wide = Math.max(cursor.wide, Math.round(width));
  return at;
}

function componentize(group, state, clean, name, componentsPage) {
  const { nodes, pageOf, screenOf, isInstance } = state;
  const [first, ...rest] = group.members;
  const members = group.members;
  const screens = [...new Set(members.map((member) => screenOf.get(member)))];
  const missing = screens.filter((screen) => !before.has(screen));
  if (missing.length > 0)
    for (const [screen, path] of renderScreens(file, state, missing, join(scratch, "before")))
      before.set(screen, path);

  const work = join(scratch, "work.figcraft");
  copyFileSync(file, work);
  // 1. A copy of the first member, with the id of each layer's copy.
  const [, copied] = run(work, [
    { command: "page.select", params: { id: pageOf(first) } },
    { command: "edit.duplicate", params: { ids: [String(first)], map: true } },
  ]);
  const map = copied.map ?? {};
  const copy = map[first] ?? copied.ids?.[0];
  if (!copy) throw new Error("the copy has no id");
  // 2. It moves to Components and becomes the main component.
  const at = placeFor(state, componentsPage, nodes[first].width ?? 100, nodes[first].height ?? 100);
  const made = run(work, [
    { command: "page.select", params: { id: pageOf(first) } },
    { command: "node.reparent", params: { ids: [String(copy)], parent: String(componentsPage) } },
    { command: "page.select", params: { id: componentsPage } },
    { command: "node.set", params: { id: String(copy), x: at.x, y: at.y, name, visible: true } },
    ...brandOf(state, first).map((mode) => ({
      command: "variable.setMode",
      params: { ids: [String(copy)], collection: "Brand", mode },
    })),
    { command: "component.create", params: { ids: [String(copy)] } },
  ]).pop();
  const main = made?.id ?? made?.ids?.[0] ?? made?.component ?? copy;

  // What differs between the members, layer by layer.
  const perMember = new Map(members.map((member) => [member, pairs(state, clean, member, first)]));
  const count = perMember.get(first).length;
  const properties = [];
  const taken = new Set();
  const propertyName = (layer, kind) => {
    const base = (nodes[layer].name ?? kind).replace(/[#=]/g, " ").trim() || kind;
    let unique = kind === "visible" ? "has " + base : base;
    for (let n = 2; taken.has(unique); n++)
      unique = (kind === "visible" ? "has " + base : base) + " " + n;
    taken.add(unique);
    return unique;
  };
  const later = new Map(members.map((member) => [member, []]));
  const values = new Map(members.map((member) => [member, {}]));
  for (let i = 0; i < count; i++) {
    const [layer, , underInstance] = perMember.get(first)[i];
    const node = nodes[layer];
    const each = members.map((member) => nodes[perMember.get(member)[i][0]]);
    const own = !underInstance && i > 0;
    const texts = new Set(each.map((one) => one.characters));
    const shown = new Set(each.map((one) => one.visible !== false));
    if (node.type === "text" && !node.mirror && texts.size > 1) {
      if (own) {
        const property = propertyName(layer, "text");
        properties.push({
          command: "component.addProperty",
          params: {
            id: String(map[layer]),
            name: property,
            type: "text",
            layer: String(map[layer]),
          },
        });
        members.forEach((member, m) => {
          values.get(member)[property] = each[m].characters;
        });
      } else
        for (const [m, member] of members.entries())
          later.get(member).push({ source: map[layer], set: { characters: each[m].characters } });
    }
    if (i > 0 && shown.size > 1) {
      if (own) {
        const property = propertyName(layer, "visible");
        properties.push({
          command: "component.addProperty",
          params: {
            id: String(map[layer]),
            name: property,
            type: "boolean",
            default: nodes[layer].visible !== false,
            layer: String(map[layer]),
          },
        });
        members.forEach((member, m) => {
          values.get(member)[property] = each[m].visible !== false;
        });
      } else
        for (const [m, member] of members.entries())
          later
            .get(member)
            .push({ source: map[layer], set: { visible: each[m].visible !== false } });
    }
    if (isInstance(node)) {
      members.forEach((member, m) => {
        const one = each[m];
        if (one.kind.component !== node.kind.component)
          later.get(member).push({ source: map[layer], swap: one.kind.component });
        const changed = {};
        for (const [key, value] of Object.entries(one.kind.props ?? {})) {
          if (
            JSON.stringify(value) !== JSON.stringify(node.kind.props?.[key]) ||
            one.kind.component !== node.kind.component
          )
            changed[key] = value;
        }
        if (Object.keys(changed).length > 0)
          later.get(member).push({ source: map[layer], properties: changed });
      });
    }
  }
  // 3. The properties, then an instance beside each member.
  const steps = [{ command: "page.select", params: { id: componentsPage } }, ...properties];
  let page = componentsPage;
  for (const member of members) {
    if (pageOf(member) !== page) {
      page = pageOf(member);
      steps.push({ command: "page.select", params: { id: page } });
    }
    steps.push({
      command: "instance.create",
      params: { component: String(main), parent: String(nodes[member].parent) },
    });
  }
  const results = run(work, steps);
  const names = results
    .slice(1, 1 + properties.length)
    .map((result, i) => result?.name ?? result?.property ?? properties[i].params.name);
  const renamed = new Map(properties.map((step, i) => [step.params.name, names[i]]));
  const instances = results
    .filter((result, i) => steps[i].command === "instance.create")
    .map((result) => result.id);
  // 4. Each instance takes its member's place, size, name and values; the member goes.
  const swap = [];
  page = null;
  const ordered = members
    .map((member, i) => ({ member, instance: instances[i] }))
    .sort(
      (a, b) =>
        nodes[nodes[a.member].parent].children.indexOf(a.member) -
        nodes[nodes[b.member].parent].children.indexOf(b.member),
    );
  for (const { member, instance } of ordered) {
    const node = nodes[member];
    const parent = nodes[node.parent];
    if (pageOf(member) !== page) {
      page = pageOf(member);
      swap.push({ command: "page.select", params: { id: page } });
    }
    swap.push({
      command: "node.reparent",
      params: {
        ids: [String(instance)],
        parent: String(node.parent),
        index: parent.children.indexOf(member),
      },
    });
    const layout = node.child_layout ?? {};
    const flows = parent.layout && parent.layout.mode !== "none" && !layout.absolute;
    const set = { id: String(instance), name: node.name };
    if (node.visible === false) set.visible = false;
    if (flows) {
      if (layout.sizing_h !== "fill") set.width = node.width;
      if (layout.sizing_v !== "fill") set.height = node.height;
    } else {
      if (layout.absolute) set.absolute = true;
      Object.assign(set, {
        x: node.transform?.[4] ?? 0,
        y: node.transform?.[5] ?? 0,
        width: node.width,
        height: node.height,
      });
    }
    swap.push({ command: "node.set", params: set });
    if (flows)
      swap.push({
        command: "node.set",
        // A fixed-size child's document leaves its sizing out: fixed is the default.
        params: {
          id: String(instance),
          sizingH: layout.sizing_h ?? "fixed",
          sizingV: layout.sizing_v ?? "fixed",
        },
      });
    const limits = {};
    for (const [key, to] of [
      ["min_w", "minWidth"],
      ["max_w", "maxWidth"],
      ["min_h", "minHeight"],
      ["max_h", "maxHeight"],
    ])
      if (layout[key] != null) limits[to] = layout[key];
    if (Object.keys(limits).length > 0)
      swap.push({ command: "node.set", params: { id: String(instance), ...limits } });
    const mine = Object.fromEntries(
      Object.entries(values.get(member)).map(([key, value]) => [renamed.get(key) ?? key, value]),
    );
    if (Object.keys(mine).length > 0)
      swap.push({
        command: "instance.setProperties",
        params: { ids: [String(instance)], properties: mine },
      });
    swap.push({ command: "edit.delete", params: { ids: [String(member)] } });
  }
  run(work, swap);
  // 5. What the instances inside carry: variants, properties, and text in their slots.
  if ([...later.values()].some((list) => list.length > 0)) {
    const now = documentOf(work).nodes;
    const inner = [];
    page = null;
    members.forEach((member, i) => {
      const list = later.get(member);
      if (list.length === 0) return;
      const bySource = new Map();
      const walk = (id) => {
        const node = now[id];
        if (!node) return;
        if (node.source != null) bySource.set(node.source, id);
        for (const child of node.children ?? []) walk(child);
      };
      walk(instances[i]);
      if (pageOf(member) !== page) {
        page = pageOf(member);
        inner.push({ command: "page.select", params: { id: page } });
      }
      for (const change of list) {
        const target = bySource.get(change.source);
        if (target == null) throw new Error("no layer in the instance for " + change.source);
        if (change.swap)
          inner.push({
            command: "instance.swap",
            params: { ids: [String(target)], component: String(change.swap) },
          });
        if (change.properties)
          inner.push({
            command: "instance.setProperties",
            params: { ids: [String(target)], properties: change.properties },
          });
        if (change.set)
          inner.push({ command: "node.set", params: { id: String(target), ...change.set } });
      }
    });
    run(work, inner);
  }
  // 6. Not one pixel may move.
  const after = renderScreens(work, state, screens, join(scratch, "after"));
  for (const screen of screens) {
    const differs = samePixels(before.get(screen), after.get(screen));
    if (differs) throw new Error('"' + nodes[screen].name + '" differs (' + differs + ")");
  }
  copyFileSync(work, file);
  return { main, properties: names };
}

execFileSync("mkdir", ["-p", join(scratch, "before"), join(scratch, "after")]);
const refused = new Map();
const made = [];
let replaced = 0;
for (;;) {
  const state = read(file);
  const componentsPage = state.pages.find((page) => state.nodes[page].name === "Components");
  if (!componentsPage) throw new Error('the file has no page "Components"');
  const { groups, clean } = groupsOf(state, new Set(refused.keys()));
  const open = groups
    .filter((group) => group.ready && !refused.has(group.key))
    .sort((a, b) => b.members.length - a.members.length);
  if (dry) {
    for (const group of groups.sort((a, b) => b.members.length - a.members.length))
      console.log(
        String(group.members.length).padStart(4) +
          "  " +
          (state.nodes[group.members[0]].name ?? "") +
          (group.ready ? "" : "  (after its inner parts)"),
      );
    console.log(
      "\n" +
        groups.length +
        " groups of " +
        min +
        " or more, " +
        groups.reduce((n, group) => n + group.members.length, 0) +
        " layers.",
    );
    break;
  }
  if (open.length === 0 || made.length + refused.size >= limit) break;
  const group = open[0];
  const taken = new Set(
    Object.values(state.nodes)
      .filter((node) => node.type === "component" || node.type === "componentSet")
      .map((node) => node.name),
  );
  const name = nameFor(state, group.members, taken);
  const where = [
    ...new Set(group.members.map((member) => state.nodes[state.pageOf(member)].name)),
  ].join(", ");
  try {
    const { properties } = componentize(group, state, clean, name, componentsPage);
    made.push({ name, members: group.members.length, where, properties });
    replaced += group.members.length;
    console.log(
      "made     " +
        name +
        " x" +
        group.members.length +
        " (" +
        where +
        ")" +
        (properties.length ? " [" + properties.join(", ") + "]" : ""),
    );
  } catch (error) {
    refused.set(group.key, { name, members: group.members.length, where, why: error.message });
    console.log(
      "refused  " + name + " x" + group.members.length + " (" + where + "): " + error.message,
    );
  }
}
if (!dry) {
  console.log(
    "\n" +
      made.length +
      " groups made, " +
      replaced +
      " layers replaced, " +
      refused.size +
      " groups refused.",
  );
  if (refused.size > 0) {
    console.log("\nRefused, for a person to look at:");
    for (const { name, members, where, why } of refused.values())
      console.log("  " + name + " x" + members + " (" + where + "): " + why);
  }
}
