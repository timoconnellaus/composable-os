#!/usr/bin/env node
// Check 1 of the parts checks (stage 95, ADR 1210): every part in the design library is linked to
// its code part, and its variant properties are that part's props.
//
//   node design/tools/parts-links.mjs            every problem, one line each (pnpm lint)
//   node design/tools/parts-links.mjs --json     the parts and their links, for the other checks
//
// A part's link is its FigCraft Code Connect link (source and export): in the library, or in
// design/figcraft.connect.json and figcraft.native.connect.json (codeConnect.export's format) for a
// part whose link the library does not hold yet; or design-only, in design/parts-checks.json. It
// fails on: a part with no link; a link to no file or no export; two links that disagree (the
// library's and a repository file's, or the two files'); a general part whose code is in apps/ (general parts live in packages/ui and
// blocks/native-base); a variant value no prop value matches (through the link's values map), or a
// prop value no variant draws (unless parts-checks.json lists the prop as the part's `undrawn`,
// with why); and a component packages/ui or blocks/native-base exports that no
// part links to and parts-checks.json does not list as code-only.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { axisPlan, linkOf, loadLibrary, ROOT, readCode, readLinks } from "./parts-lib.mjs";

const args = process.argv.slice(2);

/** Each part's link and its problems; shared with the other checks. */
export function checkLinks() {
  const library = loadLibrary();
  const links = readLinks();
  const linked = library.parts.map((part) => ({ part, link: linkOf(part, links) }));
  const shared = [
    ...readdirSync(join(ROOT, "packages/ui/src/components"))
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => `packages/ui/src/components/${f}`),
    ...readdirSync(join(ROOT, "blocks/native-base"))
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => `blocks/native-base/${f}`),
  ];
  const extra = linked.flatMap((l) =>
    Object.values(l.link.entry.axes ?? {}).flatMap((rule) =>
      Object.values(rule).filter((v) => typeof v === "string" && v.includes("#")),
    ),
  );
  const code = readCode([
    ...linked.map((l) => l.link.ref).filter((r) => r && r !== "design-only"),
    ...extra,
    ...linked.flatMap((l) => nestedParts(l.part, l.link, links).map((n) => n.ref)),
    ...shared.map((f) => `${f}#`),
  ]);
  const problems = [];
  const say = (part, text) => problems.push(`${part.name}: ${text}`);

  for (const { part, link } of linked) {
    if (link.conflict) say(part, `two links disagree (${link.conflict})`);
    if (!link.ref) {
      say(part, "no link to code (name its code part, or mark it design-only)");
      continue;
    }
    if (link.ref === "design-only") continue;
    const c = code.component(link.ref);
    if (!c.ok) {
      say(part, `links to nothing: ${c.why}`);
      continue;
    }
    if (link.ref.startsWith("apps/"))
      say(
        part,
        "its code is in " +
          link.ref.split("#")[0] +
          "; a general part lives in packages/ui or blocks/native-base",
      );
    if (c.npm) continue;
    checkAxes(part, link, links, c, code, say);
  }

  // A shared part with no design.
  const used = new Set(linked.map((l) => l.link.ref).filter(Boolean));
  const codeOnly = links.codeOnly ?? {};
  const unknownCodeOnly = new Set(Object.keys(codeOnly));
  for (const file of shared) {
    for (const name of code.componentsOf(file)) {
      const ref = `${file}#${name}`;
      unknownCodeOnly.delete(ref);
      if (used.has(ref) || codeOnly[ref]) continue;
      problems.push(
        `${ref}: no part in the design library links to it (a new part needs none: list it as codeOnly in design/parts-checks.json with the mock-up it was agreed in, ADR 1770)`,
      );
    }
  }
  for (const ref of unknownCodeOnly)
    problems.push(`${ref}: listed as code-only in parts-checks.json, but no such export`);
  return { library, links, linked, problems: [...new Set(problems)].sort() };
}

/**
 * The parts a link's template draws inside its root, in the root's file, with the props it passes
 * them by the part's own names (<SheetContent side={side}> passes side).
 */
function nestedParts(part, link, links) {
  if (!link.ref || link.ref === "design-only") return [];
  const template = link.codeLink?.template ?? links.connect?.[part.name]?.template ?? "";
  const [file, root] = link.ref.split("#");
  const out = [];
  for (const m of template.matchAll(/<([A-Z]\w*)\b([^>]*)>/g)) {
    if (m[1] === root) continue;
    const props = [...(m[2] ?? "").matchAll(/\b(\w+)=\{(\w+)\}/g)]
      .filter((p) => p[1] === p[2])
      .map((p) => p[1]);
    if (props.length) out.push({ ref: `${file}#${m[1]}`, props });
  }
  return out;
}

