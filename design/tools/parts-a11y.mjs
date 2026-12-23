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
//
// The rules about a whole page (its title, language, landmarks and first heading) are off: a part
// is not a page. A finding that is meant is not one: a part's `meant` in
// design/parts.json says why, by axe's rule (`{"button-name": "…"}`), and the run counts it apart. A control drawn alone (a Checkbox, an icon Button) has no name here: the screen
// that places it gives one, so those are the first to be meant.
//
// What axe cannot see is not checked here: the order of focus, what a key does, what a screen
// reader says when something changes. Needs the install (Vite and Playwright's Chromium, from
// apps/screens); not part of pnpm lint, which has neither.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { openParts, ROOT, rest } from "./harness.mjs";

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const withNative = args.includes("--native");
const asJson = args.includes("--json");
const dark = args.includes("--dark");
const started = Date.now();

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
await harness.page.addScriptTag({ content: axeSource });

const findings = [];
let drawn = 0;
const failed = [];
for (const part of parts) {
  if (only.length && !only.includes(part.name)) continue;
  if (part.native && !withNative) continue;
  for (const variant of part.variants) {
    const label = part.name + labelOf(variant.values);
    const result = await harness
      .render({
        ...variant,
        ref: part.ref,
        name: part.name,
        props: variant.props ?? {},
        native: part.native === true,
        alone: part.alone,
      })
      .catch((error) => ({ ok: false, error: String(error) }));
    if (!result.ok) {
      failed.push(`${label}: ${String(result.error).split("\n")[0]}`);
      continue;
    }
    await rest(harness.page);
    if (dark) await harness.page.evaluate(() => document.documentElement.classList.add("dark"));
    drawn++;
    const violations = await harness.page.evaluate(
      async ({ tags, off }) => {
        const results = await window.axe.run(document, {
          runOnly: { type: "tag", values: tags },
          rules: Object.fromEntries(off.map((id) => [id, { enabled: false }])),
          resultTypes: ["violations"],
        });
        return results.violations.map((x) => ({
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
    for (const x of violations)
      for (const n of x.nodes)
        findings.push({
          part: part.name,
          file: part.ref.split("#")[0],
          label,
          rule: x.id,
          impact: x.impact,
          help: x.help,
          ...n,
        });
  }
}
await harness.close();

const line = (f) => `${f.label}: ${f.rule} (${f.impact}): ${f.summary || f.help}: ${f.html}`;
const open = findings.filter((f) => !meantBy.get(f.part)?.[f.rule]);
const meant = findings.length - open.length;
const seconds = ((Date.now() - started) / 1000).toFixed(0);
if (asJson) console.log(JSON.stringify(open, null, 2));
else {
  for (const text of [...new Set(open.map(line))].sort()) console.log(text);
  for (const text of failed) console.log(`not drawn: ${text}`);
  console.log(
    `\n${drawn} variants drawn, ${failed.length} not drawn, ${open.length} findings in ${
      new Set(open.map((f) => f.part)).size
    } parts${meant ? `, ${meant} meant (design/parts.json)` : ""} (${seconds}s)`,
  );
}
process.exit(open.length || failed.length ? 1 : 0);

function labelOf(values) {
  const shown = Object.entries(values).filter(([, v]) => v !== "default" && v !== "false");
  return shown.length ? ` ${shown.map(([k, v]) => `${k}=${v}`).join(", ")}` : "";
}
