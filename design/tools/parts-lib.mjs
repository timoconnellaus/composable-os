// What the three parts checks share (design/tools/parts-links.mjs, parts-styles.mjs,
// parts-pictures.mjs; stage 95, ADR 1210): the library read straight from its .figcraft zip, each
// library part with its variants and its link to code, and the code read with the TypeScript
// compiler.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const LIBRARY = join(ROOT, "design/library.figcraft");
export const CHECKS = join(ROOT, "design/parts-checks.json");
export const CONNECT = ["design/figcraft.connect.json", "design/figcraft.native.connect.json"].map(
  (f) => join(ROOT, f),
);

/** The library's document, read from the zip with no FigCraft. */
export function readDocument(file = LIBRARY) {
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

/**
 * What the checks need: design/parts-checks.json, with the Code Connect links in the repository
 * (codeConnect.export's files) as `connect`, by component name.
 */
export function readLinks(file = CHECKS) {
  const checks = JSON.parse(readFileSync(file, "utf8"));
  checks.connect = {};
  // Every repository link of a part, by file: the two files must not disagree about one.
  checks.connectFrom = {};
  for (const path of CONNECT) {
    if (!existsSync(path)) continue;
    for (const link of JSON.parse(readFileSync(path, "utf8")).links ?? []) {
      if ((link.language ?? "react") === "react" || link.source) {
        checks.connect[link.component] ??= link;
        checks.connectFrom[link.component] ??= [];
        checks.connectFrom[link.component].push({ link, file: basename(path) });
      }
    }
  }
  return checks;
}

/**
 * Why a difference a check found is meant, or null: a part's `intended` in design/parts-checks.json.
 * styles: {property: why}, by the property the line names ("AvatarGroup: gap -8 in design, 0 in
 * code" is "gap"); pictures: why, for every variant of the part, or {"variant=image": why}.
 */
export function intendedWhy(checks, line, kind) {
  const name = Object.keys(checks.parts ?? {})
    .filter((n) => line.startsWith(`${n}:`) || line.startsWith(`${n} `))
    .sort((a, b) => b.length - a.length)[0];
  const why = name ? checks.parts[name].intended?.[kind] : null;
  if (!why) return null;
  if (kind === "styles") return why[line.slice(line.indexOf(": ") + 2).split(" ")[0]] ?? null;
  if (typeof why === "string") return why;
  const variant = line.slice(name.length, line.indexOf(": ")).trim();
  return why[variant] ?? null;
}

/** "variant=default, size=sm" as { variant: "default", size: "sm" }. */
export function variantValues(name) {
  const out = {};
  for (const pair of name.split(",")) {
    const at = pair.indexOf("=");
    if (at < 0) continue;
    out[pair.slice(0, at).trim()] = pair.slice(at + 1).trim();
  }
  return out;
}

/** A FigCraft code link (code connect) as "path#Export", or "npm:<package>#Export". */
export function codeLinkRef(link) {
  if (!link) return null;
  if (link.source) return `${link.source}#${link.name}`;
  const path = link.import_path ?? link.importPath ?? "";
  const ui = path.match(/^@composable-os\/ui\/components\/(.+)$/);
  if (ui) return `packages/ui/src/components/${ui[1]}.tsx#${link.name}`;
  if (path && !path.startsWith(".") && !path.startsWith("#")) return `npm:${path}#${link.name}`;
  // A raw template with no source (a call, not a component) is no link.
  return null;
}

/** The library: its nodes, variables and the parts (every component set, and every component not in a set). */
export function loadLibrary(file = LIBRARY) {
  const doc = readDocument(file);
  const nodes = doc.nodes;
  const collections = Object.fromEntries(doc.variables.collections.map((c) => [c.id, c]));
  const varById = Object.fromEntries(doc.variables.variables.map((v) => [v.id, v]));
  const pageOf = (id) => {
    let node = nodes[id];
    while (node && node.type !== "page") node = nodes[node.parent];
    return node?.name ?? "";
  };
  // The look a frame has with no mode set: the first mode of each collection (Light, Composable OS).
  const modeOf = (collectionId, modes = {}) => {
    const c = collections[collectionId];
    const wanted = modes[c.name];
    return (c.modes.find((m) => m.name === wanted) ?? c.modes[0]).id;
  };
  const resolveVar = (id, modes) => {
    let v = varById[id];
    for (let hops = 0; v && hops < 20; hops++) {
      const value = v.values[modeOf(v.collection, modes)];
      if (!value) return null;
      if (value.type === "colorAlpha") {
        // A role at an opacity (muted-50): the role's colour, see-through.
        const inner = resolveVar(value.value.variable, modes);
        return inner && typeof inner === "object"
          ? { ...inner, a: (inner.a ?? 1) * value.value.opacity }
          : null;
      }
      if (value.type !== "alias") return value.value;
      v = varById[value.value];
    }
    return null;
  };
  const varName = (id) => varById[id]?.name ?? null;
  const parts = [];
  for (const node of Object.values(nodes)) {
    const isSet = node.type === "componentSet";
    const alone = node.type === "component" && nodes[node.parent]?.type !== "componentSet";
    if (!isSet && !alone) continue;
    const variants = isSet
      ? node.children
          .map((id) => nodes[id])
          .filter((n) => n?.type === "component")
          .map((n) => ({ id: n.id, name: n.name, values: variantValues(n.name) }))
      : [{ id: node.id, name: "", values: {} }];
    const axes = {};
    for (const v of variants)
      for (const [k, val] of Object.entries(v.values)) {
        axes[k] ??= [];
        if (!axes[k].includes(val)) axes[k].push(val);
      }
    const page = pageOf(node.id);
    parts.push({
      id: node.id,
      name: node.name,
      page,
      platform: page.startsWith("Native") ? "native" : "web",
      kind: isSet ? "set" : "component",
      description: node.description ?? "",
      codeLinks: node.code_links ?? [],
      axes,
      variants,
      props: nodes[variants[0]?.id]?.props ?? {},
    });
  }
  parts.sort((a, b) => a.page.localeCompare(b.page) || a.name.localeCompare(b.name));
  return { doc, nodes, varById, resolveVar, varName, parts };
}

/**
 * A part's link: its Code Connect link in the library, else the one in the repository's
 * figcraft.connect.json (a part not built yet, until codeConnect.import loads it), else design-only
 * as parts-checks.json says. A library link and a repository link that disagree are a problem: one
 * of them is stale.
 */
export function linkOf(part, links) {
  const found = [];
  const inLibrary =
    part.codeLinks.find((l) => (l.language ?? "react") === "react") ??
    part.codeLinks.find((l) => l.source);
  const fromLibrary = codeLinkRef(inLibrary);
  if (fromLibrary) found.push({ ref: fromLibrary, from: "the library's code link" });
  const inRepo = links.connect?.[part.name];
  const fromRepo = codeLinkRef(inRepo);
  // A part that has moved out of the app: the library names it in apps/ until the repository's
  // links are loaded into it (step 9), so the repository's link is the one that holds.
  const moved = Boolean(
    fromLibrary?.startsWith("apps/") && fromRepo && !fromRepo.startsWith("apps/"),
  );
  if (moved) found.length = 0;
  // Each repository file's link, so that two files that disagree are a problem as well.
  const fromFiles = links.connectFrom?.[part.name] ?? [];
  if (fromFiles.length)
    for (const { link, file } of fromFiles) {
      const ref = codeLinkRef(link);
      if (ref) found.push({ ref, from: file });
    }
  else if (fromRepo) found.push({ ref: fromRepo, from: "figcraft.connect.json" });
  if (links.designOnly?.[part.name]) found.push({ ref: "design-only", from: "parts-checks.json" });
  const refs = [...new Set(found.map((f) => f.ref))];
  return {
    ref: found[0]?.ref ?? null,
    from: found[0]?.from ?? null,
    conflict: refs.length > 1 ? found.map((f) => `${f.from} says ${f.ref}`).join(", ") : null,
    entry: links.parts?.[part.name] ?? {},
    codeLink: (moved ? inRepo : inLibrary) ?? inRepo ?? null,
  };
}

/** The TypeScript compiler, from the repository's own install. */
export function typescript() {
  return createRequire(join(ROOT, "package.json"))("typescript");
}

/**
 * The code side of a set of links: whether each file and export exists, and each component's
 * props, read with the compiler (a prop's values are its union of literal types).
 */
export function readCode(refs) {
  const ts = typescript();
  const files = [...new Set(refs.filter((r) => !r.startsWith("npm:")).map((r) => r.split("#")[0]))]
    .map((f) => join(ROOT, f))
    .filter((f) => existsSync(f));
  const program = ts.createProgram(files, {
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    allowImportingTsExtensions: true,
  });
  const checker = program.getTypeChecker();
  const cache = new Map();

  const literalsOf = (type) => {
    const t = checker.getNonNullableType(type);
    if (t.flags & ts.TypeFlags.Boolean) return ["false", "true"];
    const members = t.isUnion() ? t.types : [t];
    const out = [];
    for (const m of members) {
      if (m.isStringLiteral()) out.push(m.value);
      else if (m.isNumberLiteral()) out.push(String(m.value));
      else if (m.flags & ts.TypeFlags.BooleanLiteral) out.push(checker.typeToString(m));
      else return null; // an open type (string, number, a node): any value will do
    }
    return [...new Set(out)];
  };

  function exportsOf(file) {
    const sf = program.getSourceFile(join(ROOT, file));
    if (!sf) return null;
    const mod = checker.getSymbolAtLocation(sf);
    return { sf, exports: mod ? checker.getExportsOfModule(mod) : [] };
  }

  function component(ref) {
    if (cache.has(ref)) return cache.get(ref);
    const result = describe(ref);
    cache.set(ref, result);
    return result;
  }

  function describe(ref) {
    if (ref.startsWith("npm:")) return npmExport(ref);
    const [file, name] = ref.split("#");
    if (!existsSync(join(ROOT, file))) return { ok: false, why: `no file ${file}` };
    const found = exportsOf(file);
    if (!found) return { ok: false, why: `cannot read ${file}` };
    const sym = found.exports.find((e) => e.name === name);
    if (!sym) return { ok: false, why: `${file} exports no ${name}` };
    const target = sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym;
    const type = checker.getTypeOfSymbolAtLocation(target, found.sf);
    const sig = type.getCallSignatures()[0];
    if (!sig) return { ok: false, why: `${name} in ${file} is not a component` };
    const members = type.getProperties().map((m) => m.name);
    const param = sig.getParameters()[0];
    const props = {};
    if (param) {
      const pt = checker.getTypeOfSymbolAtLocation(param, found.sf);
      for (const prop of pt.getApparentProperties()) {
        const decls = prop.getDeclarations() ?? [];
        props[prop.name] = {
          own: decls.some((d) => !d.getSourceFile().fileName.includes("node_modules")),
          optional: Boolean(prop.flags & ts.SymbolFlags.Optional),
          get values() {
            return literalsOf(checker.getTypeOfSymbolAtLocation(prop, found.sf));
          },
        };
      }
    }
    return { ok: true, file, name, props, members };
  }

  function npmExport(ref) {
    const [pkg, name] = ref.slice(4).split("#");
    const req = createRequire(join(ROOT, "packages/ui/package.json"));
    let dir;
    try {
      dir = dirname(req.resolve(`${pkg}/package.json`));
    } catch {
      try {
        let d = dirname(req.resolve(pkg));
        while (!existsSync(join(d, "package.json"))) d = dirname(d);
        dir = d;
      } catch {
        return { ok: false, why: `no package ${pkg}` };
      }
    }
    const meta = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const types = meta.types ?? meta.typings;
    if (!types) return { ok: true, file: pkg, name, props: {}, unchecked: true };
    const text = readFileSync(join(dir, types), "utf8");
    if (!new RegExp(`\\b${name}\\b`).test(text))
      return { ok: false, why: `${pkg} exports no ${name}` };
    return { ok: true, file: pkg, name, props: {}, npm: true };
  }

  /** Every PascalCase component a file exports. */
  function componentsOf(file) {
    const found = exportsOf(file);
    if (!found) return [];
    return found.exports
      .filter((e) => /^[A-Z]/.test(e.name))
      .filter((e) => {
        const t = e.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(e) : e;
        if (t.flags & (ts.SymbolFlags.TypeAlias | ts.SymbolFlags.Interface)) return false;
        return checker.getTypeOfSymbolAtLocation(t, found.sf).getCallSignatures().length > 0;
      })
      .map((e) => e.name);
  }

  return { component, componentsOf, addFiles: null };
}

/** How a design axis's values reach the code: global rules, then the part's own, then its code link's values. */
export function axisPlan(_part, link, links, axis) {
  const rule = link.entry.axes?.[axis] ?? links.axes?.[axis] ?? null;
  const prop = link.entry.props?.[axis] ?? links.props?.[axis] ?? axis;
  const values = { ...(link.codeLink?.values?.[axis] ?? {}), ...(link.entry.values?.[axis] ?? {}) };
  return { rule, prop, values };
}
