// Factory item s81-8 (stage 81 step 8): docs and the ADR notes. ADRs 0400, 0618 and 1000 carry
// dated notes, ADR 1002 says what was built, CONTEXT.md, docs/architecture.md, the guides (the
// presets guide renamed products), the skills and the generated docs are true.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const adr = (num) => {
  const name = readdirSync(join(root, "docs/adr")).find((n) => n.startsWith(`${num}-`));
  assert.ok(name, `ADR ${num} exists`);
  return read(`docs/adr/${name}`);
};

// The part of a document under a heading line, up to the next heading of the same or a higher level.
function sectionAt(lines, start) {
  const level = lines[start].match(/^#+/)[0].length;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#+)\s/);
    if (m && m[1].length <= level) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
}

// Paragraphs and list items, each one block (a list item's wrapped lines stay with it).
function blocks(text) {
  const out = [];
  let cur = [];
  const flush = () => {
    if (cur.length) out.push(cur.join("\n"));
    cur = [];
  };
  for (const line of text.split("\n")) {
    if (line.trim() === "" || /^#+\s/.test(line)) {
      flush();
      if (line.trim() !== "") out.push(line);
      continue;
    }
    if (/^\s*(\d+\.|[-*])\s/.test(line)) flush();
    cur.push(line);
  }
  flush();
  return out;
}

const DATE = /2026-12-\d\d/;
const FOR_STAGE_81 = /1002|stage 81/i;

// The dated notes of an ADR: a heading carrying a December date (its whole section), or a
// paragraph or list item opening a note or an amendment with that date. `lead` is the heading, or
// the words from "Note"/"Amended" on; `body` is the whole note.
function datedNotes(text) {
  const notes = [];
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (/^#+\s/.test(line) && DATE.test(line))
      notes.push({ lead: line, body: sectionAt(lines, i) });
  });
  for (const block of blocks(text)) {
    if (/^#+\s/.test(block)) continue;
    const m = block.match(/(note|amend\w*)\b[^\n]{0,60}?2026-12-\d\d/i);
    if (m) notes.push({ lead: block.slice(m.index, m.index + 200), body: block });
  }
  return notes;
}

function stage81Note(num) {
  const notes = datedNotes(adr(num)).filter((n) => FOR_STAGE_81.test(n.lead));
  assert.ok(
    notes.length > 0,
    `ADR ${num} has a dated note (2026-12-..) whose heading or opening names ADR 1002 or stage 81`,
  );
  return notes.map((n) => n.body).join("\n\n");
}

// A glossary entry of CONTEXT.md: the bold term at the start of a line, up to the next one.
function glossaryEntry(text, term, exact = false) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) =>
    exact ? l.trim() === `**${term}**` : l.startsWith(`**${term}`),
  );
  assert.ok(start >= 0, `CONTEXT.md has an entry starting **${term}`);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^\*\*[^*]+\*\*/.test(lines[i]) || /^#+\s/.test(lines[i])) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
}

function markdownUnder(dir, skip = () => false) {
  const out = [];
  const abs = join(root, dir);
  if (!existsSync(abs)) return out;
  for (const name of readdirSync(abs)) {
    const p = join(abs, name);
    const rel = relative(root, p);
    if (name === "node_modules" || skip(rel)) continue;
    if (statSync(p).isDirectory()) out.push(...markdownUnder(rel, skip));
    else if (name.endsWith(".md")) out.push(rel);
  }
  return out;
}

