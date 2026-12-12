#!/usr/bin/env node
// Checks the FigCraft files under design/ (design/README.md, Rules). Run it before committing a
// design: `node design/check.mjs [file ...]`. It needs FigCraft installed (it reads each file
// headless with figcraft-cli), so it runs on a designer's machine, not in CI.
//
// Fails when two layers that lie side by side overlap: the layers of a page, and the frames of each
// section on it, each taken with the strip above it where its name is drawn. A frame placed without
// looking for free room hides its neighbour, or lays its name on it, from whoever reviews the page.
//
// In a product file (design/apps/<product>.figcraft) it also lists the plain layers inside screens:
// a screen is built only from instances (design/README.md, How the design files are laid out), so
// each plain frame or text there is a part that should be a component. It lists them and does not
// fail, until the count reaches none.
//
// Fails when a file has a broken link to a library, or updates from one it has not accepted.
//
// Fails when a layer carries a raw value where a library variable belongs: a fill, stroke, text
// colour, corner radius, gap, padding, font family, weight or size that is not bound.
//
// Fails when the cards in a row are not one height (docs/ui-rules.md, U50): instances of the same
// component, side by side in a horizontal row, with different heights. The cells of a grid row, each
// holding one card, are compared by height whatever part each is.
//
// Fails when a component set's variants are copies of one another (design/README.md, How the design
// files are laid out): big variants where over 80% of the layers are the same. The state that
// differs belongs to a part inside, as that part's property or a slot.
//
// Fails when a product file carries another product's words, in text, in a property or in a
// layer's name.
//
// Fails when the line under a page's title is a sentence or a count of what is on the page
// (design/README.md, Rules): only an identity line belongs there.
//
// Fails when a phone's clock is not the story's now, unless the story gives that screen or its
// page a time of its own ("now" and "scenes" in the story's block).
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";

import { dirname, join, relative } from "node:path";

// Overlaps first: design/tools/overlaps.mjs, which pnpm lint also runs. Its report is never hidden
// behind another failure below.
const overlapRun = spawnSync(
  process.execPath,
  [new URL("./tools/overlaps.mjs", import.meta.url).pathname, ...process.argv.slice(2)],
  { stdio: "inherit" },
);
if (overlapRun.status !== 0) process.exitCode = 1;
// Then screens cut off by their own edge: design/tools/cutoff.mjs, which needs FigCraft to lay
// them out, so it runs here and not in pnpm lint.
const cutRun = spawnSync(
  process.execPath,
  [new URL("./tools/cutoff.mjs", import.meta.url).pathname, ...process.argv.slice(2)],
  { stdio: "inherit" },
);
if (cutRun.status !== 0) process.exitCode = 1;
// Then the checks that need laid-out sizes or rendered colours, so FigCraft, and so run here: text
// cut with room to spare, contrast in light and dark, phone tap targets, and pictures that no
// longer show their screen (pictures.mjs without --stale runs in pnpm lint).
for (const [tool, ...flags] of [
  ["textfit.mjs"],
  ["contrast.mjs"],
  ["targets.mjs"],
  ["pictures.mjs", "--stale"],
]) {
  const toolRun = spawnSync(
    process.execPath,
    [new URL(`./tools/${tool}`, import.meta.url).pathname, ...flags, ...process.argv.slice(2)],
    { stdio: "inherit" },
  );
  if (toolRun.status !== 0) process.exitCode = 1;
}

const CLI = process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const root = new URL(".", import.meta.url).pathname;
const scratch = mkdtempSync(join(tmpdir(), "design-check-"));

// Kept until the owner removes them, and not checked: the old phone library, whose parts are in
// library.figcraft now, and the old file for each flow, whose screens are in the product's one file.
const RETIRED = ["library-native.figcraft"];
const RETIRED_DIRS = /\/apps\/(trade\/(staff|mobile)|gym\/(staff|member))$/;

