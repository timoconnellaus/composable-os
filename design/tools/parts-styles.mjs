#!/usr/bin/env node
// Check 2 of the parts checks (stage 95, ADR 1210): each design variant's look against its code
// part as drawn. Each linked part is drawn on the parts page (apps/screens/parts.html) with the
// props its variant maps to (design/tools/parts-links.mjs), in Chromium (a native part through
// react-native-web), and its outer element and first words are measured: fill, stroke, corners,
// padding, gap, the fixed width and height, and the font's family, size, weight and line height.
// A value the design binds to a variable is compared with that variable in packages/ui's theme
// (by its name); any other by value. The look is the library's default: Composable OS, light.
//
//   node design/tools/parts-styles.mjs              every difference, one line each
//   node design/tools/parts-styles.mjs Button Badge  those parts only
//   node design/tools/parts-styles.mjs --known      fails on a difference design/parts-known.json does not list
//   node design/tools/parts-styles.mjs --write-known
//
// Prints "Button size=sm: padding 8 12 in design, 6 12 in code". Needs the install (Vite and
// Playwright's Chromium, from apps/screens); not part of pnpm lint, which has neither.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readCode } from "./parts-lib.mjs";
import { checkLinks } from "./parts-links.mjs";
import {
  codeLook,
  cssTokens,
  designLook,
  openHarness,
  propsFor,
  boxOf,
  rest,
  textsOf,
} from "./parts-render.mjs";

const KNOWN = join(ROOT, "design/parts-known.json");
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const started = Date.now();

const { library, links, linked } = checkLinks();
const code = readCode(linked.map((l) => l.link.ref).filter((r) => r && r !== "design-only"));
const problems = [];
const say = (text) => problems.push(text);

// The theme's colours: each library variable packages/ui's CSS defines, and whether they agree.
const themeNames = Object.values(library.varById)
  .filter((v) => v.resolvedType === "color" && !v.name.includes("/"))
  .map((v) => v.name);

const harness = await openHarness({
  warm: [
    ...new Set(
      linked
        .map((l) => l.link.ref)
        .filter((r) => r && r.includes("/"))
        .map((r) => r.split("#")[0]),
    ),
  ],
});
const tokens = await cssTokens(harness.page, themeNames);
const themeCollection = library.doc.variables.collections.find((c) => c.name === "Theme")?.id;
for (const v of Object.values(library.varById)) {
  if (v.resolvedType !== "color" || v.name.includes("/") || v.collection !== themeCollection)
    continue;
  // A role at an opacity (muted-50) is the role, see-through: the code writes it bg-muted/50.
  if (Object.values(v.values).some((x) => x.type === "colorAlpha")) continue;
  const c = library.resolveVar(v.id, {});
  const design = c && typeof c === "object" ? hexOf(c) : null;
  if (!design || (design.endsWith("00") && design.length === 9)) continue; // nothing to draw
  if (!tokens[v.name])
    say("theme " + v.name + ": in the design (" + design + "), not in packages/ui's theme");
  else if (!same(design, tokens[v.name]))
    say("theme " + v.name + ": " + design + " in design, " + tokens[v.name] + " in code");
}

let drawn = 0;
let skipped = 0;
for (const { part, link } of linked) {
  if (only.length && !only.includes(part.name)) continue;
  if (!link.ref || link.ref === "design-only" || link.ref.startsWith("npm:")) continue;
  const c = code.component(link.ref);
  if (!c.ok) continue;
  const native = part.platform === "native";
  for (const variant of part.variants) {
    const label = part.name + labelOf(variant.values);
    const v = {
      ...variant,
      node: library.nodes[variant.id],
      texts: textsOf(library.nodes, variant.id),
    };
    const plan = propsFor(part, link, links, v, c);
    if (plan.why) {
      say(label + ": not drawn: " + plan.why);
      skipped++;
      continue;
    }
    const design = designLook(library, boxOf(library.nodes, variant.id, link.entry), {});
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
      say(label + ": not drawn: " + shortError(result.error));
      skipped++;
      continue;
    }
    if (plan.pseudo !== "focus") await rest(harness.page);
    if (plan.pseudo) await pseudo(harness.page, c.name, plan.pseudo);
    const look = await codeLook(harness.page, c.name, {
      wordsInOrder: link.entry.words === "in order",
      slot: link.entry.slot,
    });
    if (!look) {
      say(label + ": not drawn: nothing on the page");
      skipped++;
      continue;
    }
    drawn++;
    for (const d of compare(design, look, native)) say(label + ": " + d);
  }
}
await harness.close();

