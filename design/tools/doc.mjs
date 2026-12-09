// Shared by the design lints in design/tools: reading a FigCraft file's document, finding its
// screens and the words, names and parts in them, and running FigCraft headless on a copy.
//
// Every file is copied to a temporary folder before it is read: other agents save the product
// files while a lint runs, and a file being saved can be half written.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";

export const designRoot = new URL("..", import.meta.url).pathname;
export const CLI =
  process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const scratch = mkdtempSync(join(tmpdir(), "design-lint-"));
let scripts = 0;

/** The files a lint reads when it is given none: the library and each product's one file. */
export function designFiles() {
  const apps = join(designRoot, "apps");
  return [
    join(designRoot, "library.figcraft"),
    ...readdirSync(apps)
      .filter((name) => name.endsWith(".figcraft"))
      .map((name) => join(apps, name)),
  ];
}

/** The files named on the command line (flags left out), or every design file. */
export function filesFrom(args) {
  const files = args.filter((arg) => !arg.startsWith("--"));
  return files.length > 0 ? files : designFiles();
}

/** The product a file holds (`design/apps/<product>.figcraft`), or null for the library. */
export function productOf(file) {
  return /\/apps\/([^/]+)\.figcraft$/.exec(file)?.[1] ?? null;
}

const copies = new Map();
/** A copy of the file in a temporary folder, checked to be a whole zip. */
export function copyOf(file) {
  if (copies.has(file)) return copies.get(file);
  for (let attempt = 0; ; attempt++) {
    const copy = join(scratch, `${copies.size}-${attempt}-${basename(file)}`);
    copyFileSync(file, copy);
    try {
      execFileSync("unzip", ["-tq", copy], { stdio: "ignore" });
      copies.set(file, copy);
      return copy;
    } catch (error) {
      if (attempt >= 4) throw new Error(`${file}: not a whole .figcraft (${error.message})`);
      execFileSync("sleep", ["2"]);
    }
  }
}

/** A design file's document, read from a copy, with the helpers below. */
export function load(file) {
  const text = execFileSync("unzip", ["-p", copyOf(file), "document.json"], {
    maxBuffer: 1 << 30,
  }).toString();
  return new Design(file, JSON.parse(text));
}

const SECTION = "section";

export class Design {
  constructor(file, doc) {
    this.file = file;
    this.label = relative(process.cwd(), file);
    this.doc = doc;
    this.nodes = doc.nodes;
    this.pages = doc.pages ?? [];
    this.pageIds = new Set(this.pages);
  }

  /**
   * A value read up a layer's chain of sources: a layer an instance brings is a "mirror" of its
   * component's layer and holds only what it overrides.
   */
  up(id, read) {
    for (let node = this.nodes[id], n = 0; node && n < 80; node = this.nodes[node.source], n++) {
      const value = read(node);
      if (value != null) return value;
    }
    return undefined;
  }

  shown(id) {
    return this.up(id, (node) => node.visible) !== false;
  }

  nameOf(id) {
    return this.up(id, (node) => node.name);
  }

  isText(id) {
    const node = this.nodes[id];
    return node?.type === "text" || node?.kind?.type === "text";
  }

  /** A text layer's words. */
  words(id) {
    return this.up(
      id,
      (node) => node.characters ?? (node.kind?.type === "text" ? node.kind.characters : null),
    );
  }

  /** A text layer's own setting (`auto_resize`, `max_lines`), from the layer or its component's. */
  textSetting(id, key) {
    return this.up(id, (node) => (node.kind?.type === "text" ? node.kind : node)[key]);
  }

  isInstance(id) {
    return this.up(id, (node) => node.kind?.type ?? (node.type ? node.type : null)) === "instance";
  }

  /** The name of the part an instance is: its component set's name, or its component's. */
  partName(id) {
    const component = this.nodes[this.up(id, (node) => node.kind?.component ?? null)];
    if (!component) return null;
    const set = this.nodes[component.parent];
    return set?.type === "componentSet" ? set.name : (component.name ?? this.nameOf(component.id));
  }

  /** The page a layer is on, or null for a layer on none (a library's parts kept for instances). */
  pageOf(id) {
    let node = this.nodes[id];
    for (let n = 0; node && !this.pageIds.has(node.id) && n < 400; n++)
      node = this.nodes[node.parent];
    return node ?? null;
  }

