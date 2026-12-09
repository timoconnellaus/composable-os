#!/usr/bin/env node
// Check 3 of the parts checks (stage 95, ADR 1210): each design variant's look against its code
// part's picture. The parts page draws the code part with the props the variant maps to (as check 2
// does), at 2x and at the variant's width, and photographs it; FigCraft's inspect.compare then
// compares the photograph with the variant in design/library.figcraft (read only: a run with no
// --out) and names the layers that differ (position, colour, content) and the share of the picture
// that changed. A variant fails when more than TOLERANCE percent changed, or the sizes differ.
//
//   node design/tools/parts-pictures.mjs                  every variant
//   node design/tools/parts-pictures.mjs Button Badge     those parts
//   node design/tools/parts-pictures.mjs --known          fails on a failure design/parts-known.json does not list
//   node design/tools/parts-pictures.mjs --write-known
//   --out <dir>   where the photographs go (default .scratch/parts-pictures, which git ignores)
//
// The fonts: FigCraft draws Inter 4.001 (Google Fonts' static files); the page draws
// @fontsource-variable/inter. Their edges differ by a shade; the check runs in the stage and gates
// later (stage 95, step 9), once both draw from one font file.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LIBRARY, ROOT, readCode } from "./parts-lib.mjs";
import { checkLinks } from "./parts-links.mjs";
import { openHarness, propsFor, rest, textsOf } from "./parts-render.mjs";

const FIGCRAFT =
  process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const KNOWN = join(ROOT, "design/parts-known.json");
const TOLERANCE = 1; // percent of the picture
// How far the code's size may be from the design's, in pixels each way: the design rounds each
// run of words up to a whole pixel and a browser does not, so a row of words can be a pixel or
// two narrower. Past this the sizes differ; within it the picture is judged by what changed.
const SIZE_SLACK = 2;
const CHANNEL = 24; // out of 255: inspect.compare's own default
const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const OUT = outAt >= 0 ? args[outAt + 1] : join(ROOT, ".scratch/parts-pictures");
const only = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--out");
const started = Date.now();

const { library, links, linked } = checkLinks();
const code = readCode(linked.map((l) => l.link.ref).filter((r) => r && r !== "design-only"));

const todo = [];
const problems = [];
let nothing = 0;
for (const { part, link } of linked) {
  if (only.length && !only.includes(part.name)) continue;
  if (!link.ref || link.ref === "design-only" || link.ref.startsWith("npm:")) continue;
  const c = code.component(link.ref);
  if (!c.ok) continue;
  for (const variant of part.variants) {
    const v = {
      ...variant,
      node: library.nodes[variant.id],
      texts: textsOf(library.nodes, variant.id),
    };
    // A part that is only its slots (BarChart) draws nothing until they are filled: there is no
    // picture to take or to compare. Check 2 still measures it.
    if (!(v.node?.width > 0 && v.node?.height > 0)) {
      nothing++;
      continue;
    }
    const plan = propsFor(part, link, links, v, c);
    const label = part.name + labelOf(variant.values);
    if (plan.why) {
      problems.push(label + ": not drawn: " + plan.why);
      continue;
    }
    todo.push({ part, link, c, variant: v, plan, label });
  }
}

// The code's photographs.
const shots = join(OUT, "code");
rmSync(join(OUT, "failed"), { recursive: true, force: true });
mkdirSync(shots, { recursive: true });
mkdirSync(join(OUT, "failed"), { recursive: true });
const harness = await openHarness({
  scale: 2,
  warm: [
    ...new Set(
      linked
        .map((l) => l.link.ref)
        .filter((r) => r?.includes("/"))
        .map((r) => r.split("#")[0]),
    ),
  ],
});
const taken = [];
for (const t of todo) {
  const result = await harness
    .render({
      ref: t.link.ref,
      name: t.part.name,
      props: t.plan.props,
      children: t.plan.children,
      values: t.variant.values,
      texts: t.variant.texts,
      width: t.plan.width,
      viewport: t.plan.viewport,
      native: t.part.platform === "native",
      alone: t.plan.alone,
    })
    .catch((error) => ({ ok: false, error: String(error) }));
  if (!result.ok) {
    problems.push(t.label + ": not drawn: " + shortError(result.error));
    continue;
  }
  const kebab = t.c.name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  // The part's outer element, as check 2 finds it: a wrapper that draws no box (a provider) is not it.
  const target =
    (await harness.page.$('[data-slot="' + kebab + '"]')) ??
    (
      await harness.page.evaluateHandle(() => {
        let el = document.getElementById("frame")?.firstElementChild ?? null;
        while (el && getComputedStyle(el).display === "contents" && el.firstElementChild)
          el = el.firstElementChild;
        return el;
      })
    ).asElement();
  if (!target) {
    problems.push(t.label + ": not drawn: nothing on the page");
    continue;
  }
  if (t.plan.pseudo !== "focus") await rest(harness.page);
  try {
    if (t.plan.pseudo === "hover") await target.hover({ force: true, timeout: 2000 });
    if (t.plan.pseudo === "focus") await target.evaluate((e) => e.focus({ focusVisible: true }));
  } catch {
    // A part off the page or hidden cannot be pointed at; it is photographed at rest.
  }
  const path = join(shots, "v" + t.variant.id + ".png");
  try {
    await target.screenshot({ path, animations: "disabled", caret: "hide", timeout: 5000 });
    taken.push({ ...t, path });
  } catch (error) {
    problems.push(t.label + ": not drawn: " + shortError(error.message));
  }
}
await harness.close();

