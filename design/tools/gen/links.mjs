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
    const name = r.spec.name ?? r.body.match(/export function (\w+)/)?.[1];
    if (name) out.regions.set(`${r.spec.file}#${r.spec.id}`, { name, file: r.file, spec: r.spec });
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
  const linked = connect.get(name);
  for (const holder of [comp, set]) {
    const own = (holder?.code_links ?? []).find(
      (l) => !l.language || l.language === "react" || l.language === "raw",
    );
    // A part that has moved out of the app: the library still names it in apps/ until the
    // repository's links are loaded into it (stage 95 step 9), and the repository's link is right.
    if (
      own?.name &&
      own.source?.startsWith("apps/") &&
      linked &&
      !linked.source?.startsWith("apps/")
    )
      return linked;
    if (own?.name) return { ...fromNode(own), component: name };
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
  for (const [prop, def] of Object.entries(comp.props ?? {})) {
    if (def.type === "slot" || def.type === "text" || def.type === "boolean")
      attrs.push(` ${camel(prop)}={${prop}}`);
  }
  return {
    component: region.name,
    importPath: `./${region.file}`,
    name: region.name,
    template: `<${region.name}${attrs.join("")} />`,
    source: region.file,
    generated: true,
    spec: region.spec,
  };
}

function camel(s) {
  const words = String(s)
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  return words
    .map((w, i) => (i === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1)))
    .join("");
}
