#!/usr/bin/env node
// No shared module speaks one kind of business's language (ADR 1400, the lint its "Deliberately
// left" list names).
//
// A general pack, a base block, the platform and the staff app serve every product, so a word a
// person or the assistant reads there names no trade: "coach", "gym", "member", "TAFE", "tradie",
// "electrician" and the like. A label or message refers to a term ({term:staffmember},
// {term:customer}, {term:business}) and reads in the product's own words; a tool's or an
// operation's description says "staff member", "customer" and "business".
//
// Read: every string, template and JSX text that holds words. Not read: comments, keys and ids
// (`bookings.coach`, "coach"), SQL, class names, tests and demos. A domain pack (`tier: "domain"`)
// is one kind of business's own, so it is not read.
//
// What a module may still say, and why, is in scripts/industry-words.mjs: the words a pack is
// about, and how many old ones a file has left. A file's count only goes down: more fails, and
// so does fewer until the list is brought down with it (`--write` does that, and never raises one).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { ALLOWED } from "./industry-words.mjs";

/** Each word refused, with the shapes it takes. "Member of staff" and "staff member" are fine. */
const WORDS = {
  coach: /\b(?:coach(?:es|ed|ing)?)\b/gi,
  gym: /\bgyms?\b/gi,
  member:
    /(?<!\b(?:staff|crew|team|family|household) )\bmembers?\b(?! of (?:staff|the (?:team|crew)))/gi,
  tafe: /\bTAFE\b/g,
  tradie: /\b(?:tradies?|tradesperson|tradespeople)\b/gi,
  plumber: /\b(?:plumbers?|plumbing)\b/gi,
  electrician: /\belectricians?\b/gi,
  workout: /\bworkouts?\b/gi,
  trainer: /\b(?:personal )?trainers?\b/gi,
  athlete: /\bathletes?\b/gi,
  patient: /\bpatients?\b/gi,
  student: /\bstudents?\b/gi,
};

/** The folders read, from the repository's root. */
const SHARED = [
  "packs",
  "blocks",
  "packages/core/src",
  "packages/sdk/src",
  "apps/app/src",
  "packages/ui/src",
  "packages/client/src",
  "packages/product/src",
  "apps/runner/src",
  "packages/gatekeeper-accounting/src",
  "packages/gatekeeper-configurator-ui/src",
  "packages/gatekeeper-email-send/src",
  "packages/gatekeeper-email/src",
  "packages/gatekeeper-google/src",
  "packages/gatekeeper-microsoft/src",
  "packages/gatekeeper-payments/src",
  "packages/gatekeeper-push/src",
  "packages/gatekeeper-doors/src",
  "packages/gatekeeper-text/src",
  "packages/gatekeeper-webhook/src",
];

const SKIPPED = new Set(["node_modules", "dist", "generated", "test", "tests", "testing", "demo"]);

function* files(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (SKIPPED.has(name) || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.tsx?$/.test(name) && !/\.(test|spec|fixture|d)\.tsx?$/.test(name)) yield path;
  }
}

