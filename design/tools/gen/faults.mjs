// The refusals across whole design files: every part and every screen generated (not written),
// with its faults counted by kind, so the design can be fixed where the generator cannot map it.
import { generate } from "./generate.mjs";
import { linkOf, readConnect } from "./links.mjs";
import { children, node, readDocument } from "./read.mjs";

/** The parts and screens of a file: component sets, lone components, and the frames on pages and in sections. */
export function itemsOf(doc, { all = false } = {}) {
  const connect = readConnect();
  const out = [];
  const copied = doc.fromLibrary;
  const visit = (id, depth) => {
    const n = node(doc, id);
    if (!n || n.visible === false) return;
    if (n.type === "componentSet" || n.type === "component") {
      // A part with a code link is built already: its code is the part, not generated.
      const first = n.type === "componentSet" ? children(doc, n)[0] : n;
      const linked = Boolean(linkOf(doc, first, n.type === "componentSet" ? n : null, connect));
      if (!copied.has(n.id) && (all || !linked)) out.push({ id: n.id, kind: "part", name: n.name });
      return;
    }
    // A screen: a frame on a page or in a section of a product's file. The library's frames
    // hold or show its parts, and are not screens.
    if (n.type === "frame" && depth > 0) {
      if (doc.libraries.size) out.push({ id: n.id, kind: "screen", name: n.name });
      else for (const c of n.children ?? []) visit(c, depth + 1);
      return;
    }
    if (n.type === "page" || n.type === "section" || n.type === "frame")
      for (const c of n.children ?? []) visit(c, depth + 1);
  };
  for (const page of doc.json.pages ?? []) visit(page, 0);
  return out;
}

export function faultsOf(files, { literal = false, all = false } = {}) {
  const report = { files: {}, examples: {} };
  for (const file of files) {
    const doc = readDocument(file);
    const items = itemsOf(doc, { all });
    const byKind = {};
    // The same problem met in many screens (a shell's unlinked part) is one to fix.
    const distinct = {};
    const seen = new Set();
    let refused = 0;
    let total = 0;
    for (const item of items) {
      let r;
      try {
        r = generate({ file, id: String(item.id), literal, words: "#/words" }, { format: false });
      } catch (error) {
        r = { faults: [{ kind: "error", path: item.name, message: error.message, id: item.id }] };
      }
      if (r.faults.length) refused++;
      total += r.faults.length;
      for (const f of r.faults) {
        byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;
        if (!seen.has(`${f.kind}|${f.message}`)) {
          seen.add(`${f.kind}|${f.message}`);
          distinct[f.kind] = (distinct[f.kind] ?? 0) + 1;
        }
        if (!report.examples[f.kind]) report.examples[f.kind] = [];
        const ex = report.examples[f.kind];
        if (ex.length < 6 && !ex.some((e) => e.message === f.message))
          ex.push({ file, id: f.id, path: f.path, message: f.message });
      }
    }
    report.files[file] = { items: items.length, refused, faults: total, byKind, distinct };
  }
  return report;
}