const sorted = [...new Set(problems)].sort();
const seconds = ((Date.now() - started) / 1000).toFixed(0);
if (args.includes("--write-known")) {
  const known = JSON.parse(readFileSync(KNOWN, "utf8"));
  known.styles = sorted;
  writeFileSync(KNOWN, JSON.stringify(known, null, 2) + "\n");
  console.log(sorted.length + " known differences written to design/parts-known.json");
  process.exit(0);
}
if (args.includes("--known")) {
  const known = new Set(JSON.parse(readFileSync(KNOWN, "utf8")).styles ?? []);
  const fresh = sorted.filter((p) => !known.has(p));
  const gone = [...known].filter(
    (p) => !sorted.includes(p) && (!only.length || only.some((o) => p.startsWith(o))),
  );
  if (fresh.length) console.error("New differences:\n" + fresh.map((p) => "  " + p).join("\n"));
  if (gone.length)
    console.error(
      "Fixed, so take them out of design/parts-known.json (--write-known):\n" +
        gone.map((p) => "  " + p).join("\n"),
    );
  process.exit(fresh.length || gone.length ? 1 : 0);
}
for (const p of sorted) console.log(p);
console.log(
  "\n" +
    drawn +
    " variants drawn, " +
    skipped +
    " not drawn, " +
    sorted.length +
    " differences (" +
    seconds +
    "s)",
);
process.exit(sorted.length ? 1 : 0);

function labelOf(values) {
  const shown = Object.entries(values).filter(([, v]) => v !== "default" && v !== "false");
  return shown.length ? " " + shown.map(([k, v]) => k + "=" + v).join(", ") : "";
}

async function pseudo(page, name, state) {
  const kebab = name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  const el = (await page.$('[data-slot="' + kebab + '"]')) ?? (await page.$("#frame > *"));
  if (!el) return;
  try {
    if (state === "hover") await el.hover({ force: true, timeout: 2000 });
    if (state === "focus") await el.evaluate((e) => e.focus({ focusVisible: true }));
  } catch {
    // A part off the page or hidden cannot be pointed at; it is measured at rest.
  }
}

function hexOf(c) {
  const to = (x) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, "0");
  return "#" + to(c.r) + to(c.g) + to(c.b) + ((c.a ?? 1) < 0.999 ? to(c.a) : "");
}

function same(a, b) {
  // Fully see-through is no colour at all.
  const clear = (h) => !h || (h.length === 9 && h.endsWith("00"));
  if (clear(a) || clear(b)) return clear(a) && clear(b);
  const parse = (h) =>
    [1, 3, 5, 7].map((i) => (h.length > i ? Number.parseInt(h.slice(i, i + 2), 16) : 255));
  const [x, y] = [parse(a), parse(b)];
  return x.every((v, i) => Math.abs(v - y[i]) <= 2);
}

function num(a, b) {
  return Math.abs(a - b) < 0.5;
}
function nums(a) {
  return a.map((x) => Math.round(x * 10) / 10).join(" ");
}

function colour(kind, d, codeValue, native) {
  // A variable the design binds is compared with that variable in the code's theme, by name.
  const expected = d.token && !native && tokens[d.token] ? tokens[d.token] : d.value;
  if (same(expected, codeValue)) return null;
  const named = Object.entries(tokens)
    .filter(([, v]) => same(v, codeValue))
    .map(([k]) => k);
  const designSide = d.token
    ? d.token + (d.value ? " (" + d.value + ")" : "")
    : (d.value ?? "none");
  const codeSide =
    (codeValue ?? "none") +
    (named.length && !native ? " (" + named.slice(0, 2).join(", ") + ")" : "");
  return kind + " " + designSide + " in design, " + codeSide + " in code";
}

