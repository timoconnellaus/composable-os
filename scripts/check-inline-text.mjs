#!/usr/bin/env node
// Words live in message files (stage 86 Part H, ADR 1080 decision 5, U32): a screen, a block, an
// email or a notification never writes the words a person reads inline. This check, run by
// `pnpm lint`, reads the screens the shared-parts check reads (the app's .tsx, the web blocks),
// and the native blocks, the shared parts themselves (packages/ui, blocks/ui-*), and the host's
// and the packs' mail and notification code (packages/core/src/routine-mail, notifications,
// packs/<id>/routine-mail.ts), and refuses:
// - JSX text with a letter in it (`<p>Saved</p>`, `{"Saved"}` as a child);
// - a string with a letter in it written into a person-facing prop (`label`, `title`,
//   `placeholder`, `aria-label`, `alt`, `description`, `help`; in mail and notification code the
//   same keys of an object, and `subject` and `body`);
// - a string with a letter in it passed to a toast (`toast("Saved")`, `toast.error(...)`).
// The words go in the area's `messages/en.ts` and are read with `t(key)`.
//
//   node scripts/check-inline-text.mjs            fails on new inline text
//   node scripts/check-inline-text.mjs --update   records fewer in the baselines, never more
//
// What was inline when the check began is counted file by file in
// `scripts/inline-text-baseline/<area>.json` (one file per area: app, core, ui, blocks and each
// pack, so two slices never edit one baseline). It only shrinks: a file with more than its count
// fails, a file not in it fails on its first inline word, and a file with fewer fails until
// --update takes the count down, so moved words never come back. The baselines are empty at the
// end of stage 86.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** The props a person reads. */
export const PERSON_PROPS = new Set([
  "label",
  "title",
  "placeholder",
  "aria-label",
  "alt",
  "description",
  "help",
]);

/** In mail and notification code (an object, not JSX): those, and a message's own parts. */
const MAIL_PROPS = new Set([...PERSON_PROPS, "subject", "body"]);

const LETTER = /\p{L}/u;

/** Whether an expression is, or may be, a written string with a letter in it. */
function wordsIn(node) {
  if (!node) return false;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    return LETTER.test(node.text);
  if (ts.isTemplateExpression(node))
    return (
      LETTER.test(node.head.text) || node.templateSpans.some((s) => LETTER.test(s.literal.text))
    );
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node)
  )
    return wordsIn(node.expression);
  if (ts.isConditionalExpression(node)) return wordsIn(node.whenTrue) || wordsIn(node.whenFalse);
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (
      op === ts.SyntaxKind.PlusToken ||
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken ||
      op === ts.SyntaxKind.AmpersandAmpersandToken
    )
      return wordsIn(node.left) || wordsIn(node.right);
  }
  return false;
}

const propName = (name, file) =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isPrivateIdentifier(name)
    ? name.text
    : name.getText(file);

/**
 * The inline words of one file's text: `{ line, kind }`, kind `text`, `prop <name>` or `toast`.
 * `mail` reads it as mail or notification code: objects' person-facing keys count too.
 */
export function inlineText(source, fileName = "screen.tsx", { mail = false } = {}) {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found = [];
  const at = (node) => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  const visit = (node) => {
    if (ts.isJsxText(node) && LETTER.test(node.text)) {
      found.push({ line: at(node), kind: "text" });
    } else if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent)) &&
      (ts.isStringLiteral(node.expression) ||
        ts.isNoSubstitutionTemplateLiteral(node.expression) ||
        ts.isTemplateExpression(node.expression)) &&
      wordsIn(node.expression)
    ) {
      found.push({ line: at(node), kind: "text" });
    } else if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(file);
      const init = node.initializer;
      if (PERSON_PROPS.has(name) && init) {
        const words = ts.isStringLiteral(init) ? LETTER.test(init.text) : wordsIn(init.expression);
        if (words) found.push({ line: at(node), kind: `prop ${name}` });
      }
    } else if (
      mail &&
      ts.isPropertyAssignment(node) &&
      MAIL_PROPS.has(propName(node.name, file)) &&
      wordsIn(node.initializer)
    ) {
      found.push({ line: at(node), kind: `prop ${propName(node.name, file)}` });
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const toast =
        (ts.isIdentifier(callee) && callee.text === "toast") ||
        (ts.isPropertyAccessExpression(callee) &&
          ts.isIdentifier(callee.expression) &&
          callee.expression.text === "toast");
      if (toast && wordsIn(node.arguments[0])) found.push({ line: at(node), kind: "toast" });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

function filesUnder(dir, test) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "test") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesUnder(path, test));
    else if (test(entry.name)) out.push(path);
  }
  return out;
}

const tsx = (name) => name.endsWith(".tsx") && !name.endsWith(".test.tsx");
const code = (name) =>
  (name.endsWith(".ts") || name.endsWith(".tsx")) && !/\.test\.tsx?$/.test(name);

/** A folder's blocks (each a directory with block.json): their .tsx files. */
function blockFiles(parent) {
  if (!existsSync(parent)) return [];
  const out = [];
  for (const name of readdirSync(parent)) {
    const dir = join(parent, name);
    if (!statSync(dir).isDirectory() || !existsSync(join(dir, "block.json"))) continue;
    out.push(...filesUnder(dir, tsx));
  }
  return out;
}

/**
 * Every file the rule holds, with how it is read: `{ path, mail }`. Screens and blocks for
 * their JSX; mail and notification code for their objects too.
 */