function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return RETIRED_DIRS.test(path) ? [] : filesUnder(path);
    return name.endsWith(".figcraft") && !RETIRED.includes(name) ? [path] : [];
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
  // A product file is design/apps/<product>.figcraft; the libraries and the older files are not.
  if (!/\/apps\/[^/]+\.figcraft$/.test(file)) return [];
  const { pages, nodes } = documentOf(file);
  const named = (id) => nodes[id]?.name;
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

/**
 * Layers that carry a raw value where a library variable belongs (design/README.md, How the
 * design files are laid out): a fill, stroke, text colour, corner radius, gap, padding, font
 * family, weight or size that is not bound. Layers an instance brings with it are the
 * component's and are counted in the component's own file. Returns "page: layer (kinds)".
 */
function unboundValues(file) {
  const { pages, nodes } = documentOf(file);
  const found = [];
  const painted = (paints) =>
    (paints ?? []).some((paint) => paint.visible !== false && paint.type !== "image");
  const walk = (id, page) => {
    const node = nodes[id];
    if (!node) return;
    // A component set's outline, corners and spacing are how FigCraft lays its variants out on
    // the canvas, not part of any design.
    const isSet = node.type === "componentSet";
    if (!node.mirror && !node.source && !isSet) {
      const bound = node.bound ?? {};
      const has = (start) => Object.keys(bound).some((key) => key.startsWith(start));
      const kinds = [];
      if (painted(node.fills) && !has("fill"))
        kinds.push(node.type === "text" ? "text colour" : "fill");
      if (painted(node.strokes) && !has("stroke")) kinds.push("stroke");
      const corners = ["topLeftRadius", "topRightRadius", "bottomRightRadius", "bottomLeftRadius"];
      const radii = node.corners?.radii ?? [];
      if (!bound.cornerRadius && radii.some((radius, i) => radius > 0 && !bound[corners[i]]))
        kinds.push("corner radius");
      if (node.layout?.mode && node.layout.mode !== "none") {
        if (node.layout.gap > 0 && !bound.gap) kinds.push("gap");
        const sides = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"];
        const both = ["paddingVertical", "paddingHorizontal"];
        const padding = node.layout.padding ?? [];
        if (padding.some((side, i) => side > 0 && !bound[sides[i]] && !bound[both[i % 2]]))
          kinds.push("padding");
      }
      // A text style binds the three itself.
      if (node.type === "text" && !node.styles?.text) {
        if (!bound.fontFamily) kinds.push("font family");
        if (!bound.fontWeight && !bound.fontStyle) kinds.push("font weight");
        if (!bound.fontSize) kinds.push("font size");
      }
      if (kinds.length > 0) found.push({ page, layer: node.name ?? node.type, kinds });
    }
    for (const child of node.children ?? []) walk(child, page);
  };
  for (const page of pages)
    for (const child of nodes[page].children ?? []) walk(child, nodes[page].name);
  return found;
}

/**
 * Rows whose cards are not one height (docs/ui-rules.md, U50): the children of a horizontal row
 * that are instances of the same component and sit on the same line but differ in height. A card
 * is a component with its own outline or fill; a column of a board or a calendar ("…Column") grows
 * with what it holds and is not one. Returns "page / row: component (heights)".
 */
function unevenRows(file) {
  const { pages, nodes } = documentOf(file);
  const found = [];
  const walk = (id, page) => {
    const node = nodes[id];
    if (!node) return;
    if (!node.mirror && node.layout?.mode === "horizontal") {
      const lines = new Map();
      for (const child of node.children ?? []) {
        const card = nodes[child];
        if (card?.kind?.type !== "instance" || card.visible === false) continue;
        if (card.child_layout?.absolute || !(card.height > 0)) continue;
        // A wrapping row has several lines: cards are compared with those on their own line.
        const line = `${card.kind.component} ${Math.round(card.transform?.[5] ?? 0)}`;
        lines.set(line, [...(lines.get(line) ?? []), Math.round(card.height)]);
      }
      for (const [line, heights] of lines) {
        if (new Set(heights).size < 2) continue;
        const component = nodes[line.split(" ")[0]];
        const set = nodes[component?.parent];
        const name = set?.type === "componentSet" ? set.name : component?.name;
        const boxed = [...(component?.strokes ?? []), ...(component?.fills ?? [])].some(
          (paint) => paint.visible !== false,
        );
        if (!boxed || /Column$/.test(name ?? "")) continue;
        found.push(`${page} / ${node.name}: ${name} (${heights.join(", ")})`);
      }
    }
    for (const child of node.children ?? []) walk(child, page);
  };
  for (const page of pages)
    for (const child of nodes[page].children ?? []) walk(child, nodes[page].name);
  return found;
}

