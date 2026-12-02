#!/usr/bin/env node
// A product's terms are set once (stage 86 Part H, ADR 1080 decision 5, U32): a message refers to
// a glossary term with `{term:person}` / `{term:people}` / `{Term:person}`, and never spells out
// its word, so a product changes "member" to "client" once and it changes everywhere. This check,
// run by `pnpm lint`, reads every message file and refuses a message that writes a term's word
// (either form, as a whole word, any case) in its own text:
// - in a product's files (`products/<id>/messages/`), the words of that product's glossary (its
//   terms over the platform's neutral ones): the gym's "member" and "members", "class", …;
// - in a pack's, core's or the app's (`packs/<id>/messages/`, `packages/core/messages/`,
//   `apps/app/messages/`), which run in every product, the platform's neutral words ("person",
//   "people", "class", "coach", "session", "pass" and their other forms) and every product's
//   ("member", "client", …).
// The words inside a term (`{term:member}`) and a parameter's name are not text. A message that
// does not parse fails too.
//
// Where the word means something else ("a person approves it" meaning staff, a sign-in session),
// write the message another way, or say why above its key: `// glossary-ok: <why>`.
//
//   node scripts/check-glossary.mjs
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { DEFAULT_GLOSSARY, messageText } from "../packages/sdk/src/messages.ts";

/** The platform's neutral terms (packages/sdk/src/messages.ts). */
export { DEFAULT_GLOSSARY };

const TERM = /(\w+)\s*:\s*\{\s*one\s*:\s*"([^"]+)"\s*,\s*other\s*:\s*"([^"]+)"\s*,?\s*\}/g;

/** A product's glossary as its definition writes it (`glossary: { person: { one, other } }`). */
export function glossaryOf(source) {
  const at = source.indexOf("glossary:");
  if (at < 0) return {};
  // The object after `glossary:`, to its matching brace.
  const open = source.indexOf("{", at);
  let depth = 0;
  let end = open;
  for (; end < source.length; end++) {
    if (source[end] === "{") depth++;
    else if (source[end] === "}" && --depth === 0) break;
  }
  const out = {};
  for (const m of source.slice(open + 1, end).matchAll(TERM))
    out[m[1]] = { one: m[2], other: m[3] };
  return out;
}

/** The words a glossary's terms are spelled with: `{ "<word>": "<term>" }`, lower case. */
export function wordsOf(...glossaries) {
  const out = {};
  for (const glossary of glossaries)
    for (const [term, forms] of Object.entries(glossary)) {
      out[forms.one.toLowerCase()] ??= term;
      out[forms.other.toLowerCase()] ??= term;
    }
  return out;
}

/**
 * A message's own text: its terms, parameters and plural and select machinery left out, so only
 * the words a person reads are left (the formatter's own parser, packages/sdk/src/messages.ts).
 */
export function ownText(template) {
  return messageText(template).join(" ");
}

/** The glossary words `template` spells out: `[{ word, term }]`. */
export function spelledOut(template, words) {
  const out = [];
  const text = ownText(template);
  for (const match of text.matchAll(/\p{L}[\p{L}'’-]*/gu)) {
    const word = match[0].toLowerCase().replace(/['’]s?$/, "");
    if (words[word]) out.push({ word: match[0], term: words[word] });
  }
  return out;
}

/** A message file's messages: `{ key, text, line, ok }`, `ok` when a `glossary-ok` comment says why. */
export function messagesOf(source, fileName = "en.ts") {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const out = [];
  const visit = (node) => {
    if (
      ts.isPropertyAssignment(node) &&
      ts.isObjectLiteralExpression(node.parent) &&
      (ts.isStringLiteral(node.initializer) || ts.isNoSubstitutionTemplateLiteral(node.initializer))
    ) {
      const comments = [
        ...(ts.getLeadingCommentRanges(source, node.getFullStart()) ?? []),
        ...(ts.getTrailingCommentRanges(source, node.getEnd() + 1) ?? []),
      ].map((c) => source.slice(c.pos, c.end));
      out.push({
        key: node.name.getText(file).replace(/^["']|["']$/g, ""),
        text: node.initializer.text,
        line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
        ok: comments.some((c) => /glossary-ok:\s*\S/.test(c)),
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesUnder(path));
    else if (entry.name.endsWith(".ts")) out.push(path);
  }
  return out;
}

/** The product files that may hold its definition (all but its messages). */
function productSources(dir) {
  return filesUnder(dir).filter((p) => !p.includes(`${sep}messages${sep}`));
}

/**
 * Every English message file and the words it may not spell out: `[{ path, words }]`. Only the
 * English files: another language says its own words.
 */
export function messageFiles(root) {
  const products = existsSync(join(root, "products"))
    ? readdirSync(join(root, "products")).filter(
        (id) =>
          id !== "src" &&
          id !== "test" &&
          id !== "node_modules" &&
          statSync(join(root, "products", id)).isDirectory(),
      )
    : [];
  const glossaries = Object.fromEntries(
    products.map((id) => {
      const merged = { ...DEFAULT_GLOSSARY };
      for (const path of productSources(join(root, "products", id)))
        Object.assign(merged, glossaryOf(readFileSync(path, "utf8")));
      return [id, merged];
    }),
  );
  const everywhere = wordsOf(DEFAULT_GLOSSARY, ...Object.values(glossaries));
  const english = (dir) =>
    [join(dir, "en.ts"), ...filesUnder(join(dir, "en"))].filter((p) => existsSync(p));
  const out = [];
  for (const id of products)
    for (const path of english(join(root, "products", id, "messages")))
      out.push({ path, words: wordsOf(glossaries[id]) });
  const packs = existsSync(join(root, "packs")) ? readdirSync(join(root, "packs")).sort() : [];
  for (const pack of packs)
    for (const path of english(join(root, "packs", pack, "messages")))
      out.push({ path, words: everywhere });
  for (const dir of ["packages/core/messages", "apps/app/messages"])
    for (const path of english(join(root, dir))) out.push({ path, words: everywhere });
  return out;
}

/** Every message under `root` that spells out a term, as a line to print. */
export function problems(root) {
  const out = [];
  for (const { path, words } of messageFiles(root)) {
    const file = relative(root, path).split(sep).join("/");
    for (const message of messagesOf(readFileSync(path, "utf8"), path)) {
      let found;
      try {
        found = spelledOut(message.text, words);
      } catch (error) {
        out.push(`${file}:${message.line}: "${message.key}" does not parse: ${error.message}`);
        continue;
      }
      if (message.ok) continue;
      for (const { word, term } of found) {
        const other = DEFAULT_GLOSSARY[term]?.other;
        out.push(
          `${file}:${message.line}: "${message.key}" spells out "${word}": write {term:${term}}${other ? ` or {term:${other}}` : ""} (capitalised: {Term:…}), so the product's glossary says it; if the word means something else here, write it another way or say why in a "// glossary-ok: <why>" comment above the key`,
        );
      }
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const out = problems(root);
  for (const line of out) console.error(line);
  if (out.length) process.exitCode = 1;
  else console.log(`glossary: ok (${messageFiles(root).length} message files spell out no term)`);
}