  /**
   * The layers set out on the pages: each layer on a page or in a section, however deep, that is
   * not itself a section. `sections` are the names of the sections it is in, outermost first.
   */
  screens({ skipPages = [] } = {}) {
    const out = [];
    const walk = (id, page, sections) => {
      for (const child of this.nodes[id]?.children ?? []) {
        const node = this.nodes[child];
        if (!node) continue;
        if (node.type === SECTION) walk(child, page, [...sections, node.name]);
        else
          out.push({
            id: child,
            node,
            name: node.name,
            page: page.name,
            pageId: page.id,
            sections,
          });
      }
    };
    for (const id of this.pages) {
      const page = this.nodes[id];
      if (page && !skipPages.includes(page.name)) walk(id, page, []);
    }
    return out;
  }

  /** The texts a person sees in a layer: shown, and with words. */
  textsIn(rootId) {
    const out = [];
    const walk = (id) => {
      if (!this.nodes[id] || !this.shown(id)) return;
      if (this.isText(id)) {
        const words = this.words(id);
        if (words) out.push({ id, words });
      }
      for (const child of this.nodes[id].children ?? []) walk(child);
    };
    walk(rootId);
    return out;
  }

  /** The nearest part (an instance) a layer sits in, by name. */
  partAround(id) {
    for (let at = this.nodes[id]?.parent, n = 0; at != null && n < 60; n++) {
      if (this.isInstance(at)) {
        const name = this.partName(at);
        if (name) return name;
      }
      at = this.nodes[at]?.parent;
    }
    return null;
  }

  /** The component or set a layer belongs to, by name, when it is inside one. */
  componentAround(id) {
    for (let at = this.nodes[id]?.parent, n = 0; at != null && n < 400; n++) {
      const node = this.nodes[at];
      if (!node || this.pageIds.has(at)) return null;
      if (node.type === "componentSet") return node.name;
      if (node.type === "component") {
        const set = this.nodes[node.parent];
        return set?.type === "componentSet" ? `${set.name} / ${node.name}` : node.name;
      }
      at = node.parent;
    }
    return null;
  }
}

/** A frame is a phone's when it is this wide or narrower (design/tools/cutoff.mjs). */
export const PHONE = 440;

/**
 * Runs a script of FigCraft commands on a copy of the file, headless, and returns each step's
 * result. Nothing is saved, so a command that changes the file (a measurement) changes nothing.
 */
export function figcraft(file, steps) {
  const script = join(scratch, `script-${scripts++}.json`);
  writeFileSync(script, JSON.stringify(steps));
  const run = spawnSync(CLI, ["run", script, "--in", copyOf(file)], { maxBuffer: 1 << 30 });
  const lines = run.stdout
    .toString()
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line));
  const failed = lines.find((line) => line.ok === false);
  if (failed || lines.length < steps.length)
    throw new Error(
      `${file}: FigCraft failed: ${JSON.stringify(failed ?? run.stderr.toString()).slice(0, 600)}`,
    );
  return lines.map((line) => line.result);
}

/**
 * Runs commands for many layers of one page in one FigCraft session, carrying on past a layer
 * a command cannot read. `stepsFor(id)` gives each layer's commands; returns, for each id, the
 * results of its commands as {ok, result, error}.
 */
export function forEachLayer(file, pageId, ids, stepsFor, chunk = 2000) {
  if (ids.length === 0) return new Map();
  const per = stepsFor(ids[0]).length;
  const batches = [];
  for (let i = 0; i < ids.length; i += chunk) batches.push(ids.slice(i, i + chunk));
  const results = figcraft(file, [
    { command: "page.select", params: { id: pageId } },
    ...batches.map((part) => ({
      command: "command.batch",
      params: { onError: "continue", commands: part.flatMap(stepsFor) },
    })),
  ]).slice(1);
  const out = new Map();
  batches.forEach((part, b) => {
    part.forEach((id, i) => {
      out.set(id, results[b].slice(i * per, (i + 1) * per));
    });
  });
  return out;
}

/** Prints the problems and a closing line, and sets the exit code; returns whether there were any. */
export function report(problems, { what, fix, clean }) {
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    console.error(`\n${problems.length} ${what(problems.length)}: ${fix}`);
    process.exitCode = 1;
    return true;
  }
  console.log(clean);
  return false;
}

/** "×3" after a line met three times. */
export function counted(lines) {
  const seen = new Map();
  for (const line of lines) seen.set(line, (seen.get(line) ?? 0) + 1);
  return [...seen].map(([line, count]) => (count > 1 ? `${line} ×${count}` : line));
}
