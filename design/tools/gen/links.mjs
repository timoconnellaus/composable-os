// A part's code link (FigCraft's code connect): the component's own link, else the exported
// design/figcraft.connect.json (web) or design/figcraft.native.connect.json (`Native / …`).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { children, parseVariant, ROOT } from "./read.mjs";
import { findRegions } from "./regions.mjs";

export function readConnect(root = ROOT) {
  const out = new Map();
  for (const file of ["design/figcraft.connect.json", "design/figcraft.native.connect.json"]) {
    const path = join(root, file);
    if (!existsSync(path)) continue;
    for (const link of JSON.parse(readFileSync(path, "utf8")).links ?? []) {
      // A link in another language is not code this tool writes, but for a call (raw: a toast).
      if (link.language && link.language !== "react" && link.language !== "raw") continue;
      out.set(link.component, link.language === "raw" ? { ...link, raw: true } : link);
    }
  }
  // The parts the design draws that no code draws (the phone's own status bar): parts-checks.json.
  const checks = join(root, "design/parts-checks.json");
  out.designOnly = new Set(
    existsSync(checks)
      ? Object.keys(JSON.parse(readFileSync(checks, "utf8")).designOnly ?? {})
      : [],
  );
  // The parts this tool has written, by the layer they came from.
  out.regions = new Map();
  for (const r of findRegions(null)) {
    // A list part (the tabs of a tab bar) is a constant, not a function.
    const list = r.body.match(/export const (\w+) = /)?.[1];
    const name = list ?? r.spec.name ?? r.body.match(/export function (\w+)/)?.[1];
    if (name)
      out.regions.set(`${r.spec.file}#${r.spec.id}`, {
        name,
        file: r.file,
        spec: r.spec,
        list: Boolean(list),
      });
  }
  return out;
}

const fromNode = (l) => ({
  component: null,
  importPath: l.import_path ?? l.importPath,
  name: l.name,
  template: l.template,
  values: l.values,
  source: l.source,
  ...(l.language === "raw" ? { raw: true } : {}),
});

