// Reads a .figcraft file the way the generator needs it: the saved document straight from the zip
// (no FigCraft needed, so the drift check runs in `pnpm lint`), with each mirror layer of an
// instance resolved against the layer it mirrors, the variables and text styles by id, and each
// component copied from the library traced back to its library part.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export const ROOT = resolve(new URL("../../..", import.meta.url).pathname);

const cache = new Map();

/** The saved document of a .figcraft file (a zip holding document.json). */
export function readDocument(path) {
  const abs = resolve(ROOT, path);
  if (cache.has(abs)) return cache.get(abs);
  let text;
  for (let attempt = 0; ; attempt++) {
    try {
      text = execFileSync("unzip", ["-p", abs, "document.json"], {
        maxBuffer: 1 << 30,
        stdio: ["ignore", "pipe", "ignore"],
      }).toString();
      break;
    } catch (error) {
      // A file being saved can be half written: try again for a few seconds.
      if (attempt >= 4) throw new Error(`${path}: cannot read document.json (${error.message})`);
      execFileSync("sleep", ["2"]);
    }
  }
  const doc = openDocument(JSON.parse(text), relative(ROOT, abs));
  // A library is named by its path from the file. A file saved in another checkout can name that
  // checkout's library (../../../Users/…): its parts then match none of this repository's links.
  for (const l of doc.libraries.values())
    if (l.path.startsWith("..") || l.path.startsWith("/"))
      throw new Error(
        `${path}: its library "${l.name}" is ${l.path}, outside this repository; set its path to the library beside it (../library.figcraft) and save it again`,
      );
  cache.set(abs, doc);
  return doc;
}

/** A document from its parsed JSON (the tests build these by hand). */
export function openDocument(json, file = "test.figcraft") {
  const nodes = json.nodes ?? {};
  const variables = new Map();
  const collections = new Map((json.variables?.collections ?? []).map((c) => [c.id, c]));
  for (const v of json.variables?.variables ?? []) {
    variables.set(v.id, { ...v, collectionName: collections.get(v.collection)?.name ?? "" });
  }
  const styles = new Map((json.styles ?? []).map((s) => [s.id, s]));
  // A component copied from the library: its local id -> the library part's id.
  const fromLibrary = new Map();
  for (const entry of json.libraries?.components ?? []) {
    for (const [libraryId, localId] of Object.entries(entry.ids ?? {})) {
      fromLibrary.set(Number(localId), { library: entry.library, id: Number(libraryId) });
    }
  }
  const libraries = new Map(
    (json.libraries?.enabled ?? []).map((l) => [l.id, { ...l, path: join(dirname(file), l.path) }]),
  );
  const doc = { file, json, nodes, variables, styles, fromLibrary, libraries, resolved: new Map() };
  return doc;
}

const OWN = new Set(["id", "parent", "children", "mirror", "source", "overrides"]);

/**
 * A layer as it is drawn: a mirror (a layer inside an instance) takes every field of the layer it
 * mirrors, then its own overrides. Returns null for an id the file lacks.
 */
export function node(doc, id) {
  if (doc.resolved.has(id)) return doc.resolved.get(id);
  const raw = doc.nodes[id];
  if (!raw) return null;
  let out = raw;
  if (raw.mirror && raw.source !== undefined) {
    const base = node(doc, raw.source) ?? {};
    out = {};
    for (const [k, v] of Object.entries(base)) if (!OWN.has(k)) out[k] = v;
    for (const [k, v] of Object.entries(raw)) out[k] = v;
    // A mirror keeps the props its source binds, unless it says otherwise.
    if (raw.prop_refs && Object.keys(raw.prop_refs).length === 0 && base.prop_refs) {
      out.prop_refs = raw.overrides?.includes("slot") ? { ...base.prop_refs } : base.prop_refs;
    }
    out.type = raw.kind?.type === "instance" ? "instance" : (raw.type ?? base.type);
    if (raw.kind?.type === "instance") out.kind = raw.kind;
    // A mirror's own text is kept in its kind.
    if (raw.kind?.type === "text") {
      if (raw.kind.characters !== undefined) out.characters = raw.kind.characters;
      if (raw.kind.style) out.style = raw.kind.style;
    }
    out.mirrorOf = raw.source;
  } else if (raw.kind?.type === "instance") {
    out = { ...raw, type: "instance" };
  }
  doc.resolved.set(id, out);
  return out;
}

export function children(doc, n) {
  return (n.children ?? []).map((id) => node(doc, id)).filter(Boolean);
}

/** The component an instance shows, and the set it is a variant of. */
export function componentOf(doc, inst) {
  const id = inst.kind?.component ?? inst.source;
  const comp = node(doc, id);
  if (!comp) return null;
  const parent = comp.parent !== undefined ? node(doc, comp.parent) : null;
  const set = parent?.type === "componentSet" ? parent : null;
  return { comp, set, name: set?.name ?? comp.name, variant: parseVariant(set ? comp.name : "") };
}

/** "breakpoint=desktop, state=open" -> {breakpoint: "desktop", state: "open"}. */
export function parseVariant(name) {
  const out = {};
  if (!name?.includes("=")) return out;
  for (const part of name.split(",")) {
    const [k, ...v] = part.split("=");
    if (k && v.length) out[k.trim()] = v.join("=").trim();
  }
  return out;
}

/** The layer's path in the design: page / section / frame / … / layer. */
export function pathOf(doc, id) {
  const names = [];
  let n = doc.nodes[id];
  const seen = new Set();
  while (n && !seen.has(n.id)) {
    seen.add(n.id);
    const r = node(doc, n.id);
    names.unshift(
      r?.name ?? n.name ?? (n.source !== undefined ? node(doc, n.source)?.name : "?") ?? "?",
    );
    if (n.type === "page") break;
    n = n.parent !== undefined ? doc.nodes[n.parent] : null;
  }
  return names.join(" / ");
}

/** A variable by id, with its collection's name. */
export function variable(doc, id) {
  return doc.variables.get(id) ?? null;
}

/** Find a layer by id ("13327") or by name (the first component, set or frame of that name). */
export function find(doc, ref) {
  if (/^\d+$/.test(String(ref))) {
    const n = node(doc, Number(ref));
    if (!n) throw new Error(`${doc.file}: no layer ${ref}`);
    return n;
  }
  const order = ["componentSet", "component", "frame"];
  for (const type of order) {
    const hit = Object.values(doc.nodes).find((n) => n.type === type && n.name === ref);
    if (hit) return node(doc, hit.id);
  }
  throw new Error(`${doc.file}: no component, set or frame named "${ref}"`);
}

/** The page a layer sits on. */
export function pageOf(doc, id) {
  let n = doc.nodes[id];
  while (n && n.type !== "page") n = n.parent !== undefined ? doc.nodes[n.parent] : null;
  return n ?? null;
}

export function readJson(path) {
  return JSON.parse(readFileSync(resolve(ROOT, path), "utf8"));
}