// FigCraft compares each photograph with its variant, a hundred to a run.
let passed = 0;
for (let i = 0; i < taken.length; i += 100) {
  const batch = taken.slice(i, i + 100);
  const script = join(OUT, "compare.json");
  writeFileSync(
    script,
    JSON.stringify(
      batch.map((t) => ({
        command: "inspect.compare",
        params: { id: t.variant.id, path: t.path, density: 2, tolerance: CHANNEL },
      })),
    ),
  );
  const out = execFileSync(FIGCRAFT, ["run", "--in", LIBRARY, script], {
    maxBuffer: 1 << 28,
  }).toString();
  const results = out
    .split("\n")
    .filter((l) => l.startsWith("{"))
    .map((l) => JSON.parse(l));
  for (const r of results) {
    const t = batch[r.step];
    if (!t) continue;
    if (!r.ok) {
      problems.push(
        t.label + ": FigCraft could not compare it: " + shortError(JSON.stringify(r.error ?? r)),
      );
      continue;
    }
    const v = r.result;
    const sizeOff =
      v.capture &&
      v.capture.sameSize === false &&
      (Math.abs(v.viewport.width - v.capture.cssWidth) > SIZE_SLACK ||
        Math.abs(v.viewport.height - v.capture.cssHeight) > SIZE_SLACK);
    if (sizeOff || v.changedPercent > TOLERANCE) {
      const what = sizeOff
        ? "size " +
          v.viewport.width +
          "×" +
          v.viewport.height +
          " in design, " +
          v.capture.cssWidth +
          "×" +
          v.capture.cssHeight +
          " in code"
        : v.changedPercent.toFixed(1) + "% differs";
      const layers = (v.differences ?? [])
        .slice(0, 3)
        .map((d) => d.name + " (" + d.kind + ")")
        .join(", ");
      copyFileSync(t.path, join(OUT, "failed", t.label.replace(/[^A-Za-z0-9=,]+/g, "-") + ".png"));
      problems.push(t.label + ": " + what + (layers ? "; " + layers : ""));
    } else passed++;
  }
}

const sorted = [...new Set(problems)].sort();
if (args.includes("--write-known")) {
  const known = JSON.parse(readFileSync(KNOWN, "utf8"));
  known.pictures = [...new Set(sorted.map(withoutNumbers))];
  writeFileSync(KNOWN, JSON.stringify(known, null, 2) + "\n");
  console.log(known.pictures.length + " known failures written to design/parts-known.json");
  process.exit(0);
}
if (args.includes("--known")) {
  const known = new Set(JSON.parse(readFileSync(KNOWN, "utf8")).pictures ?? []);
  const fresh = sorted.filter((p) => !known.has(withoutNumbers(p)));
  if (fresh.length)
    console.error("New picture failures:\n" + fresh.map((p) => "  " + p).join("\n"));
  process.exit(fresh.length ? 1 : 0);
}
for (const p of sorted) console.log(p);
console.log(
  "\n" +
    passed +
    " variants match, " +
    (nothing ? nothing + " draw nothing of their own, " : "") +
    sorted.length +
    " fail (" +
    ((Date.now() - started) / 1000).toFixed(0) +
    "s). Photographs of the failures: " +
    join(OUT, "failed"),
);
process.exit(sorted.length ? 1 : 0);

// What is known is the variant and that it fails, not by how much: that moves a little each run.
function withoutNumbers(p) {
  return p.replace(/: (size .*|[\d.]+% differs.*)$/, ": differs");
}

function labelOf(values) {
  const shown = Object.entries(values).filter(([, v]) => v !== "default" && v !== "false");
  return shown.length ? " " + shown.map(([k, v]) => k + "=" + v).join(", ") : "";
}

/** An error as one short line: no stack, no address of the page. */
function shortError(error) {
  return String(error ?? "")
    .split("\n")[0]
    .replace(/https?:\/\/localhost:\d+\/(@fs)?/g, "")
    .replaceAll(ROOT + "/", "")
    .slice(0, 200);
}