function compare(d, measured, native) {
  let c = measured;
  const out = [];
  const add = (x) => x && out.push(x);
  add(colour("fill", d.fill, c.fill, native));
  // A stroke outside the box is the code's ring, where the code draws no border.
  if (d.stroke?.align === "outside" && !c.border.some((w) => w > 0) && c.outerRing) {
    const w = c.outerRing.width;
    c = { ...c, border: [w, w, w, w], borderColor: c.outerRing.color };
  }
  if (d.stroke) {
    const sides = c.border.filter((w) => w > 0);
    if (!sides.length)
      out.push(
        "stroke " +
          d.stroke.weight +
          " " +
          (d.stroke.token ?? d.stroke.value) +
          " in design, none in code",
      );
    else {
      // Sides drawn one by one hold their own widths: FigCraft draws those, not the weight.
      const weight = d.stroke.sides?.some((w) => w > 0)
        ? Math.max(...d.stroke.sides)
        : d.stroke.weight;
      if (!sides.every((w) => num(w, weight)))
        out.push("stroke width " + weight + " in design, " + nums(c.border) + " in code");
      add(colour("stroke", d.stroke, c.borderColor, native));
    }
  } else if (c.border.some((w) => w > 0) && c.borderColor)
    out.push("stroke none in design, " + nums(c.border) + " " + c.borderColor + " in code");
  if (d.radius) {
    const pill = (r) => r >= Math.min(c.rect.width, c.rect.height) / 2 - 0.5;
    const ok = d.radius.value.every(
      (r, i) => num(r, c.radius[i]) || (pill(r) && pill(c.radius[i])),
    );
    if (!ok)
      out.push(
        "radius " +
          nums(d.radius.value) +
          (d.radius.token ? " (" + d.radius.token + ")" : "") +
          " in design, " +
          nums(c.radius) +
          " in code",
      );
  } else if (c.radius.some((r) => r > 0.5))
    out.push("radius 0 in design, " + nums(c.radius) + " in code");
  if (d.padding && !d.padding.value.every((p, i) => num(p, c.padding[i])))
    out.push("padding " + nums(d.padding.value) + " in design, " + nums(c.padding) + " in code");
  if (d.gap) {
    const codeGap = d.gap.axis === "horizontal" ? c.columnGap : c.rowGap;
    if (!num(d.gap.value, codeGap))
      out.push(
        "gap " +
          d.gap.value +
          (d.gap.token ? " (" + d.gap.token + ")" : "") +
          " in design, " +
          codeGap +
          " in code",
      );
  }
  if (d.width !== undefined && !num(d.width, c.rect.width))
    out.push("width " + d.width + " in design, " + Math.round(c.rect.width * 10) / 10 + " in code");
  if (d.height !== undefined && !num(d.height, c.rect.height))
    out.push(
      "height " + d.height + " in design, " + Math.round(c.rect.height * 10) / 10 + " in code",
    );
  if (d.text && c.text) {
    const fam = (f) => (f ?? "").replace(/ Variable$/, "");
    if (fam(d.text.family) !== fam(c.text.family))
      out.push("font " + d.text.family + " in design, " + c.text.family + " in code");
    if (!num(d.text.size, c.text.size))
      out.push("font size " + d.text.size + " in design, " + c.text.size + " in code");
    if (d.text.weight !== c.text.weight)
      out.push("font weight " + d.text.weight + " in design, " + c.text.weight + " in code");
    if (d.text.lineHeight && c.text.lineHeight && !num(d.text.lineHeight, c.text.lineHeight))
      out.push(
        "line height " + d.text.lineHeight + " in design, " + c.text.lineHeight + " in code",
      );
    if (d.text.color) add(colour("text colour", d.text.color, c.text.color, native));
  } else if (d.text && !c.text)
    out.push('words "' + d.text.characters + '" in design, none in code');
  return out;
}

/** An error as one short line: no stack, no address of the page. */
function shortError(error) {
  return String(error ?? "")
    .split("\n")[0]
    .replace(/https?:\/\/localhost:\d+\/(@fs)?/g, "")
    .replaceAll(ROOT + "/", "")
    .slice(0, 200);
}
