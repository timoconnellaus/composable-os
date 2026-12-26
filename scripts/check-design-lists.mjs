#!/usr/bin/env node
// design/mockups.json lists every designed screen and design/parts.json the shared parts the
// accessibility check reads (design/README.md; ADR 1830). The tools that draw them need a browser,
// so they are not in `pnpm lint`: this is, and refuses an entry that names a file, an export, a
// fixture's state or a shell that is not there, so moving or renaming a screen or a part takes its
// entry along. It refuses a shared part (a file of packages/ui/src/components) with no entry too:
// a part axe-core never draws is one nobody has checked with a keyboard or a screen reader.
//
//   node scripts/check-design-lists.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** Shared parts with no entry, and why. One that says "not read yet" gets its entry when next changed. */
export const UNLISTED = {
  "address-field.tsx": "not read yet",
  "ages-pick.tsx": "not read yet",
  "at-width.tsx": "draws nothing of its own: it shows its children at one width",
  "birth-date.tsx": "not read yet",
  "conversation.tsx": "not read yet",
  "let-past.tsx": "not read yet",
  "line-chart.tsx": "not read yet",
  "message-writer.tsx": "not read yet",
  "pressable.tsx": "draws nothing of its own: it makes its child pressable",
  "review.tsx": "not read yet",
  "sale-page.tsx": "not read yet",
  "side-dock.tsx": "not read yet",
  "wall.tsx": "a TV's screens, which nobody presses or tabs through",
  "weekly-times.tsx": "not read yet",
};
const PARTS = "packages/ui/src/components";

const parse = (source, path) =>
  ts.createSourceFile(
    path,
    source,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

/** The names a file exports; null when it has an `export *`, whose names this does not follow. */
export function exportsOf(source, path = "file.tsx") {
  const names = new Set();
  for (const node of parse(source, path).statements) {
    if (ts.isExportDeclaration(node)) {
      if (!node.exportClause) return null;
      if (ts.isNamedExports(node.exportClause))
        for (const one of node.exportClause.elements) names.add(one.name.text);
      else names.add(node.exportClause.name.text);
      continue;
    }
    if (!node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isVariableStatement(node)) {
      for (const one of node.declarationList.declarations)
        if (ts.isIdentifier(one.name)) names.add(one.name.text);
    } else if (node.name) names.add(node.name.text);
  }
  return names;
}

/**
 * The states of a fixture: the keys of the object it exports as `fixture`. Null when they cannot
 * be read off the object itself (it spreads another, or is made by a call).
 */
export function statesOf(source, path = "file.ts") {
  for (const node of parse(source, path).statements) {
    if (!ts.isVariableStatement(node)) continue;
    for (const one of node.declarationList.declarations) {
      if (one.name.getText() !== "fixture") continue;
      let value = one.initializer;
      while (value && (ts.isAsExpression(value) || ts.isSatisfiesExpression(value)))
        value = value.expression;
      if (!value || !ts.isObjectLiteralExpression(value)) return null;
      const states = new Set();
      for (const property of value.properties) {
        if (!property.name || ts.isComputedPropertyName(property.name)) return null;
        states.add(property.name.text);
      }
      return states;
    }
  }
  return new Set();
}

/** What is wrong with the two lists of the repository at `root`, one line each. */
export function problems(root, unlisted = UNLISTED) {
  const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
  const { mockups, shells } = read("design/mockups.json");
  const { parts } = read("design/parts.json");
  const seen = new Map();
  const once = (key, make) => {
    if (!seen.has(key)) seen.set(key, make());
    return seen.get(key);
  };
  const out = [];
  /** `ref` is path#name; `namesOf` reads the names the file has, `what` says what a name is. */
  const check = (entry, ref, namesOf, what) => {
    const [path, name] = (ref ?? "").split("#");
    if (!path || !name) {
      out.push(`${entry}: "${ref}" is not a path#name`);
      return;
    }
    if (!existsSync(join(root, path))) {
      out.push(`${entry}: ${path} is not there`);
      return;
    }
    const names = once(`${what} ${path}`, () =>
      namesOf(readFileSync(join(root, path), "utf8"), path),
    );
    if (names && !names.has(name)) out.push(`${entry}: ${path} has no ${what} ${name}`);
  };
  for (const m of mockups) {
    const entry = `design/mockups.json, ${m.folder}/${m.name}`;
    check(entry, m.view, exportsOf, "export");
    check(entry, m.fixture, statesOf, "state");
    if (m.shell && !Object.hasOwn(shells, m.shell))
      out.push(`${entry}: the list has no shell ${m.shell}`);
  }
  for (const part of parts) check(`design/parts.json, ${part.name}`, part.ref, exportsOf, "export");
  if (existsSync(join(root, PARTS))) {
    const listed = new Set(parts.map((part) => (part.ref ?? "").split("#")[0]));
    const there = readdirSync(join(root, PARTS)).filter((name) => /^[\w-]+\.tsx$/.test(name));
    for (const name of there)
      if (!listed.has(`${PARTS}/${name}`) && !unlisted[name])
        out.push(
          `${PARTS}/${name}: has no entry in design/parts.json, so axe-core never reads it: add the part and its variants`,
        );
    for (const name of Object.keys(unlisted))
      if (listed.has(`${PARTS}/${name}`) || !there.includes(name))
        out.push(
          `scripts/check-design-lists.mjs: UNLISTED names ${name}, which ${there.includes(name) ? "has an entry now" : "is gone"}: remove it`,
        );
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = problems(join(dirname(fileURLToPath(import.meta.url)), ".."));
  if (found.length) {
    console.error("The lists in design/ and what is there differ:");
    for (const line of found) console.error(`  ${line}`);
    console.error("Bring the entry along with what was moved, renamed, removed or added.");
    process.exit(1);
  }
  console.log("The design lists name screens, states and parts that are there.");
}