/** The link of a component (or the set it is a variant of), or null. */
export function linkOf(doc, comp, set, connect) {
  const name = (set ?? comp).name;
  const holderOf = set ?? comp;
  const fromLib = doc.fromLibrary.get(holderOf.id);
  const libPath = fromLib && doc.libraries.get(fromLib.library)?.path;
  const itsRegion =
    connect.regions?.get(`${doc.file}#${holderOf.id}`) ??
    (libPath ? connect.regions?.get(`${libPath}#${fromLib.id}`) : null) ??
    // A region may name its part, not its layer's id (library.figcraft#QueueGroup).
    connect.regions?.get(`${libPath ?? doc.file}#${name}`);
  // A linked part this tool also wrote keeps its region's spec: what its design gives no property
  // for (a count in a nested part) is found through it.
  const repo = connect.get(name);
  const linked = repo && itsRegion && !repo.spec ? { ...repo, spec: itsRegion.spec } : repo;
  const reactLink = (holder) =>
    (holder?.code_links ?? []).find(
      (l) => !l.language || l.language === "react" || l.language === "raw",
    );
  // A set's own link is its variants' link: a variant's own is a stale copy FigCraft cannot remove
  // (Dialog size=wide 307737 without size={size}; Native / Fact pressable=true 310873 without
  // pressable={pressable}, named Fact where the set's is NativeFact). None in the files means
  // anything else (each is the set's template less a prop added since).
  const setLink = set && set !== comp ? reactLink(set) : null;
  for (const holder of [comp, set]) {
    const mine = reactLink(holder);
    // The set's template; its code part's name and file from the variant's when the set's link
    // gives no file (NativeFact, no source; the variant's Fact in blocks/native-base/fact.tsx).
    const own =
      holder === comp && setLink?.name
        ? setLink.source || !mine?.source
          ? setLink
          : { ...setLink, name: mine.name, source: mine.source, import_path: mine.import_path }
        : mine;
    // A part that has moved out of the app: the library still names it in apps/ until the
    // repository's links are loaded into it (stage 95 step 9), and the repository's link is right.
    if (
      own?.name &&
      own.source?.startsWith("apps/") &&
      linked &&
      !linked.source?.startsWith("apps/")
    )
      return linked;
    // A link the repository has since changed for the same code part (a prop the part has gained)
    // names the template it replaces ("supersedes"): the library's copy, and each product file's
    // copy of it, still hold that one until the links are loaded into them.
    if (own?.name && linked?.supersedes && linked.supersedes === own.template) return linked;
    if (own?.name) {
      // What FigCraft's links cannot hold, the repository's link for the same code part still
      // gives (stage 95 step 9 loads the links into the library): that it is an entry of a list
      // (a tab), what the phone draws itself (drawnBy), and its values map's true and false, which
      // FigCraft keeps only as words.
      const same =
        linked && (linked.source ?? "") === (own.source ?? "") && linked.name === own.name;
      const mine = {
        ...fromNode(own),
        component: name,
        ...(same && linked.entry ? { entry: true } : {}),
        ...(same && linked.drawnBy ? { drawnBy: linked.drawnBy } : {}),
        ...(same && linked.values ? { values: linked.values } : {}),
      };
      return itsRegion ? { ...mine, spec: itsRegion.spec } : mine;
    }
  }
  if (linked) return linked;
  // A part this tool generated is linked by its region: its file and its export.
  const holder = set ?? comp;
  const local = `${doc.file}#${holder.id}`;
  const lib = doc.fromLibrary.get(holder.id);
  const libFile = lib && doc.libraries.get(lib.library)?.path;
  const region =
    connect.regions?.get(local) ?? (libFile ? connect.regions?.get(`${libFile}#${lib.id}`) : null);
  if (region) return generatedLink(doc, region, comp, set);
  return null;
}

/** A template for a part this tool wrote: each design property passed as its prop. */
function generatedLink(doc, region, comp, set) {
  const attrs = [];
  const axes = new Map();
  for (const v of set ? children(doc, set) : []) {
    for (const [k, x] of Object.entries(parseVariant(v.name))) {
      if (x === "hover" || x === "focus") continue;
      if (!axes.has(k)) axes.set(k, new Set());
      axes.get(k).add(x);
    }
  }
  for (const [axis, values] of axes)
    if (axis !== "breakpoint" && values.size > 1) attrs.push(` ${camel(axis)}={${axis}}`);
  // A part drawn at both widths is told its width only where a screen pins it (core.mjs, pinned).
  const widths = axes.get("breakpoint");
  if (widths?.size > 1) attrs.push(`{breakpoint ? " breakpoint=…" : ""}`);
  for (const [prop, def] of Object.entries(comp.props ?? {})) {
    if (def.type === "slot" || def.type === "text" || def.type === "boolean")
      attrs.push(` ${camel(prop)}={${prop}}`);
  }
  return {
    component: region.name,
    // A part of packages/ui is imported as the package's (a block takes its base-layer copy).
    importPath: uiImport(region.file) ?? `./${region.file}`,
    name: region.name,
    template: `<${region.name}${attrs.join("")} />`,
    ...(widths?.size > 1
      ? { values: { breakpoint: Object.fromEntries([...widths].map((w) => [w, w])) } }
      : {}),
    source: region.file,
    generated: true,
    spec: region.spec,
    ...(region.list ? { list: true } : {}),
  };
}

/** packages/ui/src/components/week.tsx as its package import, or null for a file elsewhere. */
function uiImport(file) {
  const name = /^packages\/ui\/src\/components\/([a-z0-9-]+)\.tsx$/.exec(file ?? "")?.[1];
  return name ? `@composable-os/ui/components/${name}` : null;
}

function camel(s) {
  const words = String(s)
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  return words
    .map((w, i) => (i === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1)))
    .join("");
}