/**
 * Grid rows whose cells are not one height (docs/ui-rules.md, U50): a horizontal row of cells, each
 * holding at most one card, compares the cards in them by height whatever part each one is, and a
 * cell with no card counts as a different height. A shift and a day away in one week row are two parts and must still be one height. A row
 * where a cell stacks several cards is a column of a calendar and grows with what it holds. A layer
 * an instance brings takes its layout and its height from the component when it has none of its
 * own. A chart's legend is not a grid: a row of LegendKey (or the gym's PhaseKey, a week strip's
 * key) holds each series' own mark (a bar's
 * swatch, a dashed line), which are not cards, and is left out. Returns
 * "page / screen / row: grid cells (heights)".
 */
function unevenGridRows(file) {
  const { pages, nodes } = documentOf(file);
  const found = [];
  const own = (node, key, depth = 0) => {
    if (!node || depth > 12) return undefined;
    if (node[key] !== undefined && node[key] !== null) return node[key];
    return (
      own(nodes[node.source], key, depth + 1) ?? own(nodes[node.kind?.component], key, depth + 1)
    );
  };
  const isInstance = (node) => node?.kind?.type === "instance";
  const boxed = (node) =>
    [...(own(node, "strokes") ?? []), ...(own(node, "fills") ?? [])].some(
      (paint) => paint.visible !== false,
    );
  // The cards of a cell: the first boxed instances met on the way down.
  const cardsIn = (id, out = []) => {
    for (const child of nodes[id]?.children ?? []) {
      const node = nodes[child];
      if (!node || node.visible === false) continue;
      if (isInstance(node) && boxed(node)) out.push(node);
      else cardsIn(child, out);
    }
    return out;
  };
  const walk = (id, page, screen) => {
    const node = nodes[id];
    if (!node || node.visible === false) return;
    const cells = (node.children ?? [])
      .map((child) => nodes[child])
      .filter((cell) => isInstance(cell) && cell.visible !== false && !boxed(cell));
    if (own(node, "layout")?.mode === "horizontal" && cells.length > 1) {
      const sameLine =
        new Set(cells.map((cell) => Math.round(cell.transform?.[5] ?? 0))).size === 1;
      const samePart = new Set(cells.map((cell) => cell.kind.component)).size === 1;
      const cards = cells.map((cell) => cardsIn(cell.id));
      const part = nodes[cells[0].kind.component];
      const legend = ["LegendKey", "PhaseKey"].includes(
        nodes[part?.parent]?.type === "componentSet" ? nodes[part.parent].name : part?.name,
      );
      if (sameLine && samePart && !legend && cards.every((held) => held.length < 2)) {
        // A cell with no card beside cells that hold one is a gap in the grid: it takes the
        // part's empty kind.
        const heights = cards.map(([card]) =>
          card ? Math.round(own(card, "height") ?? 0) : "nothing",
        );
        if (cards.flat().length > 0 && new Set(heights).size > 1)
          found.push(
            `${page} / ${screen} / ${own(node, "name")}: grid cells (${heights.join(", ")})`,
          );
      }
    }
    for (const child of node.children ?? []) walk(child, page, screen);
  };
  const screensIn = (id, page) => {
    for (const child of nodes[id].children ?? []) {
      const node = nodes[child];
      if (node.type === "section") screensIn(child, page);
      else walk(child, page, node.name);
    }
  };
  for (const page of pages) screensIn(page, nodes[page].name);
  return found;
}

