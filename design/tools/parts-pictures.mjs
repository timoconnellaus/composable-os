#!/usr/bin/env node
// Check 3 of the parts checks (stage 95, ADR 1210): each design variant's look against its code
// part's picture. The parts page draws the code part with the props the variant maps to (as check 2
// does), at 2x and at the variant's width, and photographs it; FigCraft draws the variant from
// design/library.figcraft (read only: a run with no --out) and its inspect.compare names the layers
// that differ (position, colour, content) and says whether the sizes match. The share of the
// picture that changed is measured here: the two pictures' difference, the pixels over CHANNEL,
// worn down by one pixel (ImageMagick's Erode Square:1, as design/tools/slot-parts.mjs does). A
// variant fails when more than TOLERANCE percent is left, or the sizes differ.
//
//   node design/tools/parts-pictures.mjs                  every variant
//   node design/tools/parts-pictures.mjs Button Badge     those parts
//   node design/tools/parts-pictures.mjs --known          fails on a failure design/parts-known.json does not list
//   node design/tools/parts-pictures.mjs --write-known
//   --numbers     also prints what every variant measured
//   --out <dir>   where the photographs go (default .scratch/parts-pictures, which git ignores)
//
// Why it is worn down: the two sides draw the same Inter (the words' widths match to the pixel,
// and static files on the page change nothing), but not the same way. FigCraft places a baseline
// where the line's metrics put it and Chrome rounds the font's ascent and descent first, so a line
// of words sits one device pixel higher or lower; and Chrome's ink is about a tenth heavier. Both
// are a pixel thick along the edges of the letters, which the wearing down removes; a part that
// moved, changed colour or changed its words is thicker than that and stays.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LIBRARY, ROOT, readCode } from "./parts-lib.mjs";
import { checkLinks } from "./parts-links.mjs";
import { boxOf, openHarness, propsFor, rest, textsOf } from "./parts-render.mjs";

const FIGCRAFT =
  process.env.FIGCRAFT_CLI ?? "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli";
const KNOWN = join(ROOT, "design/parts-known.json");
const TOLERANCE = 5; // percent of the picture, after the wearing down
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
    todo.push({ part, link, c, variant: v, plan, label, box: boxOf(library.nodes, variant.id, link.entry) });
  }
}

// The code's photographs.
const shots = join(OUT, "code");
rmSync(join(OUT, "failed"), { recursive: true, force: true });
mkdirSync(shots, { recursive: true });
mkdirSync(join(OUT, "failed"), { recursive: true });
mkdirSync(join(OUT, "design"), { recursive: true });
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
let empty = 0;
const measured = [];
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
  const kebab = t.link.entry.slot ?? t.c.name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  // The part's outer element, as check 2 finds it: a wrapper that draws no box (a provider) is not it.
  const target =
    (await harness.page.$(kebab.startsWith("[") ? kebab : '[data-slot="' + kebab + '"]')) ??
    // A wrapper that draws no box of its own (display: contents) is not the part: what it holds is.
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
  // A part that holds only what it is given (a row of actions) is drawn empty in the design and
  // has no height on the page: there is nothing to photograph, and nothing differs.
  const box = await target.boundingBox();
  if ((!box || !box.width || !box.height) && !(t.variant.node.width && t.variant.node.height)) {
    empty++;
    continue;
  }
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
      batch.flatMap((t) => [
        {
          command: "inspect.compare",
          params: { id: t.box, path: t.path, density: 2, tolerance: CHANNEL },
        },
        {
          command: "file.export",
          // Its own box, as the photograph is the element's: a shadow or an outside stroke is cut off.
          params: {
            ids: [t.box],
            path: designPath(t),
            scale: 2,
            format: "png",
            includeBoundingBox: true,
          },
        },
      ]),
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
    // Two steps a variant: the compare, then the design's own picture.
    if (r.step % 2) continue;
    const t = batch[r.step / 2];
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
      !(
        Math.abs(v.viewport.width - v.capture.cssWidth) <= SIZE_SLACK &&
        Math.abs(v.viewport.height - v.capture.cssHeight) <= SIZE_SLACK
      );
    const changed = sizeOff ? 100 : changedPercent(designPath(t), t.path);
    if (!sizeOff) measured.push(t.label + ": " + changed.toFixed(1) + "%");
    if (sizeOff || changed > TOLERANCE) {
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
        : changed.toFixed(1) + "% differs";
      const layers = (v.differences ?? [])
        .slice(0, 3)
        .map((d) => d.name + " (" + d.kind + ")")
        .join(", ");
      const name = t.label.replace(/[^A-Za-z0-9=,]+/g, "-");
      copyFileSync(t.path, join(OUT, "failed", name + ".png"));
      copyFileSync(designPath(t), join(OUT, "failed", name + ".design.png"));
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
// --numbers: what every variant measured, the ones that pass too.
if (args.includes("--numbers")) console.log(measured.sort().join("\n") + "\n");
for (const p of sorted) console.log(p);
console.log(
  "\n" +
    (passed + empty) +
    " variants match, " +
    (nothing ? nothing + " draw nothing of their own, " : "") +
    sorted.length +
    " fail (" +
    ((Date.now() - started) / 1000).toFixed(0) +
    "s). Photographs of the failures: " +
    join(OUT, "failed"),
);
process.exit(sorted.length ? 1 : 0);

function designPath(t) {
  return join(OUT, "design", "v" + t.variant.id + ".png");
}

/**
 * The share of the picture that differs by more than CHANNEL once worn down by a pixel. The
 * design's picture is laid on the page's white, as the photograph is.
 */
function changedPercent(design, photograph) {
  const out = execFileSync(
    "magick",
    [
      "(",
      design,
      "-background",
      "white",
      "-alpha",
      "remove",
      "-alpha",
      "off",
      ")",
      "(",
      photograph,
      "-alpha",
      "off",
      ")",
      "-compose",
      "difference",
      "-composite",
      "-colorspace",
      "Gray",
      "-threshold",
      ((CHANNEL / 255) * 100).toFixed(2) + "%",
      "-morphology",
      "Erode",
      "Square:1",
      "-format",
      "%[fx:mean*100]",
      "info:",
    ],
    { encoding: "utf8" },
  );
  return Number(out.trim());
}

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
