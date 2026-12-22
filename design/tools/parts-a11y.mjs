#!/usr/bin/env node
// The parts' accessibility check (U23, WCAG 2.2 AA): each design variant's code part, drawn on the
// parts page (apps/screens/parts.html) with the props its variant maps to, as check 2 draws it
// (design/tools/parts-styles.mjs), and read by axe-core: contrast, names, roles and ARIA that is
// wrong for its element. A finding names the part, the rule and the element.
//
//   node design/tools/parts-a11y.mjs               every web part's findings, one line each
//   node design/tools/parts-a11y.mjs Button Badge  those parts only
//   --native    the phone parts too (through react-native-web: a guide, not a device's reading)
//   --dark      in the dark theme
//   --json      the findings as JSON, for a report
//
// The rules about a whole page (its title, language, landmarks and first heading) are off: a part
// is not a page. A finding that is meant is not one: a part's `intended` in
// design/parts-checks.json says why, by axe's rule (`{"a11y": {"button-name": "…"}}`), and the run
// counts it apart. A control drawn alone (a Checkbox, an icon Button) has no name here: the screen
// that places it gives one, so those are the first to be meant.
//
// What axe cannot see is not checked here: the order of focus, what a key does, what a screen
// reader says when something changes. Needs the install (Vite and Playwright's Chromium, from
// apps/screens); not part of pnpm lint, which has neither.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { ROOT, readCode } from "./parts-lib.mjs";
import { checkLinks } from "./parts-links.mjs";
import { openHarness, propsFor, rest, textsOf } from "./parts-render.mjs";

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

const { library, links, linked } = checkLinks();
const code = readCode(linked.map((l) => l.link.ref).filter((r) => r && r !== "design-only"));

const harness = await openHarness({
  warm: [
    ...new Set(
      linked
        .map((l) => l.link.ref)
        .filter((r) => r?.includes("/"))
        .map((r) => r.split("#")[0]),
    ),
  ],
});
await harness.page.addScriptTag({ content: axeSource });

const findings = [];
let drawn = 0;
let skipped = 0;
for (const { part, link } of linked) {
  if (only.length && !only.includes(part.name)) continue;
  if (!link.ref || link.ref === "design-only" || link.ref.startsWith("npm:")) continue;
  const native = part.platform === "native";
  if (native && !withNative) continue;
  const c = code.component(link.ref);
  if (!c.ok) continue;
  for (const variant of part.variants) {
    const label = part.name + labelOf(variant.values);
    const v = {
      ...variant,
      node: library.nodes[variant.id],
      texts: textsOf(library.nodes, variant.id),
    };
    const plan = propsFor(part, link, links, v, c);
    if (plan.why) {
      skipped++;
      continue;
    }
    const result = await harness
      .render({
        ref: link.ref,
        name: part.name,
        props: plan.props,
        children: plan.children,
        values: variant.values,
        texts: v.texts,
        width: plan.width,
        viewport: plan.viewport,
        native,
        alone: plan.alone,
      })
      .catch((error) => ({ ok: false, error: String(error) }));
    if (!result.ok) {
      skipped++;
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
          file: link.ref.split("#")[0],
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
const open = findings.filter((f) => !links.parts?.[f.part]?.intended?.a11y?.[f.rule]);
const meant = findings.length - open.length;
const seconds = ((Date.now() - started) / 1000).toFixed(0);
if (asJson) console.log(JSON.stringify(open, null, 2));
else {
  for (const text of [...new Set(open.map(line))].sort()) console.log(text);
  console.log(
    `\n${drawn} variants drawn, ${skipped} not drawn, ${open.length} findings in ${
      new Set(open.map((f) => f.part)).size
    } parts${meant ? `, ${meant} meant (design/parts-checks.json)` : ""} (${seconds}s)`,
  );
}
process.exit(open.length ? 1 : 0);

function labelOf(values) {
  const shown = Object.entries(values).filter(([, v]) => v !== "default" && v !== "false");
  return shown.length ? ` ${shown.map(([k, v]) => `${k}=${v}`).join(", ")}` : "";
}