// A variant this small is a look of one part (a button's hover), not a copy of a whole.
const COPY_MIN_LAYERS = 40;
const COPY_SHARE = 0.8;

/** Component sets whose variants are mostly the same layers, as "page: set (n variants, x% the same)". */
function copiedVariants(file) {
  const { pages, nodes } = documentOf(file);
  const found = [];
  const layersOf = (variant) => {
    const layers = new Map();
    const walk = (id, path) => {
      const {
        id: _id,
        parent: _parent,
        children,
        source: _source,
        transform: _transform,
        ...own
      } = nodes[id];
      // The variant's own name and place are what tell variants apart, not a difference inside.
      layers.set(path, path === "" ? "" : JSON.stringify(own));
      (children ?? []).forEach((child, i) => {
        walk(child, `${path}.${i}`);
      });
    };
    walk(variant, "");
    return layers;
  };
  const pageOf = (id) => {
    let node = nodes[id];
    while (node && !pages.includes(node.parent)) node = nodes[node.parent];
    return nodes[node?.parent]?.name;
  };
  for (const set of Object.values(nodes)) {
    if (set.type !== "componentSet" || (set.children ?? []).length < 2) continue;
    // A set on no page is another file's, kept here for its instances: its own file reports it.
    if (pageOf(set.id) == null) continue;
    const all = set.children.map(layersOf);
    if (Math.min(...all.map((layers) => layers.size)) < COPY_MIN_LAYERS) continue;
    const [first, ...rest] = all;
    const shares = rest.map((layers) => {
      let same = 0;
      for (const [path, own] of layers) if (first.get(path) === own) same++;
      return same / Math.max(layers.size, first.size);
    });
    shares.sort((a, b) => a - b);
    const middle = shares[Math.floor(shares.length / 2)];
    if (middle > COPY_SHARE)
      found.push(
        `page "${pageOf(set.id)}": "${set.name}" (${set.children.length} variants of about ${first.size} layers, ${Math.round(middle * 100)}% the same)`,
      );
  }
  return found;
}

// Words that belong to one product. A product file must not carry another product's.
const PRODUCT_WORDS = {
  trade:
    /\b(work orders?|jobs?|vans?|stock|tenants?|agenc(y|ies)|property managers?|plumbing|crews?)\b/i,
  gym: /\b(class(es)?|timetable|members?|memberships?|coach(es)?|gym|waitlist)\b/i,
};

/** Another product's words in a product file, as 'page: "words" (where)', each once. */
function otherProductWords(file) {
  const product = /\/apps\/([^/]+)\.figcraft$/.exec(file)?.[1];
  if (!product || !PRODUCT_WORDS[product]) return [];
  const others = Object.entries(PRODUCT_WORDS).filter(([name]) => name !== product);
  const { pages, nodes } = documentOf(file);
  const found = new Map();
  const pageOf = (id) => {
    let node = nodes[id];
    while (node && !pages.includes(node.parent)) node = nodes[node.parent];
    return nodes[node?.parent]?.name;
  };
  const look = (id, words, where) => {
    if (typeof words !== "string") return;
    for (const [, pattern] of others) {
      if (!pattern.test(words)) continue;
      const line = `page "${pageOf(id)}": "${words.slice(0, 60)}" (${where})`;
      found.set(line, (found.get(line) ?? 0) + 1);
    }
  };
  for (const [id, node] of Object.entries(nodes)) {
    if (pages.includes(Number(id)) || pageOf(id) == null) continue;
    // A key such as trade.workOrders.title is a layer's name on purpose; plain words are not.
    if (node.name && !/^[a-z]+(\.[A-Za-z0-9]+)+$/.test(node.name))
      look(id, node.name, "a layer's name");
    look(
      id,
      node.characters ?? (node.kind?.type === "text" ? node.kind.characters : undefined),
      "text",
    );
    // An instance's values are in kind.props, or in props when it was placed inside a component.
    const values = node.type === "instance" ? node.props : node.kind?.props;
    for (const [key, value] of Object.entries(values ?? {})) look(id, value, `property ${key}`);
    if (node.type !== "instance")
      for (const [key, def] of Object.entries(node.props ?? {}))
        look(id, def?.default, `default of ${key}`);
  }
  return [...found].map(([line, count]) => (count > 1 ? `${line} ×${count}` : line));
}