test("Given ADR 0400, when read after stage 81, then a dated note says a product is packs, menu and words in products/<id>/product.ts and what is deployed is the host", () => {
  const note = stage81Note("0400");
  assert.match(note, /products\//, "the note names products/<id>/product.ts");
  assert.match(note, /\bmenu\b/i, "the note says a product holds its menu");
  assert.match(note, /\bhost/i, "the note says what is deployed is the host");
});

test("Given ADR 0618, when read after stage 81, then a dated note names the client's new settings: COS_PRODUCT, COS_ADDITIONS and COS_CLIENT_NAME", () => {
  const note = stage81Note("0618");
  for (const setting of ["COS_PRODUCT", "COS_ADDITIONS", "COS_CLIENT_NAME"]) {
    assert.match(note, new RegExp(`\\b${setting}\\b`), `the note names ${setting}`);
  }
  assert.match(
    note,
    /COS_PACKS/,
    "the note says what became of COS_PACKS (derived, no longer set)",
  );
});

test("Given ADR 1000, when read after stage 81, then a dated note naming ADR 1002 or stage 81 says the preset is now a product's menu", () => {
  const note = stage81Note("1000");
  assert.match(note, /\bmenu\b/i, "the note speaks of the product's menu");
  assert.match(note, /\bproduct/i, "the note says the preset became the product's");
});

test("Given ADR 1002, when read after steps 1 to 6 are built, then it says what was built, step by step, and that step 7 is not", () => {
  const text = adr("1002");
  assert.ok(
    !/Being built: stage 81 step 1, the host, is the first/.test(flat(text)),
    "the status no longer says step 1 is the first being built",
  );
  const lines = text.split("\n");
  const built = lines
    .map((l, i) => (/^#+\s/.test(l) && /built/i.test(l) ? sectionAt(lines, i) : null))
    .filter(Boolean)
    .join("\n\n");
  assert.ok(built.length > 0, "ADR 1002 has a section whose heading says what was built");
  const f = flat(built);
  for (const [what, re] of [
    ["step 1, the host (hosts/)", /hosts\//],
    ["step 2, products in code (defineProduct or products/<id>)", /defineProduct|products\//],
    ["step 3, a client's additions (COS_ADDITIONS)", /COS_ADDITIONS/],
    ["step 4, retired packs", /retired/i],
    ["step 5, the move (cos client product set)", /cos client product set/],
    ["step 6, a bespoke product (cos product copy)", /cos product copy/],
  ]) {
    assert.match(f, re, `the built section names ${what}`);
  }
  assert.match(
    f,
    /step 7[^.]{0,160}not (yet )?built|not (yet )?built[^.]{0,80}step 7/i,
    "the built section says step 7 (a bespoke client on the shared host) is not built",
  );
});

function flat(text) {
  return text.replace(/\s*\n\s*/g, " ");
}

test("Given CONTEXT.md, when someone looks up Addition, then an entry says an addition is a pack (or own extension) a client adds to its product, and that additions only add", () => {
  const entry = flat(glossaryEntry(read("CONTEXT.md"), "Addition"));
  assert.match(entry, /COS_ADDITIONS/, "the entry names COS_ADDITIONS");
  assert.match(entry, /\bproduct\b/i, "the entry relates an addition to the client's product");
  assert.match(
    entry,
    /only (add|widen)|never (remove|take)|cannot (remove|take)|no(thing| setting)[^.]{0,40}(remove|take)/i,
    "the entry says additions only add",
  );
});

test("Given CONTEXT.md, when someone looks up Bespoke, then an entry says a bespoke client has a product of its own in its own repository", () => {
  const entry = flat(glossaryEntry(read("CONTEXT.md"), "Bespoke"));
  assert.match(entry, /repositor/i, "the entry says the product is in the client's own repository");
  assert.match(entry, /product\.ts|\bmenu\b/, "the entry says its product.ts defines its menu");
});

test("Given CONTEXT.md's Product entry, when read after step 6, then it describes products as built, not 'until its step 2'", () => {
  const entry = flat(glossaryEntry(read("CONTEXT.md"), "Product", true));
  assert.doesNotMatch(
    entry,
    /until its step 2/i,
    "the entry no longer speaks of step 2 as to come",
  );
  assert.match(
    entry,
    /products\/<id>\/product\.ts|products\//,
    "the entry says where a product is defined",
  );
  assert.match(entry, /\bhost\b/i, "the entry says what is deployed is the host");
});

test("Given the guides, when the presets guide is renamed products, then docs/guides/products.md exists, presets.md is gone, and it covers a product's packs, menu, words, retired packs, additions and a bespoke copy", () => {
  assert.ok(existsSync(join(root, "docs/guides/products.md")), "docs/guides/products.md exists");
  assert.ok(!existsSync(join(root, "docs/guides/presets.md")), "docs/guides/presets.md is gone");
  const guide = read("docs/guides/products.md");
  assert.match(guide, /^title:\s*Products\b/m, "its front matter's title is Products");
  for (const [what, re] of [
    ["defineProduct", /defineProduct/],
    ["the menu", /\bmenu\b/],
    ["the words", /\bwords\b/],
    ["retired packs", /retired/],
    ["additions (COS_ADDITIONS)", /COS_ADDITIONS/],
    ["a bespoke copy (cos product copy)", /cos product copy/],
  ]) {
    assert.match(guide, re, `the products guide covers ${what}`);
  }
});

test("Given every doc a reader follows, when the guide is renamed, then no link still points at presets.md", () => {
  const files = [
    "CONTEXT.md",
    "README.md",
    "CONTRIBUTING.md",
    "AGENTS.md",
    "apps/marketing/SITE.md",
    ...markdownUnder("docs", (rel) => rel.startsWith("docs/stages") || rel.startsWith("docs/adr")),
    ...markdownUnder("skills"),
    ...readdirSync(join(root, "packs")).flatMap((p) => markdownUnder(`packs/${p}/docs`)),
  ].filter((f) => existsSync(join(root, f)));
  const stale = files.filter((f) => /(guides\/|\]\()presets\.md/.test(read(f)));
  assert.deepEqual(stale, [], `these still link presets.md: ${stale.join(", ")}`);
});

test("Given the guides, architecture, glossary and skills, when they name COS_PRESET, then only as the old setting, never as how a client picks its menu today", () => {
  const files = [
    "CONTEXT.md",
    "docs/architecture.md",
    ...markdownUnder("docs/guides"),
    ...markdownUnder("skills"),
  ];
  const OLD = /\bold\b|before|still read|\bwas\b|remov|until|legacy|no longer|renamed|retir|older/i;
  const current = [];
  for (const f of files) {
    for (const b of blocks(read(f))) {
      if (b.includes("COS_PRESET") && !OLD.test(b)) current.push(`${f}: ${flat(b).slice(0, 140)}`);
    }
  }
  assert.deepEqual(current, [], `COS_PRESET named as current in:\n${current.join("\n")}`);
});

test("Given docs/architecture.md's repository layout, when read after stage 81, then it lists hosts/ and no longer lists packages/presets", () => {
  const text = read("docs/architecture.md");
  assert.ok(/^hosts\/\s/m.test(text), "the layout lists hosts/ at the top level");
  assert.ok(!/^ {2}presets\/\s/m.test(text), "the layout no longer lists packages/presets");
});

test("Given the docs site, when generated after the rename, then it is current, has a Products guide page and no Presets page, and llms.txt links it", () => {
  execFileSync("node", ["apps/docs/scripts/generate.mjs", "--check"], { cwd: root, stdio: "pipe" });
  assert.ok(
    existsSync(join(root, "apps/docs/src/content/docs/guides/products.md")),
    "the generated guide page guides/products.md exists",
  );
  assert.ok(
    !existsSync(join(root, "apps/docs/src/content/docs/guides/presets.md")),
    "the generated guide page guides/presets.md is gone",
  );
  const llms = read("apps/docs/public/llms.txt");
  assert.ok(/\/guides\/products\//.test(llms), "llms.txt links the products guide");
  assert.ok(!/\/guides\/presets\//.test(llms), "llms.txt no longer links a presets guide");
});