/** Whether a string is a key or an id, not words: "coach", "bookings.coach", "/s/coach". */
const isKey = (text) =>
  /^[\w@$#.:/*-]*$/.test(text) && !/^[A-Z][a-z]+(?:[/-][A-Za-z][a-z]+)*[:.]?$/.test(text);

/**
 * Calls `read(node, text)` with each text of a source file somebody may read: its strings,
 * templates and JSX text, without the keys, ids, class names and SQL. The wording rules
 * (scripts/rules/words.mjs) read the same.
 */
export function eachText(tree, read) {
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isTaggedTemplateExpression(node) && /^sql\b/.test(node.tag.getText())) return;
    if (ts.isJsxText(node)) read(node, node.text);
    else if (ts.isStringLiteralLike(node)) {
      const p = node.parent;
      const notWords =
        isKey(node.text) ||
        (ts.isPropertyAssignment(p) && p.name === node) ||
        ts.isElementAccessExpression(p) ||
        ts.isLiteralTypeNode(p) ||
        (ts.isJsxAttribute(p) &&
          (/^(?:class|className|key|id|data-.*)$/.test(p.name.getText()) ||
            (p.name.getText() === "name" && !/\s/.test(node.text)))) ||
        /\b(?:SELECT|FROM|JOIN|WHERE|AS)\b/.test(node.text);
      if (!notWords) read(node, node.text);
    } else if (ts.isTemplateExpression(node)) {
      const parts = [node.head, ...node.templateSpans.map((span) => span.literal)];
      if (!parts.some((part) => /\b(?:SELECT|FROM|JOIN|WHERE)\b/.test(part.text)))
        for (const part of parts) if (/\s/.test(part.text)) read(part, part.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
}

/** The industry words one source file says: each with its line, the word and the text it is in. */
export function industryWords(file, source, allowed = []) {
  // Most files say none: only one that has such a word anywhere is parsed.
  if (!Object.values(WORDS).some((re) => source.search(re) >= 0)) return [];
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  const read = (node, text) => {
    const words = text
      // What is filled in is not said: a term, a value's name, a plural's or select's keys.
      .replace(/\{[tT]erm:\w+\}/g, " ")
      .replace(/\{\w+\}/g, " ")
      .replace(/\{\w+, (?:plural|select),/g, "{")
      // A key inside a sentence: `bookings.coach`, coach_id, x.bookings.coach, class="member".
      .replace(/`[^`\s]*`/g, " ")
      .replace(/\b\w+(?:[._]\w+)+\b/g, " ")
      .replace(/="[^"]*"/g, " ");
    for (const [word, shape] of Object.entries(WORDS)) {
      if (allowed.includes(word)) continue;
      for (const match of words.matchAll(shape)) {
        found.push({
          line: tree.getLineAndCharacterOfPosition(node.getStart()).line + 1,
          word: match[0],
          text: text.trim().replace(/\s+/g, " "),
        });
      }
    }
  };
  eachText(tree, read);
  return found;
}

/**
 * Words read as a file loads: a call of `t` or `say` outside any function. The app is told the
 * product's words (`setGlossary`) after its files load, so such a word stays the platform's. Read
 * it as it is drawn: in the component, a function or a getter.
 */
export function wordsReadAtLoad(file, source) {
  if (!/\b(?:t|say)\(/.test(source)) return [];
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const names = new Set();
  for (const statement of tree.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const named = statement.importClause?.namedBindings;
    if (!named || !ts.isNamedImports(named)) continue;
    for (const e of named.elements)
      if (/^(?:t|say)$/.test((e.propertyName ?? e.name).text)) names.add(e.name.text);
  }
  if (!names.size) return [];
  const lines = [];
  const visit = (node) => {
    if (ts.isFunctionLike(node) && !runsNow(node)) return;
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      names.has(node.expression.text)
    )
      lines.push(tree.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return lines;
}

/** Whether a function is run where it is written: `list.map((x) => …)`, `(() => …)()`. */
function runsNow(node) {
  let at = node;
  while (ts.isParenthesizedExpression(at.parent)) at = at.parent;
  const call = at.parent;
  if (!ts.isCallExpression(call)) return false;
  if (call.expression === at) return true;
  return (
    ts.isPropertyAccessExpression(call.expression) &&
    /^(?:map|flatMap|forEach|filter|reduce)$/.test(call.expression.name.text)
  );
}

/**
 * What the check says of the counts found and the counts still allowed, by file.
 * @returns {string[]} problems; empty when every file has exactly what the list says it has left
 */
export function checkCounts(found, left) {
  const problems = [];
  for (const file of [...new Set([...Object.keys(found), ...Object.keys(left)])].sort()) {
    const here = found[file] ?? [];
    const allowed = left[file] ?? 0;
    if (here.length > allowed) {
      const said = here.map((f) => `    ${file}:${f.line} "${f.word}" in: ${f.text.slice(0, 120)}`);
      problems.push(
        `${file} says ${here.length} word${here.length === 1 ? "" : "s"} of one kind of business (${allowed || "none"} allowed). It serves every product: refer to a term, {term:customer}, {term:staffmember} or {term:business}, in a label or message; say "customer", "staff member" or "business" in a description (ADR 1400).\n${said.join("\n")}`,
      );
    } else if (here.length < allowed) {
      problems.push(
        `${file} has ${here.length} left where scripts/industry-words-left.json says ${allowed}: bring the list down with it (node scripts/check-industry-words.mjs --write)`,
      );
    }
  }
  return problems;
}

/** Every file under the shared folders that reads a word as it loads, as problems. */
export function scanLoads(root) {
  const problems = [];
  for (const dir of SHARED) {
    for (const path of files(join(root, dir))) {
      const file = relative(root, path);
      for (const line of wordsReadAtLoad(file, readFileSync(path, "utf8")))
        problems.push(
          `${file}:${line} reads a word as the file loads, before the app is told the product's words. Read it as it is drawn: in the component, a function or a getter (ADR 1400).`,
        );
    }
  }
  return problems;
}

/** Every shared file's industry words, by path from the root; files that say none are left out. */
export function scanRepo(root) {
  const domain = new Set(
    readdirSync(join(root, "packs")).filter((id) => {
      const index = join(root, "packs", id, "index.ts");
      return existsSync(index) && /^\s*tier:\s*["']domain["']/m.test(readFileSync(index, "utf8"));
    }),
  );
  const found = {};
  for (const dir of SHARED) {
    for (const path of files(join(root, dir))) {
      const file = relative(root, path);
      const pack = /^packs\/([^/]+)\//.exec(file)?.[1];
      if (pack && domain.has(pack)) continue;
      const allowed = [
        ...(ALLOWED[pack ? `packs/${pack}` : ""]?.words ?? []),
        ...(ALLOWED[file]?.words ?? []),
      ];
      const words = industryWords(file, readFileSync(path, "utf8"), allowed);
      if (words.length) found[file] = words;
    }
  }
  return found;
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const listed = join(root, "scripts", "industry-words-left.json");
  const left = JSON.parse(readFileSync(listed, "utf8"));
  const found = scanRepo(root);
  if (process.argv.includes("--list")) {
    for (const [file, words] of Object.entries(found))
      for (const f of words) console.log(`${file}:${f.line}\t${f.word}\t${f.text}`);
    return;
  }
  if (process.argv.includes("--write")) {
    const next = Object.fromEntries(
      Object.entries(left)
        .map(([file, count]) => [file, Math.min(count, found[file]?.length ?? 0)])
        .filter(([, count]) => count > 0),
    );
    writeFileSync(listed, `${JSON.stringify(next, null, 2)}\n`);
    Object.assign(left, next);
    for (const file of Object.keys(left)) if (!(file in next)) delete left[file];
  }
  const problems = [...checkCounts(found, left), ...scanLoads(root)];
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    process.exit(1);
  }
  const total = Object.values(left).reduce((sum, count) => sum + count, 0);
  console.log(`industry words: ok (${total} old ones left in ${Object.keys(left).length} files)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