/**
 * The sample story of a product (apps/<product>/story.md): its people, its day. A screen that
 * shows a person the story does not have, a phone clock earlier than a time it calls today, or a
 * group whose count is not its rows, has drifted from the others.
 */
const PAST_TODAY =
  /\b(?:asked for|sent|received|finished|started|counted|joined|approved|recorded|as (?:it|they) w(?:as|ere))\b[^.]{0,40}?\b(?:today,? (?:at )?|at )(\d{1,2})(?::(\d\d))? ?(am|pm)/gi;
// Under a page title: a sentence, or a count of what the page lists. An identity line says what the
// thing is, whose it is and when ("Client program · Nina Kowalski · version 2").
const NOT_AN_IDENTITY_LINE =
  /[.!?]$|[.!?] [A-Z]|: |\b(?:is|are|was|were|has|have|opens?|closes?|did|does|will|can)\b|\b\d+ (?:of \d+ )?(?:\w+ )?(?:paid|failed|waiting|checked in|done|skipped|booked)\b/i;
const PAGE_HEADERS = { PageHeader: "description", "Native / BackHeader": "line" };
const NOT_A_FIRST_NAME =
  /^(Hi|To|From|Dear|Email|Emailed|Text|Texted|Call|Called|Asked|Told|Landlord|Tenant|Coach|What|For|With|And|By|Send|Thanks)$/;

