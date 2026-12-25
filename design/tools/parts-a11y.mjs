#!/usr/bin/env node
// The parts' accessibility check (U23, WCAG 2.2 AA): each shared part in design/parts.json, drawn on
// the parts page (apps/screens/parts.html) in each of its variants and read by axe-core: contrast,
// names, roles and ARIA that is wrong for its element. A finding names the part, the rule and the element.
//
//   node design/tools/parts-a11y.mjs               every web part's findings, one line each
//   node design/tools/parts-a11y.mjs Button Badge  those parts only
//   --native    the phone parts too (through react-native-web: a guide, not a device's reading)
//   --dark      in the dark theme
//   --json      the findings as JSON, for a report
//   --check     every part, the phone's too, in light, and the web's in dark, against
//               design/known-faults.json: a new finding fails, an old one does not (CI runs this)
//   --update    the same, and takes fixed findings off the list (known-faults.mjs says how)
//
// The rules about a whole page (its title, language, landmarks and first heading) are off: a part
// is not a page. A finding that is meant is not one: a part's `meant` in
// design/parts.json says why, by axe's rule (`{"button-name": "…"}`), and the run counts it apart. A control drawn alone (a Checkbox, an icon Button) has no name here: the screen
// that places it gives one, so those are the first to be meant.
//
// What axe cannot see is not checked here: the order of focus, what a key does, what a screen
// reader says when something changes. Needs the install (Vite and Playwright's Chromium, from
// apps/screens); not part of pnpm lint, which has neither: CI's "Screens" job runs --check.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { openParts, ROOT, rest } from "./harness.mjs";
import { compare, count, lowered, readKnown, total, writeKnown } from "./known-faults.mjs";

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const update = args.includes("--update");
const checking = update || args.includes("--check");
const withNative = checking || args.includes("--native");
const asJson = args.includes("--json");
const dark = args.includes("--dark");
const started = Date.now();
if (checking && only.length) {
  console.error("--check and --update read every part: name none");
  process.exit(1);
}

// A part is not a page: these judge the document around it.
const PAGE_RULES = [
  "bypass",
  "document-title",
  "html-has-lang",
  "html-lang-valid",
  "landmark-one-main",
  "page-has-heading-one",
  "region",
];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const require = createRequire(join(ROOT, "apps/screens/package.json"));
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const { parts } = JSON.parse(readFileSync(join(ROOT, "design/parts.json"), "utf8"));
const meantBy = new Map(parts.map((part) => [part.name, part.meant ?? {}]));

const harness = await openParts({
  warm: [...new Set(parts.map((part) => part.ref.split("#")[0]))],
});

/** What axe finds wrong with the part as it is drawn now. */
const violations = (page) =>
  page.evaluate(
    async ({ tags, off }) => {
      const results = await window.axe.run(document, {
        runOnly: { type: "tag", values: tags },
        rules: Object.fromEntries(off.map((id) => [id, { enabled: false }])),
        resultTypes: ["violations", "incomplete"],
      });
      // Text the very colour of what is behind it axe leaves undecided: nobody can read it.
      const unseen = results.incomplete
        .filter((x) => x.id === "color-contrast")
        .map((x) => ({
          ...x,
          nodes: x.nodes.filter((n) => n.any[0]?.data?.messageKey === "equalRatio"),
        }));
      return [...results.violations, ...unseen].map((x) => ({
        id: x.id,
        impact: x.impact,
        help: x.help,
        nodes: x.nodes.map((n) => ({
          target: n.target.join(" "),
          html: n.html.slice(0, 160),
          summary: (n.any[0]?.message ?? n.all[0]?.message ?? n.none[0]?.message ?? "").slice(
            0,
            200,
          ),
        })),
      }));
    },
    { tags: TAGS, off: PAGE_RULES },
  );