export function textFiles(root) {
  const out = [];
  for (const path of blockFiles(join(root, "blocks"))) out.push({ path, mail: false });
  const packs = join(root, "packs");
  if (existsSync(packs)) {
    for (const pack of readdirSync(packs).sort()) {
      for (const path of blockFiles(join(packs, pack, "blocks"))) out.push({ path, mail: false });
      const mail = join(packs, pack, "routine-mail.ts");
      if (existsSync(mail)) out.push({ path: mail, mail: true });
    }
  }
  for (const path of filesUnder(join(root, "apps/app/src"), tsx)) out.push({ path, mail: false });
  for (const path of filesUnder(join(root, "packages/ui/src"), tsx))
    out.push({ path, mail: false });
  for (const dir of ["packages/core/src/routine-mail", "packages/core/src/notifications"])
    for (const path of filesUnder(join(root, dir), code)) out.push({ path, mail: true });
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/** The baseline area a repository file belongs to: app, core, ui, blocks or a pack's id. */
export function areaOf(file) {
  if (file.startsWith("apps/app/")) return "app";
  if (file.startsWith("packages/core/")) return "core";
  if (file.startsWith("packages/ui/") || file.startsWith("blocks/ui-")) return "ui";
  if (file.startsWith("blocks/")) return "blocks";
  const pack = /^packs\/([^/]+)\//.exec(file);
  if (pack) return pack[1];
  throw new Error(`No inline-text area for ${file}`);
}

/** Inline words under `root`: `{ "<file>": [{ line, kind }] }`, files with none left out. */
export function survey(root) {
  const out = {};
  for (const { path, mail } of textFiles(root)) {
    const file = relative(root, path).split(sep).join("/");
    const found = inlineText(readFileSync(path, "utf8"), path, { mail });
    if (found.length) out[file] = found;
  }
  return out;
}

/** The counts of a survey: `{ "<file>": n }`. */
export const counts = (found) =>
  Object.fromEntries(Object.entries(found).map(([file, items]) => [file, items.length]));

/**
 * The problems of what was `found` against the `baseline` (`{ "<file>": n }`, every area's):
 * more than recorded (or any in a file not recorded), and fewer (the baseline has to come down).
 */
export function problems(found, baseline) {
  const out = [];
  for (const file of [...new Set([...Object.keys(found), ...Object.keys(baseline)])].sort()) {
    const items = found[file] ?? [];
    const before = baseline[file] ?? 0;
    if (items.length > before) {
      const lines = items.map((i) => `${i.line} (${i.kind})`).join(", ");
      out.push(
        `${file}: writes ${items.length} inline word${items.length === 1 ? "" : "s"}${before ? ` (${before} when the check began)` : ""} at ${lines}: put the words in the area's messages/en.ts and read them with t(key) (U32, stage 86 Part H)`,
      );
    } else if (items.length < before) {
      out.push(
        `${file}: has ${items.length} inline word${items.length === 1 ? "" : "s"} where scripts/inline-text-baseline/${areaOf(file)}.json records ${before}: run node scripts/check-inline-text.mjs --update, so they cannot come back`,
      );
    }
  }
  return out;
}

/** One area's baseline as it is written: `"<file>": n`, a line each and sorted. */
export function baselineText(baseline) {
  const lines = Object.keys(baseline)
    .sort()
    .map((file) => `  ${JSON.stringify(file)}: ${baseline[file]}`);
  return lines.length ? `{\n${lines.join(",\n")}\n}\n` : "{}\n";
}

/** Every area's baseline in `dir`, merged: `{ "<file>": n }`. */
export function readBaselines(dir) {
  const out = {};
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith(".json")) continue;
    Object.assign(out, JSON.parse(readFileSync(join(dir, name), "utf8")));
  }
  return out;
}

/** The areas a baseline is kept for even when empty: app, core, ui, blocks and every pack. */
export function areas(root) {
  const packs = existsSync(join(root, "packs"))
    ? readdirSync(join(root, "packs")).filter((p) => statSync(join(root, "packs", p)).isDirectory())
    : [];
  return ["app", "blocks", "core", "ui", ...packs].sort();
}

/**
 * The baselines to write: the smaller of what is there and what was recorded, file by file,
 * split by area (`{ "<area>": { "<file>": n } }`). `beginning` records what is there.
 */
export function nextBaselines(root, found, baseline, beginning) {
  const next = Object.fromEntries(areas(root).map((area) => [area, {}]));
  for (const [file, n] of Object.entries(counts(found))) {
    const kept = beginning ? n : Math.min(n, baseline[file] ?? 0);
    if (!kept) continue;
    const area = areaOf(file);
    next[area] ??= {};
    next[area][file] = kept;
  }
  return next;
}

const total = (baseline) => Object.values(baseline).reduce((a, b) => a + b, 0);

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(root, "scripts/inline-text-baseline");
  const found = survey(root);
  const baseline = readBaselines(dir);
  if (process.argv.includes("--update")) {
    const beginning = !existsSync(dir);
    mkdirSync(dir, { recursive: true });
    const next = nextBaselines(root, found, baseline, beginning);
    for (const [area, files] of Object.entries(next))
      writeFileSync(join(dir, `${area}.json`), baselineText(files));
    const after = readBaselines(dir);
    console.log(`inline text: the baselines record ${total(after)} (was ${total(baseline)})`);
  }
  const now = readBaselines(dir);
  const out = problems(found, now);
  for (const line of out) console.error(line);
  if (out.length) process.exitCode = 1;
  else
    console.log(
      `inline text: ok (no new inline words; ${total(now)} from before the check are still to move to message files)`,
    );
}
