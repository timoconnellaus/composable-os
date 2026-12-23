#!/usr/bin/env node
// Turns a product shell that is a set of whole-shell variants into one component:
//   node design/tools/one-shell.mjs <file.figcraft> --set "Trade shell / desktop" [--fuzz 3]
//
// Each old variant is the library's shell with its slots filled for one page: which slice and which
// place are current, the place's tabs, whether there is a sidebar. That state belongs to the parts
// inside (design/README.md, How the design files are laid out). The tool makes one component from
// the first variant. A slot that holds different things in different variants (a slice's menu, a
// place's tabs) gets a component set of its own, one variant for each content. Every screen's
// instance is swapped for an instance of the one shell, set to the same current slice, place, tabs
// and sidebar, with the screen's own page content moved across. The old set goes.
//
// Every screen is rendered before and after; the file is left as it was if a pixel differs by more
// than --fuzz percent. It needs FigCraft installed.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { scratchDir } from "../../scripts/scratch-dir.mjs";

const CLI = process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(name);
  if (at < 0) return fallback;
  const [, value] = args.splice(at, 2);
  return value;
};
const setName = flag("--set", null);
const fuzz = flag("--fuzz", "3");
// --swap keeps each instance and swaps its component, so what a screen set on the shell itself (a
// picture behind it, the clock) stays. Without it each instance is made new and its content moved.
const swapAt = args.indexOf("--swap");
const keep = swapAt >= 0;
if (keep) args.splice(swapAt, 1);
const file = args[0];
if (!file || !setName) {
  console.error(
    'usage: node design/tools/one-shell.mjs <file.figcraft> --set "<component set>" [--fuzz 3]',
  );
  process.exit(2);
}
const scratch = scratchDir("one-shell-");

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
  if (failed)
    throw new Error(
      `${String(failed.command)} (step ${failed.step}): ${String(failed.error).slice(0, 300)}`,
    );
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
  const from = (id, key) => {
    for (let node = nodes[id], n = 0; node && n < 60; node = nodes[node.source], n++)
      if (node[key] != null) return node[key];
    return undefined;
  };
  const screens = [];
  const screensIn = (id) => {
    for (const child of nodes[id].children ?? []) {
      if (nodes[child].type === "section") screensIn(child);
      else if (nodes[child].type === "frame") screens.push(child);
    }
  };
  for (const page of pages)
    if (!["Cover", "Components"].includes(nodes[page].name)) screensIn(page);
  return { doc, pages, nodes, pageOf, from, screens };
}

/** Every property an instance shows: what it and the layers it mirrors set, then the component's defaults. */
function shown(state, id) {
  const { nodes } = state;
  const props = {};
  let component = null;
  for (let node = nodes[id], n = 0; node && n < 60; node = nodes[node.source], n++) {
    if (!isInstance(node)) continue;
    component ??= node.kind.component;
    for (const [key, value] of Object.entries(node.kind.props ?? {}))
      if (!(key in props)) props[key] = value;
  }
  const main = nodes[component];
  const defs = {
    ...(nodes[main?.parent]?.type === "componentSet" ? nodes[main.parent].props : {}),
    ...(main?.props ?? {}),
  };
  for (const [key, def] of Object.entries(defs))
    if (
      !(key in props) &&
      def.type !== "variant" &&
      def.type !== "slot" &&
      def.default !== undefined
    )
      props[key] = def.default;
  return props;
}

const isInstance = (node) => node?.kind?.type === "instance";
const has = (node, what) => (node?.overrides ?? []).includes(what);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** What a shell instance (a variant's, or a screen's) sets below itself: slots and other overrides, by path. */
function settings(state, root) {
  const { nodes } = state;
  const slots = new Map();
  const others = new Map();
  const walk = (id, path) => {
    const node = nodes[id];
    if (!node) return;
    const key = path.join(".");
    // A slot is one an instance fills, or the component's own.
    if (has(node, "slot") || node.prop_refs?.slot) {
      slots.set(key, { id, children: node.children ?? [] });
      return;
    }
    const mine = {};
    // A placed instance keeps its values without the mark an inherited one has.
    if (has(node, "props") || (isInstance(node) && node.source === node.kind.component))
      mine.props = node.kind?.props ?? {};
    if (has(node, "component") && isInstance(node) && path.length > 0)
      mine.component = node.kind.component;
    if (has(node, "visible")) mine.visible = node.visible !== false;
    if (node.kind?.type === "text" && typeof node.kind.characters === "string")
      mine.text = node.kind.characters;
    if (Object.keys(mine).length > 0) others.set(key, mine);
    (node.children ?? []).forEach((child, i) => {
      walk(child, [...path, i]);
    });
  };
  walk(root, []);
  return { slots, others };
}