const findings = [];
let drawn = 0;
const failed = [];
/** One part's variants, drawn one after another on one page. */
async function readPart(part, { page, render }) {
  for (const variant of part.variants) {
    const label = part.name + labelOf(variant.values);
    const result = await render({
      ...variant,
      ref: part.ref,
      name: part.name,
      props: variant.props ?? {},
      native: part.native === true,
      alone: part.alone,
    }).catch((error) => ({ ok: false, error: String(error) }));
    if (!result.ok) {
      failed.push(`${label}: ${String(result.error).split("\n")[0]}`);
      continue;
    }
    await rest(page);
    drawn++;
    // The page keeps the last theme read. A phone part's is set as its page loads: light alone.
    const themes = checking
      ? part.native
        ? ["light"]
        : ["light", "dark"]
      : [dark ? "dark" : "light"];
    for (const theme of themes) {
      await page.evaluate(
        (on) => document.documentElement.classList.toggle("dark", on),
        theme === "dark",
      );
      for (const x of await violations(page))
        for (const n of x.nodes)
          findings.push({
            part: part.name,
            file: part.ref.split("#")[0],
            label,
            theme,
            rule: x.id,
            impact: x.impact,
            help: x.help,
            ...n,
          });
    }
  }
}
const queue = parts.filter(
  (part) => (!only.length || only.includes(part.name)) && (!part.native || withNative),
);
await Promise.all(
  Array.from({ length: Math.min(4, availableParallelism(), queue.length) }, async (_, i) => {
    const on = i ? await harness.another() : harness;
    await on.page.addScriptTag({ content: axeSource });
    for (let part = queue.shift(); part; part = queue.shift()) await readPart(part, on);
  }),
);
await harness.close();

const line = (f) => `${f.label}: ${f.rule} (${f.impact}): ${f.summary || f.help}: ${f.html}`;
const open = findings.filter((f) => !meantBy.get(f.part)?.[f.rule]);
const meant = findings.length - open.length;
const seconds = ((Date.now() - started) / 1000).toFixed(0);
if (checking) checkList();
else if (asJson) console.log(JSON.stringify(open, null, 2));
else {
  for (const text of [...new Set(open.map(line))].sort()) console.log(text);
  for (const text of failed) console.log(`not drawn: ${text}`);
  console.log(
    `\n${drawn} variants drawn, ${failed.length} not drawn, ${open.length} findings in ${
      new Set(open.map((f) => f.part)).size
    } parts${meant ? `, ${meant} meant (design/parts.json)` : ""} (${seconds}s)`,
  );
}
if (!checking) process.exit(open.length || failed.length ? 1 : 0);

/** The findings against the list of known ones: a part's are counted over all its variants. */
function checkList() {
  const known = readKnown();
  const drawnParts = new Set(parts.map((part) => part.name));
  const problems = failed.map((text) => `not drawn: ${text}`);
  const totals = [];
  for (const theme of ["light", "dark"]) {
    const what = `parts, ${theme}`;
    const here = open.filter((f) => f.theme === theme);
    const found = count(
      [...drawnParts].map((where) => ({
        where,
        findings: here.filter((f) => f.part === where).map((f) => ({ fault: f.rule })),
      })),
    );
    if (update && !failed.length)
      known[what] = known[what] ? lowered(found, known[what], drawnParts) : found;
    const { more, fewer } = compare(found, known[what] ?? {});
    for (const { where, fault, now, was } of more) {
      problems.push(`${where}, ${theme}: ${fault}: ${now} findings, ${was} known before:`);
      for (const text of new Set(
        here.filter((f) => f.part === where && f.rule === fault).map(line),
      ))
        problems.push(`  ${text}`);
    }
    for (const { where, fault, now, was } of fewer)
      problems.push(
        `Fixed: ${where}, ${theme}: ${fault}: ${now} findings, ${was} on the list. Run node design/tools/parts-a11y.mjs --update, so it cannot come back`,
      );
    totals.push(`${theme} ${total(known[what])}`);
  }
  if (update && !failed.length) writeKnown(known);
  for (const text of problems) console.error(text);
  console.log(
    `${drawn} variants of ${drawnParts.size} parts read (${seconds}s); known findings still to fix: ${totals.join("; ")}`,
  );
  if (problems.length) process.exitCode = 1;
}

function labelOf(values) {
  const shown = Object.entries(values).filter(([, v]) => v !== "default" && v !== "false");
  return shown.length ? ` ${shown.map(([k, v]) => `${k}=${v}`).join(", ")}` : "";
}
