// Words nobody should read on a screen, in a message or in an email (docs/ui-rules.md: U11, U14,
// U19, U40, U41; ADR 0030; the owner's correction of 2026-12-24 on "ring"). Each phrase here is
// wrong wherever it is read. A word that is only sometimes wrong ("record", "field") is the
// review's. Words of one kind of business are scripts/check-industry-words.mjs's.
import ts from "typescript";
import { eachText } from "../check-industry-words.mjs";

export const why =
  "Say it as the person would: what happened and what to do next. An old one is taken off the list when its screen is next changed.";

const EVERYWHERE = /^(?:packs|blocks|products|templates|apps\/app\/src|packages\/[\w-]+\/src)\//;
/** The words on screens and in messages; not a description a model reads, or an API's refusal. */
const SCREENS =
  /^(?:packs|blocks|products|templates|packages\/ui\/src|packages\/client\/src|apps\/app\/src\/(?!server\/|node\/))/;

/** Each phrase refused, where, and what to write instead. */
export const PHRASES = [
  {
    shape: /(?<!\bif )something went wrong|\ban (?:unexpected |unknown )?error (?:has )?occurred/i,
    where: EVERYWHERE,
    say: "is a catch-all error: say what went wrong and how to fix it (U19)",
  },
  {
    shape: /\bare you sure\b/i,
    where: EVERYWHERE,
    say: "asks without saying what will happen: name the effects, or offer Undo (U11, U20)",
  },
  {
    shape: /\((?:untitled|unnamed|no name|computed:[^)]*)\)/i,
    where: EVERYWHERE,
    say: "shows the machinery: name it by what a person knows, or leave it out (U14)",
  },
  {
    shape: /\bcoming soon\b|\bpowered by\b|\b(?:on|in) (?:our|the) roadmap\b/i,
    where: SCREENS,
    say: "tells a customer about the software's plans: show what works today (U40)",
  },
  {
    // A button's whole words, a number to call, or somebody. Another use of the word is the review's.
    shape:
      /^\s*(?:Ring|Rang)\s*$|\b(?:[Rr]ing|[Rr]ang) (?:\d|(?:first|back|them|him|her|us|me|you|the (?:customer|office|client))\b)/,
    // The shape looks at one whole text, so a file is first looked through for the word.
    near: /\b[Rr](?:ing|ang)\b/,
    where: SCREENS,
    say: 'is a phone call: say "call" (the owner, 2026-12-24)',
  },
  {
    shape: /\bClaude\b/,
    where: SCREENS,
    say: "names the model: in the app it is the Assistant (ADR 0030)",
  },
  {
    // A dash alone stands for an empty value; one beside words is a sentence's.
    shape: /\u2014\s*[A-Za-z]|[A-Za-z]\s*\u2014/,
    where: SCREENS,
    say: "has an em dash: use a full stop, a comma or a colon (U41)",
  },
];

/** What one file says that it should not: `{ line, say }`. */
export function wordsIn(file, source) {
  const phrases = PHRASES.filter((p) => p.where.test(file) && (p.near ?? p.shape).test(source));
  if (!phrases.length) return [];
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  eachText(tree, (node, text) => {
    for (const { shape, say } of phrases) {
      if (!shape.test(text)) continue;
      const line = tree.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      found.push({ line, say: `"${text.trim().replace(/\s+/g, " ").slice(0, 100)}" ${say}` });
    }
  });
  return found;
}

const NOT_READ = /(?:^|\/)(?:test|tests|testing|demo|generated)\/|\.(?:test|spec|fixture|d)\.tsx?$/;

export function find({ files, read }) {
  return files
    .filter((file) => /\.tsx?$/.test(file) && EVERYWHERE.test(file) && !NOT_READ.test(file))
    .flatMap((file) => wordsIn(file, read(file)).map((one) => ({ file, ...one })));
}
