// A product's terms are set once (scripts/check-glossary.mjs): a message that spells out a
// glossary word fails, in a product's files by its own glossary and in a pack's by every one;
// a term, a parameter and a `glossary-ok` comment do not; the repository passes.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_GLOSSARY,
  glossaryOf,
  messagesOf,
  ownText,
  problems,
  spelledOut,
  wordsOf,
} from "./check-glossary.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "glossary-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

test("a message's own text leaves out its terms, parameters and plural machinery", () => {
  assert.equal(
    ownText("{count, plural, =0 {No {term:people}} one {# person} other {# {person}}}")
      .replace(/\s+/g, " ")
      .trim(),
    "No person",
  );
  assert.equal(ownText("{Term:person} since {date}").trim(), "since");
});

test("a spelled-out word is found whole, in either form and any case", () => {
  const words = wordsOf(DEFAULT_GLOSSARY, { person: { one: "member", other: "members" } });
  assert.deepEqual(
    spelledOut("Members' passes and the Class list", words).map((w) => w.term),
    ["person", "pass", "class"],
  );
  assert.deepEqual(spelledOut("Classic passport membership", words), []);
  assert.deepEqual(spelledOut("{term:members} and {Term:class}", words), []);
});

test("a product's glossary is read from its definition", () => {
  assert.deepEqual(
    glossaryOf(
      `export default { id: "x", glossary: { person: { one: "client", other: "clients" } }, menu: {} };`,
    ),
    { person: { one: "client", other: "clients" } },
  );
  assert.deepEqual(glossaryOf("export default {};"), {});
});

test("a glossary-ok comment above a key excuses it", () => {
  const found = messagesOf(`export default defineMessages({
    "a.one": "People",
    // glossary-ok: everyone, staff too.
    "a.two": "People",
    "a.three": "x", // glossary-ok: trailing
  });`);
  assert.deepEqual(
    found.map((m) => [m.key, m.ok]),
    [
      ["a.one", false],
      ["a.two", true],
      ["a.three", true],
    ],
  );
});

test("a message that does not parse fails", () => {
  const dir = repo({
    "packs/shop/messages/en.ts": `export default defineMessages({ "a": "Open {slice" });`,
  });
  assert.match(problems(dir)[0], /"a" does not parse/);
});

test("a product's files go by its glossary; a pack's by every product's", () => {
  const dir = repo({
    "products/gym/product.ts": `export const p = { glossary: { person: { one: "member", other: "members" } } };`,
    "products/gym/messages/en.ts": `export default defineMessages({ "a": "Members only", "b": "{term:members} only" });`,
    "products/crm/product.ts": `export const p = { glossary: { person: { one: "client", other: "clients" } } };`,
    "products/crm/messages/en.ts": `export default defineMessages({ "a": "Members only" });`,
    "packs/bookings/messages/en.ts": `export default defineMessages({ "x": "Book a class", "y": "Clients see it", "z": "Book a {term:class}" });`,
  });
  const out = problems(dir);
  assert.equal(out.length, 3);
  assert.match(out[0], /^products\/gym\/messages\/en\.ts:1: "a" spells out "Members"/);
  assert.match(
    out[1],
    /^packs\/bookings\/messages\/en\.ts:1: "x" spells out "class": write \{term:class\} or \{term:classes\}/,
  );
  assert.match(out[2], /"y" spells out "Clients": write \{term:person\}/);
  // The CRM says "member" nowhere in its glossary: its own file may.
});

test("the repository's message files spell out no term", () => {
  assert.deepEqual(problems(root), []);
});