function againstStory(file) {
  const product = /\/apps\/([^/]+)\.figcraft$/.exec(file)?.[1];
  const storyFile = product && join(dirname(file), product, "story.md");
  if (!storyFile || !existsSync(storyFile)) return [];
  const block = /```json\n([\s\S]*?)\n```/.exec(readFileSync(storyFile, "utf8"))?.[1];
  if (!block) return [`${storyFile} has no json block`];
  const story = JSON.parse(block);
  const people = new Set(story.people);
  const lasts = new Set(story.people.map((name) => name.split(" ").slice(1).join(" ")));
  const { nodes } = documentOf(file);
  const up = (id, read) => {
    for (let node = nodes[id], n = 0; node && n < 80; node = nodes[node.source], n++) {
      const value = read(node);
      if (value != null) return value;
    }
  };
  const shown = (id) => up(id, (node) => node.visible) !== false;
  const words = (id) =>
    up(id, (node) => node.characters ?? (node.kind?.type === "text" ? node.kind.characters : null));
  const partName = (id) => {
    const part = nodes[up(id, (node) => node.kind?.component ?? node.component)];
    if (!part) return null;
    const set = nodes[part.parent];
    return set?.type === "componentSet"
      ? set.name
      : (part.name ?? up(part.id, (node) => node.name));
  };
  const isSlot = (id) =>
    up(id, (node) => (node.prop_refs?.slot || node.overrides?.includes("slot") ? true : null));
  const minutes = (text) => {
    let latest = -1;
    // Only a time something happened at: "Sent today 4:10 pm", not a class "today 5:30 pm".
    for (const m of text.matchAll(PAST_TODAY)) {
      const at = ((Number(m[1]) % 12) + (m[3] === "pm" ? 12 : 0)) * 60 + Number(m[2] ?? 0);
      latest = Math.max(latest, at);
    }
    return latest;
  };
  const found = new Map();
  const say = (screen, line) => {
    const key = `"${screen}": ${line}`;
    found.set(key, (found.get(key) ?? 0) + 1);
  };
  const screens = Object.values(nodes).filter(
    (node) => node.type === "frame" && nodes[node.parent]?.type === "section",
  );
  const headerOf = (id) => {
    for (let at = nodes[id]?.parent, n = 0; at != null && n < 6; at = nodes[at]?.parent, n++) {
      const part = partName(at);
      if (part) return part;
    }
  };
  const pageOf = (id) => {
    let node = nodes[id];
    while (node && nodes[node.parent]) node = nodes[node.parent];
    return node?.name;
  };
  for (const screen of screens) {
    let clock = null;
    let latest = -1;
    const walk = (id) => {
      if (!shown(id)) return;
      const text = words(id);
      if (typeof text === "string") {
        const header = headerOf(id);
        if (PAGE_HEADERS[header] === up(id, (node) => node.name) && NOT_AN_IDENTITY_LINE.test(text))
          say(screen.name, `under the page title: "${text}" (only an identity line goes there)`);
        if (partName(nodes[id].parent) === "Native / StatusBar" && /^\d{1,2}:\d\d$/.test(text))
          clock = text;
        latest = Math.max(latest, minutes(text));
        for (const wrong of story.not ?? [])
          if (text.includes(wrong)) say(screen.name, `"${wrong}"`);
        for (const m of text.matchAll(/\b([A-Z][a-z]+) ((?:O'|Mc)?[A-Z][a-z]+)\b/g)) {
          if (people.has(m[0]) || NOT_A_FIRST_NAME.test(m[1])) continue;
          if (lasts.has(m[2])) say(screen.name, `"${m[0]}" is not a person in the story`);
        }
        const day = /Today, (\w{3} \d+ \w{3})|(\w{3} \d+ \w{3}) \(today\)/.exec(text);
        if (day && (day[1] ?? day[2]) !== story.today)
          say(screen.name, `"${day[0]}" but the story's today is ${story.today}`);
      }
      const part = partName(id);
      if (part === "QueueGroup" || part === "BoardColumn") {
        let rows = 0;
        let count = null;
        const inside = (at) => {
          for (const child of nodes[at].children ?? []) {
            if (!shown(child)) continue;
            if (isSlot(child))
              rows += (nodes[child].children ?? []).filter(
                (row) => shown(row) && partName(row),
              ).length;
            else {
              const number = words(child);
              if (count == null && /^\d+$/.test(number ?? "")) count = Number(number);
              inside(child);
            }
          }
        };
        inside(id);
        // A group with no rows is behind a sheet; a list the story names runs past the picture.
        if (count != null && rows > 0 && rows !== count && !story.cutLists?.includes(screen.name))
          say(screen.name, `a group says ${count} and has ${rows} rows`);
      }
      for (const child of nodes[id].children ?? []) walk(child);
    };
    walk(screen.id);
    if (clock === "9:41") say(screen.name, "the phone's clock is still 9:41");
    else if (clock && story.now) {
      const scenes = story.scenes ?? {};
      const due =
        scenes[screen.name] ??
        scenes[screen.name.split(" · ")[0]] ??
        scenes[pageOf(screen.id)] ??
        story.now;
      if (clock !== due)
        say(screen.name, `the phone's clock is ${clock}; the story says ${due} for this screen`);
    } else if (clock && latest >= 0) {
      const [hour, minute] = clock.split(":").map(Number);
      // The clock has no am or pm: it passes when either reading is within 6 hours after that time.
      const at = (hour % 12) * 60 + minute;
      if (![at, at + 720].some((time) => time >= latest && time - latest <= 360))
        say(
          screen.name,
          `the phone's clock, ${clock}, is not just after a time the screen calls today`,
        );
    }
  }
  return [...found].map(([line, count]) => (count > 1 ? `${line} ×${count}` : line));
}

/**
 * On a phone, nothing runs off the side: a table's columns fit its width, and the last tab of a
 * strip ends inside the screen (U46, U48).
 */
function offTheEdge(file) {
  const { nodes } = documentOf(file);
  const up = (id, read) => {
    for (let node = nodes[id], n = 0; node && n < 80; node = nodes[node.source], n++) {
      const value = read(node);
      if (value != null) return value;
    }
  };
  const shown = (id) => up(id, (node) => node.visible) !== false;
  const nameOf = (id) => up(id, (node) => node.name);
  const partName = (id) => {
    const part = nodes[up(id, (node) => node.kind?.component ?? node.component)];
    if (!part) return null;
    const set = nodes[part.parent];
    return set?.type === "componentSet" ? set.name : (part.name ?? nameOf(part.id));
  };
  const child = (id, name) => (nodes[id].children ?? []).find((kid) => nameOf(kid) === name);
  const found = [];
  const screens = Object.values(nodes).filter(
    (node) => node.type === "frame" && nodes[node.parent]?.type === "section" && node.width <= 430,
  );
  for (const screen of screens) {
    const walk = (id, left) => {
      if (!shown(id)) return;
      const kids = (nodes[id].children ?? []).filter(shown);
      if (partName(id) === "DataTable") {
        const header = child(id, "header");
        const heads = header && child(header, "heads");
        const select = header && child(header, "select");
        const room = nodes[id].width - (select && shown(select) ? nodes[select].width : 0);
        const columns = (nodes[heads]?.children ?? []).filter(shown);
        const wide = columns.reduce((sum, column) => sum + nodes[column].width, 0);
        if (wide > room + 1)
          found.push(
            `"${screen.name}": a table's columns are ${Math.round(wide)} wide in ${Math.round(room)}`,
          );
        return;
      }
      const tabs = kids.filter(
        (kid) => /Tab/.test(partName(kid) ?? "") && !/Native|TabBar/.test(partName(kid)),
      );
      const last = tabs.length > 1 ? nodes[tabs[tabs.length - 1]] : null;
      if (last && left + (last.transform?.[4] ?? 0) + last.width > screen.width + 0.5)
        found.push(`"${screen.name}": the last tab of a strip is past the edge`);
      for (const kid of kids) walk(kid, left + (nodes[kid].transform?.[4] ?? 0));
    };
    walk(screen.id, 0);
  }
  return found;
}

const files = process.argv.length > 2 ? process.argv.slice(2) : filesUnder(root);
const problems = [];
const plain = [];
const unbound = [];
const behind = [];
const uneven = [];
const copies = [];
const foreign = [];
const drifted = [];
const cut = [];
for (const file of files) {
  copies.push(...copiedVariants(file).map((line) => `${relative(process.cwd(), file)}, ${line}`));
  foreign.push(
    ...otherProductWords(file).map((line) => `${relative(process.cwd(), file)}, ${line}`),
  );
  cut.push(...offTheEdge(file).map((line) => `${relative(process.cwd(), file)}, ${line}`));
  drifted.push(...againstStory(file).map((line) => `${relative(process.cwd(), file)}, ${line}`));
  const [linked] = run(file, [{ command: "library.list", params: {} }]);
  for (const library of linked.libraries ?? []) {
    const name = relative(process.cwd(), file);
    if (library.error)
      behind.push(`${name}: the link to "${library.name}" is broken (${library.path})`);
    else if (library.updates > 0)
      behind.push(
        `${name}: ${library.updates} update${library.updates === 1 ? "" : "s"} to "${library.name}" not accepted`,
      );
  }
  plain.push(
    ...plainLayersInScreens(file).map((line) => `${relative(process.cwd(), file)}, ${line}`),
  );
  uneven.push(...unevenRows(file).map((line) => `${relative(process.cwd(), file)}, ${line}`));
  uneven.push(...unevenGridRows(file).map((line) => `${relative(process.cwd(), file)}, ${line}`));
  const raw = unboundValues(file);
  if (raw.length > 0) unbound.push({ file: relative(process.cwd(), file), raw });
  const [pages] = run(file, [{ command: "page.list", params: {} }]);
  for (const page of pages) {
    if (page.divider) continue;
    const [, shown] = run(file, [
      { command: "page.select", params: { id: page.id } },
      { command: "node.get", params: { id: page.id } },
    ]);
    // The page's own layers, then the layers of each section on it, and of a section inside one:
    // the frames a reviewer sees side by side. A frame's name is drawn above it, so each box is
    // taken with that strip, and a label that lies on a neighbour is an overlap too.
    const LABEL = 24;
    const groups = [{ where: "", layers: shown.children ?? [] }];
    while (groups.length > 0) {
      const group = groups.shift();
      const layers = group.layers.map((layer) => {
        const box = boxOf(layer);
        const labelled = group.where !== "" && layer.type !== "SECTION" && layer.type !== "section";
        return {
          name: layer.name,
          x: box.x,
          y: labelled ? box.y - LABEL : box.y,
          width: box.width,
          height: labelled ? box.height + LABEL : box.height,
        };
      });
      for (const layer of group.layers) {
        if (layer.type !== "SECTION" && layer.type !== "section") continue;
        const [, inside] = run(file, [
          { command: "page.select", params: { id: page.id } },
          { command: "node.get", params: { id: layer.id } },
        ]);
        groups.push({ where: `, section "${layer.name}"`, layers: inside.children ?? [] });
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
          if (!apart) {
            problems.push(
              `${relative(process.cwd(), file)}, page "${page.name}"${group.where}: "${a.name}" overlaps "${b.name}"`,
            );
          }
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
if (unbound.length > 0) {
  // Every layer is listed for a file with few; a file with many gets a count for each page.
  for (const { file, raw } of unbound) {
    if (raw.length <= 200 || process.env.DESIGN_CHECK_LIST === "1") {
      for (const { page, layer, kinds } of raw)
        console.error(`${file}, page "${page}": ${layer} (${kinds.join(", ")})`);
    } else {
      const perPage = new Map();
      for (const { page } of raw) perPage.set(page, (perPage.get(page) ?? 0) + 1);
      for (const [page, count] of perPage)
        console.error(`${file}, page "${page}": ${count} layers`);
    }
    console.error(`${file}: ${raw.length} layer${raw.length === 1 ? "" : "s"} with a raw value\n`);
  }
  console.error(
    "A raw value belongs only in the library's variables: bind each to a variable. DESIGN_CHECK_LIST=1 lists every layer.\n",
  );
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(
    `\n${problems.length} overlap${problems.length === 1 ? "" : "s"}. Move the layers apart and run this again.`,
  );
  process.exit(1);
}
if (behind.length > 0) {
  console.error(behind.join("\n"));
  console.error(
    "\nAccept the library's updates in each file and put its word keys back (node design/tools/keys.mjs --accept <file>), or mend the link.",
  );
}
if (uneven.length > 0) {
  console.error(uneven.join("\n"));
  console.error(
    `\n${uneven.length} row${uneven.length === 1 ? "" : "s"} of cards or grid cells of different heights (U50): the cards fill the row's height, and every kind of cell in a grid is one part with one height.\n`,
  );
}
if (copies.length > 0) {
  console.error(copies.join("\n"));
  console.error(
    `\n${copies.length} component set${copies.length === 1 ? "" : "s"} whose variants are copies of one another: make one component, and move what differs to the part inside it, as a property or a slot.\n`,
  );
}
if (foreign.length > 0) {
  console.error(foreign.join("\n"));
  console.error(
    `\n${foreign.length} place${foreign.length === 1 ? "" : "s"} where a product file carries another product's words.\n`,
  );
}
if (drifted.length > 0) {
  console.error(drifted.join("\n"));
  console.error(
    `\n${drifted.length} place${drifted.length === 1 ? "" : "s"} where a screen differs from its product's story (apps/<product>/story.md).\n`,
  );
}
if (cut.length > 0) {
  console.error(cut.join("\n"));
  console.error(
    `\n${cut.length} place${cut.length === 1 ? "" : "s"} where a phone screen runs off its side (U46, U48).\n`,
  );
}
if (
  cut.length > 0 ||
  drifted.length > 0 ||
  unbound.length > 0 ||
  behind.length > 0 ||
  uneven.length > 0 ||
  copies.length > 0 ||
  foreign.length > 0
)
  process.exit(1);
console.log(
  `${files.length} design file${files.length === 1 ? "" : "s"} checked: nothing overlaps.`,
);