function renderAll(target, state, dir) {
  mkdirSync(dir, { recursive: true });
  const steps = [];
  let page = null;
  for (const screen of state.screens) {
    if (state.pageOf(screen) !== page) {
      page = state.pageOf(screen);
      steps.push({ command: "page.select", params: { id: page } });
    }
    steps.push({
      command: "file.export",
      params: { ids: [String(screen)], format: "png", scale: 1, path: join(dir, `${screen}.png`) },
    });
  }
  const copy = join(scratch, "render.figcraft");
  copyFileSync(target, copy);
  run(copy, steps);
}

function differs(a, b) {
  if (!existsSync(a) || !existsSync(b)) return "no picture";
  try {
    execFileSync("magick", ["compare", "-metric", "AE", "-fuzz", `${fuzz}%`, a, b, "null:"], {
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

const state = read(file);
const { nodes, pageOf } = state;
const componentsPage = state.pages.find((page) => nodes[page].name === "Components");
// A set on no page is another file's copy, kept for its instances.
const set = Object.values(nodes).find(
  (node) => node.type === "componentSet" && node.name === setName && pageOf(node.id) != null,
);
if (!set || !componentsPage)
  throw new Error(`no component set "${setName}" or no page "Components"`);
const variants = set.children;
const named = (id) => state.from(id, "name");
const labels = (variant) =>
  Object.fromEntries((nodes[variant].name ?? "").split(",").map((part) => part.trim().split("=")));
// Paths run from the variant, or from an instance of it: the two have the same layers below.
const rootOf = (holder) => holder;
const perVariant = new Map(variants.map((variant) => [variant, settings(state, rootOf(variant))]));
// The one shell is made from the variant that fills the most slots, so no library filler is left in it.
const set0 = [...variants].sort(
  (a, b) => perVariant.get(b).slots.size - perVariant.get(a).slots.size,
)[0];
const base = perVariant.get(set0);

// Each slot the variants fill: the same things in every variant (only their state differs), or not.
const struct = (slot) =>
  slot
    ? slot.children
        .map(
          (child) =>
            `${named(child)}:${nodes[nodes[nodes[child].kind?.component]?.parent]?.name ?? ""}`,
        )
        .join("|")
    : "";
const slotPaths = [
  ...new Set(variants.flatMap((variant) => [...perVariant.get(variant).slots.keys()])),
];
const contentSlots = new Map();
const stateSlots = [];
for (const path of slotPaths) {
  const structs = new Map();
  for (const variant of variants) {
    const key = struct(perVariant.get(variant).slots.get(path));
    structs.set(key, [...(structs.get(key) ?? []), variant]);
  }
  if (structs.size === 1) stateSlots.push(path);
  else
    contentSlots.set(path, {
      structs: new Map([...structs].filter(([key]) => key !== "")),
      component: new Map(),
    });
}
const mapPath = (path) => {
  for (const slot of contentSlots.keys()) {
    if (path !== slot && `${path}.`.startsWith(`${slot}.`))
      return `${slot}.${contentSlots.get(slot).index}${path.slice(slot.length)}`;
  }
  return path;
};
const at = (all, root, path) => {
  let id = root;
  for (const index of path === "" ? [] : path.split(".")) {
    id = all[id]?.children?.[Number(index)];
    if (id == null) throw new Error(`no layer at ${path}`);
  }
  return id;
};

const placed = Object.entries(nodes)
  .filter(
    ([, node]) =>
      isInstance(node) &&
      node.source === node.kind.component &&
      variants.includes(node.kind.component),
  )
  .map(([id]) => Number(id));
const perScreen = new Map(placed.map((id) => [id, settings(state, rootOf(id))]));
const screenSlots = [...new Set(placed.flatMap((id) => [...perScreen.get(id).slots.keys()]))];
for (const path of screenSlots) {
  const without = placed.filter((id) => !perScreen.get(id).slots.has(path));
  if (without.length > 0 && !contentSlots.has(path))
    console.log(
      "note: " +
        without.length +
        " instances leave slot " +
        path +
        " as the variant had it; it is empty now",
    );
}
renderAll(file, state, join(scratch, "before"));
const work = join(scratch, "work.figcraft");
// First of the exit handlers: scratchDir's own removes the folder this copies from.
process.prependListener("exit", (code) => {
  if (code !== 0 && process.env.SHELL_KEEP && existsSync(work)) {
    mkdirSync(process.env.SHELL_KEEP, { recursive: true });
    copyFileSync(work, join(process.env.SHELL_KEEP, "failed.figcraft"));
  }
});
copyFileSync(file, work);
let right = 0;
for (const child of nodes[componentsPage].children ?? [])
  right = Math.max(right, (nodes[child].transform?.[4] ?? 0) + (nodes[child].width ?? 0));
let x = Math.round(right) + 400;
const select = (id) => ({ command: "page.select", params: { id } });

// 1. A component set for each slot whose content changes with the page.
for (const [path, slot] of contentSlots) {
  const made = [];
  const slotName =
    named(perVariant.get([...slot.structs.values()][0][0]).slots.get(path).id) ?? "content";
  for (const [key, users] of slot.structs) {
    const source = perVariant.get(users[0]).slots.get(path);
    const layout = state.from(source.id, "layout") ?? {};
    const bound = state.from(source.id, "bound") ?? {};
    const [, box] = run(work, [
      select(componentsPage),
      { command: "node.get", params: { id: String(source.id) } },
    ]);
    const results = run(work, [
      select(componentsPage),
      {
        command: "node.create",
        params: {
          type: "frame",
          name: "content",
          x,
          y: 0,
          width: box.absoluteBounds.width,
          props: {
            layout: layout.mode === "horizontal" ? "horizontal" : "vertical",
            gap: layout.gap ?? 0,
            mainAlign: layout.main_align ?? "min",
            crossAlign: layout.cross_align ?? "min",
            fill: "none",
          },
        },
      },
      { command: "edit.duplicate", params: { ids: source.children.map(String), map: true } },
    ]);
    const frame = results[1].id;
    // A row whose things share its width keeps that width; a row of things at their own width hugs them.
    const hugs =
      layout.mode === "horizontal" &&
      !source.children.some((child) => state.from(child, "child_layout")?.sizing_h === "fill");
    const copies = source.children.map((child) => results[2].map[child]);
    x += Math.round(box.absoluteBounds.width) + 100;
    const binds = [];
    for (const [field, variable] of Object.entries(bound)) {
      if (field === "gap")
        binds.push({ command: "variable.bind", params: { ids: [String(frame)], field, variable } });
    }
    run(work, [
      select(componentsPage),
      { command: "node.reparent", params: { ids: copies.map(String), parent: String(frame) } },
      {
        command: "node.set",
        params: hugs
          ? { id: String(frame), sizingH: "hug", sizingV: "hug" }
          : { id: String(frame), sizingV: "hug" },
      },
      ...binds,
      { command: "component.create", params: { ids: [String(frame)] } },
    ]);
    // Named for what its pages have in common: the slice, or else the place.
    const said = users.map(labels);
    const common = Object.keys(said[0])
      .filter((name) => new Set(said.map((one) => one[name])).size === 1 && said[0][name])
      .map((name) => said[0][name]);
    made.push({
      key,
      frame,
      users,
      common,
      across: hugs,
      label: common[0] ?? `content ${made.length + 1}`,
      source,
    });
    for (const user of users) slot.component.set(user, frame);
  }
  const product = setName.replace(/ \/ /g, " ");
  const steps = [select(componentsPage)];
  const seen = new Set();
  for (const one of made) {
    // Two contents in one slice are told apart by the place.
    if (made.filter((other) => other.label === one.common[0]).length > 1 && one.common[1])
      one.label = one.common[1];
  }
  for (const one of made) {
    let label = one.label;
    for (let n = 2; seen.has(label); n++) label = `${one.label} ${n}`;
    seen.add(label);
    steps.push({
      command: "node.set",
      params: {
        id: String(one.frame),
        name: made.length > 1 ? `for=${label}` : `${product} · ${slotName}`,
      },
    });
  }
  if (made.length > 1)
    steps.push({
      command: "component.combineVariants",
      params: { ids: made.map((one) => String(one.frame)) },
    });
  const combined = run(work, steps).pop();
  if (made.length > 1)
    run(work, [
      select(componentsPage),
      {
        command: "node.set",
        params: {
          id: String(combined.id ?? combined.set ?? combined.ids?.[0]),
          name: `${product} · ${slotName}`,
        },
      },
    ]);
  slot.made = made;
  console.log(
    "slot " +
      slotName +
      ": " +
      made.length +
      " contents (" +
      made.map((one) => one.label).join(", ") +
      ")",
  );
}

// 2. The one shell, from the first variant.
// A copy of that variant, moved out of the set: it keeps the set's own properties and slots.
const main = run(work, [
  select(componentsPage),
  { command: "edit.duplicate", params: { ids: [String(set0)], map: true } },
]).pop().ids[0];
run(work, [
  select(componentsPage),
  { command: "node.reparent", params: { ids: [String(main)], parent: String(componentsPage) } },
  { command: "node.set", params: { id: String(main), name: `${setName} (one)`, x, y: 0 } },
]);
{
  const now = read(work).nodes;
  const bin = run(work, [
    select(componentsPage),
    { command: "node.create", params: { type: "frame", name: "old slot content", x, y: -3000 } },
  ]).pop().id;
  const steps = [select(componentsPage)];
  // A slot the screens fill themselves starts empty; a slot with its own component holds only that.
  for (const path of screenSlots) {
    if (contentSlots.has(path)) continue;
    const target = at(now, rootOf2(now, main), path);
    if ((now[target].children ?? []).length > 0)
      steps.push({
        command: "node.reparent",
        params: { ids: now[target].children.map(String), parent: String(bin) },
      });
  }
  for (const [path, slot] of contentSlots) {
    const target = at(now, rootOf2(now, main), path);
    if ((now[target].children ?? []).length > 0)
      steps.push({
        command: "node.reparent",
        params: { ids: now[target].children.map(String), parent: String(bin) },
      });
    const component = slot.component.get(set0) ?? slot.made[0].frame;
    slot.inMain = component;
    steps.push({
      command: "instance.create",
      params: { component: String(component), parent: String(target) },
    });
  }
  const made = run(work, steps).filter((_result, i) => steps[i].command === "instance.create");
  const fills = made.filter((_result, i) => ![...contentSlots.values()][i].made[0].across);
  run(work, [
    select(componentsPage),
    ...fills.map((result) => ({
      command: "node.set",
      params: { id: String(result.id), sizingH: "fill" },
    })),
    { command: "edit.delete", params: { ids: [String(bin)] } },
  ]);
  const after = read(work).nodes;
  [...contentSlots].forEach(([path, slot], i) => {
    slot.index = after[at(after, rootOf2(after, main), path)].children.indexOf(made[i].id);
  });
}
function rootOf2(_all, holder) {
  return holder;
}

// 3. Every instance of a variant becomes an instance of the one shell.
const setOn = (list, target, wanted, was) => {
  if (wanted.component != null && wanted.component !== was?.component)
    list.push({
      command: "instance.swap",
      params: { ids: [String(target)], component: String(wanted.component) },
    });
  if (wanted.props && !same(wanted.props, was?.props))
    list.push({
      command: "instance.setProperties",
      params: { ids: [String(target)], properties: wanted.props },
    });
  if (wanted.text != null && wanted.text !== was?.text)
    list.push({ command: "node.set", params: { id: String(target), characters: wanted.text } });
  if (wanted.visible != null && wanted.visible !== (was?.visible ?? true))
    list.push({ command: "node.set", params: { id: String(target), visible: wanted.visible } });
};
let page = null;
const boxSteps = [];
const createSteps = [];
for (const id of placed) {
  if (pageOf(id) !== page) {
    page = pageOf(id);
    boxSteps.push(select(page));
    createSteps.push(select(page));
  }
  boxSteps.push({ command: "node.get", params: { id: String(id) } });
  createSteps.push({
    command: "instance.create",
    params: { component: String(main), parent: String(nodes[id].parent) },
  });
}
const boxes = keep
  ? []
  : run(work, boxSteps)
      .filter((result) => result?.absoluteBounds)
      .map((result) => result.absoluteBounds);
const fresh = keep
  ? placed
  : run(work, createSteps)
      .filter((_result, i) => createSteps[i].command === "instance.create")
      .map((result) => result.id);
if (keep)
  run(
    work,
    createSteps.map((step, i) =>
      step.command === "page.select"
        ? step
        : {
            command: "instance.swap",
            params: { ids: [String(boxSteps[i].params.id)], component: String(main) },
          },
    ),
  );
let now = read(work).nodes;
const second = [];
const third = [];
const collections = state.doc.variables?.collections ?? [];
page = null;
placed.forEach((old, n) => {
  const instance = fresh[n];
  const variant = nodes[old].kind.component;
  const mine = perVariant.get(variant);
  const root = rootOf2(now, instance);
  const node = nodes[old];
  const parent = nodes[node.parent];
  if (pageOf(old) !== page) {
    page = pageOf(old);
    second.push(select(page));
    third.push(select(page));
  }
  if (!keep)
    second.push({
      command: "node.reparent",
      params: {
        ids: [String(instance)],
        parent: String(node.parent),
        index: parent.children.indexOf(old),
      },
    });
  const layout = node.child_layout ?? {};
  const flows = parent.layout && parent.layout.mode !== "none" && !layout.absolute;
  if (keep) {
    // Nothing to place: the instance is where it was.
  } else if (flows) {
    second.push({
      command: "node.set",
      params: {
        id: String(instance),
        name: node.name ?? setName,
        width: boxes[n].width,
        height: boxes[n].height,
      },
    });
    second.push({
      command: "node.set",
      params: { id: String(instance), sizingH: layout.sizing_h, sizingV: layout.sizing_v },
    });
  } else
    second.push({
      command: "node.set",
      params: {
        id: String(instance),
        name: node.name ?? setName,
        x: node.transform?.[4] ?? 0,
        y: node.transform?.[5] ?? 0,
        width: boxes[n].width,
        height: boxes[n].height,
      },
    });
  for (const [collection, mode] of Object.entries(keep ? {} : (node.var_modes ?? {}))) {
    const found = collections.find((one) => one.id === collection);
    const modeName = found?.modes.find((one) => one.id === mode)?.name;
    if (modeName)
      second.push({
        command: "variable.setMode",
        params: { ids: [String(instance)], collection: found.name, mode: modeName },
      });
  }
  // What the screen itself set on the old instance: its page content, and anything else.
  const screen = perScreen.get(old);
  const owned = new Set();
  for (const [path, slot] of screen.slots) {
    owned.add(path);
    if (keep) continue;
    const target = at(now, root, path);
    if ((now[target].children ?? []).length > 0)
      second.push({
        command: "node.set",
        params: { id: String(now[target].children[0]), visible: false },
      });
    if (slot.children.length > 0)
      second.push({
        command: "node.reparent",
        params: { ids: slot.children.map(String), parent: String(target) },
      });
  }
  const swapped = [];
  const inSlot = (path) =>
    [...contentSlots.keys()].some(
      (slot) => `${path}.`.startsWith(`${slot}.`) && !mine.slots.has(slot),
    ) || screenSlots.some((slot) => !contentSlots.has(slot) && `${path}.`.startsWith(`${slot}.`));
  const apply = (path, wanted, was) => {
    // A slot one variant fills and another leaves as the library has it: nothing below it is state.
    if (inSlot(path)) return;
    // Below a slot's own component the layers are only there once that component is swapped in.
    if (mapPath(path) !== path) {
      if (wanted.component != null)
        third.push({
          below: true,
          instance,
          path: mapPath(path),
          wanted: { component: wanted.component },
          was,
        });
      third.push({
        below: true,
        instance,
        path: mapPath(path),
        wanted: { ...wanted, component: undefined },
        was,
      });
    } else if (swapped.some((top) => `${path}.`.startsWith(`${top}.`)))
      third.push({ below: true, instance, path, wanted: { ...wanted, component: undefined }, was });
    else setOn(second, at(now, root, path), wanted, was);
    // A swap gives the layers below new ids: what is set on them, and the swapped layer's own values, waits a pass.
    if (
      wanted.component != null &&
      wanted.component !== was?.component &&
      mapPath(path) === path &&
      !swapped.includes(path)
    ) {
      swapped.push(path);
      third.push({
        below: true,
        instance,
        path,
        wanted: { ...wanted, component: undefined },
        was: null,
      });
    }
  };
  // What the variant set that the first variant did not.
  for (const path of new Set([...mine.others.keys(), ...base.others.keys()])) {
    if (inSlot(path)) continue;
    const wanted = { ...(mine.others.get(path) ?? {}) };
    const was = { ...(base.others.get(path) ?? {}) };
    if (wanted.props || was.props) {
      // Compare all a layer shows, since a variant that sets nothing shows the defaults.
      const full = shown(state, at(nodes, rootOf(variant), path));
      const before = shown(state, at(nodes, rootOf(set0), path));
      wanted.props = Object.fromEntries(
        Object.entries(full).filter(([key, value]) => !same(value, before[key])),
      );
      was.props = {};
    }
    if (was.visible === false && wanted.visible == null) wanted.visible = true;
    apply(path, wanted, was);
  }
  for (const [path, wanted] of [...screen.others].sort(([a], [b]) => a.length - b.length))
    apply(path, wanted, null);
  const stateOf = (target, wanted, was, list) => {
    if (wanted.kind.component !== was.kind.component)
      list.push({
        command: "instance.swap",
        params: { ids: [String(target)], component: String(wanted.kind.component) },
      });
    if (!same(wanted.kind.props, was.kind.props) || wanted.kind.component !== was.kind.component)
      list.push({
        command: "instance.setProperties",
        params: { ids: [String(target)], properties: wanted.kind.props ?? {} },
      });
  };
  for (const path of stateSlots) {
    if (owned.has(path) || screenSlots.includes(path)) continue;
    const wanted = mine.slots.get(path).children;
    const was = base.slots.get(path).children;
    wanted.forEach((child, i) => {
      stateOf(at(now, root, `${path}.${i}`), nodes[child], nodes[was[i]], second);
    });
  }
  for (const [path, slot] of contentSlots) {
    if (owned.has(path) || !mine.slots.has(path)) continue;
    const component = slot.component.get(variant);
    const holder = at(now, root, `${path}.${slot.index}`);
    if (component !== slot.inMain)
      second.push({
        command: "instance.swap",
        params: { ids: [String(holder)], component: String(component) },
      });
    const baseline = slot.made.find((one) => one.frame === component).source.children;
    third.push({
      later: true,
      instance,
      path,
      index: slot.index,
      wanted: mine.slots.get(path).children,
      baseline,
    });
  }
  if (!keep) second.push({ command: "edit.delete", params: { ids: [String(old)] } });
});
run(work, second);
now = read(work).nodes;
// Third pass: the state of the things in each slot's own component. Fourth: what a screen set below them,
// once the swaps of the third have given those layers their ids.
const inner = [];
for (const step of third) {
  if (step.below) continue;
  if (!step.later) {
    inner.push(step);
    continue;
  }
  const holder = at(now, rootOf2(now, step.instance), `${step.path}.${step.index}`);
  step.wanted.forEach((child, i) => {
    const target = now[holder].children[i];
    const wanted = nodes[child];
    const was = nodes[step.baseline[i]];
    if (wanted.kind.component !== was.kind.component)
      inner.push({
        command: "instance.swap",
        params: { ids: [String(target)], component: String(wanted.kind.component) },
      });
    if (!same(wanted.kind.props, was.kind.props) || wanted.kind.component !== was.kind.component)
      inner.push({
        command: "instance.setProperties",
        params: { ids: [String(target)], properties: wanted.kind.props ?? {} },
      });
  });
}
run(work, inner);
now = read(work).nodes;
for (const swapsOnly of [true, false]) {
  const last = [];
  for (const step of third) {
    if (!step.below) {
      if (!step.later) last.push(step);
      continue;
    }
    const swaps = step.wanted.component != null;
    if (swaps !== swapsOnly) continue;
    setOn(last, at(now, rootOf2(now, step.instance), step.path), step.wanted, step.was);
  }
  run(work, last);
  now = read(work).nodes;
}

// 4. The old set goes, and the one shell takes its name.
const gone = run(work, [
  select(componentsPage),
  { command: "edit.delete", params: { ids: [String(set.id)] } },
  { command: "node.set", params: { id: String(main), name: setName } },
])[1];
if ((gone?.orphaned ?? []).length > 0)
  throw new Error(`${gone.orphaned.length} instances would lose their component`);

renderAll(work, state, join(scratch, "after"));
const changed = [];
for (const screen of state.screens) {
  const said = differs(
    join(scratch, "before", `${screen}.png`),
    join(scratch, "after", `${screen}.png`),
  );
  if (said) changed.push(`${nodes[screen].name} (${said})`);
}
if (changed.length > 0) {
  if (process.env.SHELL_KEEP) {
    mkdirSync(process.env.SHELL_KEEP, { recursive: true });
    copyFileSync(work, join(process.env.SHELL_KEEP, "refused.figcraft"));
    execFileSync("cp", [
      "-R",
      join(scratch, "before"),
      join(scratch, "after"),
      process.env.SHELL_KEEP,
    ]);
  }
  console.error(
    "refused: " +
      changed.length +
      " of " +
      state.screens.length +
      " screens differ: " +
      changed.slice(0, 12).join("; "),
  );
  process.exit(1);
}
copyFileSync(work, file);
console.log(
  setName +
    ": " +
    variants.length +
    " variants became one component; " +
    placed.length +
    " instances swapped; " +
    state.screens.length +
    " screens render the same.",
);