export function checkAxes(part, link, links, c, code, say) {
  const hit = new Map(); // code prop -> values a variant reaches
  const reach = (prop, value) => {
    if (!hit.has(prop)) hit.set(prop, new Set());
    hit.get(prop).add(String(value));
  };
  for (const [axis, designValues] of Object.entries(part.axes)) {
    const { rule, prop, values } = axisPlan(part, link, links, axis);
    if (rule?.as === "width" || rule?.as === "text" || rule?.as === "data") continue;
    if (rule?.as === "parent") {
      const parent = code.component(rule.parent);
      if (!parent.ok) {
        say(part, `${axis} is set on ${rule.parent}, which ${parent.why}`);
        continue;
      }
      const p = parent.props[prop];
      for (const v of designValues) {
        const target = Object.hasOwn(values, v) ? values[v] : v;
        if (!p) say(part, `${axis}=${v} is set on ${parent.name}, which takes no ${prop}`);
        else if (p.values && !p.values.includes(String(target)) && !(v === "default" && p.optional))
          say(
            part,
            axis +
              "=" +
              v +
              " is set on " +
              parent.name +
              ", which takes " +
              prop +
              " " +
              p.values.join("|"),
          );
      }
      continue;
    }
    if (rule?.as === "method") {
      for (const v of designValues) {
        const target = Object.hasOwn(values, v) ? values[v] : v;
        if (!c.members?.includes(String(target)))
          say(part, `${axis}=${v} has no method: ${c.name}.${target} is not there`);
      }
      continue;
    }
    if (rule?.as === "inside") {
      for (const v of designValues) {
        const target = rule[v];
        if (target === null) continue;
        if (target === undefined) say(part, `${axis}=${v} names no part it sits inside`);
        else if (!code.component(target).ok)
          say(part, `${axis}=${v} sits inside ${target}, which ${code.component(target).why}`);
      }
      continue;
    }
    const left = designValues.filter((v) => !(rule?.as === "pseudo" && rule[v] !== undefined));
    if (!left.length) continue;
    for (const v of left) {
      const target = Object.hasOwn(values, v) ? values[v] : v;
      if (target === null) {
        // Drawn as the prop left out.
        const p = c.props[prop];
        if (p && !p.optional)
          say(part, `${axis}=${v} is the prop left out, but ${prop} is required`);
        continue;
      }
      if (typeof target === "object") {
        for (const [k, val] of Object.entries(target)) {
          const p = c.props[k];
          if (!p) say(part, `${axis}=${v} sets ${k}, which ${c.name} does not take`);
          else if (p.values && !p.values.includes(String(val)))
            say(
              part,
              axis +
                "=" +
                v +
                " sets " +
                k +
                "=" +
                val +
                "; " +
                c.name +
                " takes " +
                k +
                " " +
                p.values.join("|"),
            );
          else reach(k, val);
        }
        continue;
      }
      const p = c.props[prop];
      if (!p) {
        if (v === "default" || v === "false" || v === "none") continue;
        // A prop the link's template gives a part inside it (<SheetContent side={side}>) is
        // that part's: the value is checked against it.
        const inner = nestedParts(part, link, links)
          .filter((n) => n.props.includes(prop))
          .map((n) => code.component(n.ref))
          .find((n) => n.ok && n.props[prop]);
        if (inner) {
          const q = inner.props[prop];
          if (q.values && !q.values.includes(String(target)) && !(v === "default" && q.optional))
            say(
              part,
              `${axis}=${v} is set on ${inner.name} inside it, which takes ${prop} ${q.values.join("|")}`,
            );
          continue;
        }
        say(part, `${axis}=${v} has no prop: ${c.name} takes no ${prop}`);
        continue;
      }
      const vals = p.values;
      if (!vals) {
        reach(prop, target);
        continue;
      }
      if (vals.includes(String(target))) reach(prop, target);
      else if ((v === "default" || v === "false") && p.optional) continue;
      else
        say(
          part,
          axis +
            "=" +
            v +
            " has no prop value: " +
            c.name +
            " takes " +
            prop +
            " " +
            vals.join("|"),
        );
    }
  }
  // The reverse: a value a prop takes that no variant draws.
  for (const [name, p] of Object.entries(c.props)) {
    if (!p.own) continue;
    // A width prop (breakpoint) pins a part drawn at both widths to one where a screen needs it
    // (gen: pinnable); the design draws by the window's width (as=width), never a variant of it.
    if (axisPlan(part, link, links, name).rule?.as === "width") continue;
    // A prop added since the library stopped drawing new parts (2026-12-15): parts-checks.json
    // names it under the part's `undrawn`, with why and where it was agreed.
    if (typeof link.entry.undrawn?.[name] === "string" && link.entry.undrawn[name]) continue;
    const vals = p.values;
    if (!vals || vals.length < 2) continue;
    const isBool = vals.length === 2 && vals.includes("true") && vals.includes("false");
    const reached = hit.get(name);
    // A heading's level is the page's to choose, not a variant (the link's Semantics: =heading).
    const notes = [link.codeLink?.notes, links.connect?.[part.name]?.notes].join("\n");
    if (/Level$/.test(name) && /Semantics:[^\n]*=[^;\n]*\bheading\b/.test(notes)) continue;
    if (!reached) {
      if (isBool) continue; // a true/false prop is a component property, not a variant
      // Sorted: the compiler lists a union's values in the order it met them, which another file
      // can change.
      say(
        part,
        "code " +
          name +
          " (" +
          [...vals].sort().join("|") +
          ") has no variant property in the design",
      );
      continue;
    }
    for (const v of vals) {
      if (reached.has(v)) continue;
      if (isBool && v === "false") continue;
      say(part, `code ${name}=${v} has no variant in the design`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const started = Date.now();
  const { linked, problems } = checkLinks();
  if (args.includes("--json")) {
    console.log(
      JSON.stringify(
        linked.map(({ part, link }) => ({
          id: part.id,
          name: part.name,
          page: part.page,
          ref: link.ref,
          from: link.from,
        })),
        null,
        2,
      ),
    );
    process.exit(0);
  }
  for (const p of problems) console.log(p);
  console.log(
    "\n" +
      linked.length +
      " parts, " +
      problems.length +
      " problems (" +
      ((Date.now() - started) / 1000).toFixed(1) +
      "s)",
  );
  process.exit(problems.length ? 1 : 0);
}
