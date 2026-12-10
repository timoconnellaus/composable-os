#!/usr/bin/env node
// Fails when text is too faint to read against what it sits on (WCAG 2.1 AA, docs/ui-rules.md):
// below 4.5 to 1 for body text, or 3 to 1 for large text (18 px and up, or bold at 14 px and up).
// A theme that passes in light can fail in dark, and the reverse, so every screen is read in the
// mode it is drawn in: a "… · dark" frame is set to Theme Dark, and the colours are read there.
//
// The route: FigCraft's `inspect.contrast` on each text a person sees, which resolves the text's
// colour and the nearest solid colour behind it through the frame's variable modes, as drawn, and
// composites opacity. Where what is behind is see-through (a tinted chip, `F5F3EF` at 50%),
// FigCraft declines, and the colour behind is worked out here: the fills of the layers the text
// sits in, read through FigCraft in the same modes, laid over each other from the nearest solid
// one down. A text over a picture, a gradient or a blend is not judged, and is counted, not
// failed. It needs FigCraft, so it runs from design/check.mjs, not `pnpm lint`:
//   node design/tools/contrast.mjs [file ...]   (default: the library and each product's file)
//
// Not judged, as WCAG does not ask it of them: the words of a control that cannot be used (a part
// with `disabled` or `state=disabled`), and a phone's status bar clock, which the phone draws. A
// product file's Components page shows its parts out of place (a sidebar's menu without the
// sidebar), so only its screens are read; the library's parts are read where they are drawn.
import { filesFrom, forEachLayer, load, productOf, report } from "./doc.mjs";

/** "#RRGGBB" or "#RRGGBBAA" as [r, g, b, a] from 0 to 1. */
const rgba = (hex) => {
  const v = hex.replace("#", "");
  const n = (i) => Number.parseInt(v.slice(i, i + 2), 16) / 255;
  return [n(0), n(2), n(4), v.length >= 8 ? n(6) : 1];
};
const over = ([r, g, b, a], [R, G, B]) => [
  r * a + R * (1 - a),
  g * a + G * (1 - a),
  b * a + B * (1 - a),
];
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratioOf = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const hexOf = (rgb) =>
  `#${rgb
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase()}`;

/** The paints of a layer as [r, g, b, a], or null when one is not a solid colour. */
function paints(layer) {
  const out = [];
  for (const fill of layer?.fills ?? []) {
    if (fill.visible === false) continue;
    if (fill.type !== "solid" || !fill.color) return null;
    const [r, g, b, a] = rgba(fill.color);
    out.push([r, g, b, a * (fill.opacity ?? 1) * (layer.opacity ?? 1)]);
  }
  return out;
}

/**
 * The text's colour and the colour behind it, laid over each other from the nearest solid fill
 * among the layers it sits in. Null when a picture, a gradient or a blend is in the way.
 */
function worked(text, chain) {
  const own = paints(text);
  if (!own || own.length === 0) return null;
  const stack = [];
  for (const layer of chain) {
    const fills = paints(layer);
    if (fills === null || (layer.blend && layer.blend !== "normal")) return null;
    stack.push(...[...fills].reverse());
    if (fills.some((fill) => fill[3] >= 0.999)) break;
  }
  let ground = [1, 1, 1];
  for (const fill of stack.reverse()) ground = over(fill, ground);
  let ink = ground;
  for (const fill of own) ink = over(fill, ink);
  return { ratio: ratioOf(ink, ground), color: hexOf(ink), backdrop: hexOf(ground) };
}

// A map's street and suburb names are drawn over the map's own lines with a halo, as a map does,
// not on one ground; a part made for inside a tooltip (`context=tooltip`) is shown on the
// Components page without the dark tooltip it sits on.
const EXEMPT_PARTS = /StatusBar|HomeIndicator|MapBase/;
const EXEMPT_VARIANTS = /\bcontext=tooltip\b/;
const isDisabled = (design, id) => {
  for (let at = id, n = 0; at != null && n < 60; at = design.nodes[at]?.parent, n++) {
    const props = design.up(at, (node) => node.kind?.props ?? null) ?? {};
    if (props.disabled === true || props.disabled === "true") return true;
    if (EXEMPT_VARIANTS.test(design.nameOf(at) ?? "")) return true;
    const variant = design.isInstance(at)
      ? design.nameOf(design.up(at, (node) => node.kind?.component ?? null))
      : "";
    if (/\b(state|disabled)=(disabled|true)\b/.test(`${variant ?? ""} ${design.nameOf(at) ?? ""}`))
      return true;
  }
  return false;
};

function lint(file) {
  const design = load(file);
  const problems = [];
  let unjudged = 0;
  const byPage = new Map();
  const skipPages = productOf(file) ? ["Cover", "Components"] : ["Cover"];
  for (const screen of design.screens({ skipPages })) {
    for (const { id, words } of design.textsIn(screen.id)) {
      if (!words.trim()) continue;
      const part = `${design.partAround(id) ?? ""} ${screen.name}`;
      if (EXEMPT_PARTS.test(part) || isDisabled(design, id)) continue;
      const list = byPage.get(screen.pageId) ?? [];
      list.push({ id, words, screen });
      byPage.set(screen.pageId, list);
    }
  }
  for (const [pageId, texts] of byPage) {
    const results = forEachLayer(
      file,
      pageId,
      texts.map((text) => text.id),
      (id) => [
        {
          command: "node.get",
          params: { id, fields: ["fontSize", "fontWeight", "fills", "opacity"] },
        },
        { command: "inspect.contrast", params: { id } },
      ],
    );
    // What FigCraft declined: the layers each such text sits in, read in one more run.
    const declined = texts.filter((text) => results.get(text.id)?.[1]?.ok === false);
    const chains = new Map(
      declined.map((text) => {
        const chain = [];
        for (
          let at = design.nodes[text.id].parent;
          at != null && at !== text.screen.id;
          at = design.nodes[at]?.parent
        )
          chain.push(at);
        chain.push(text.screen.id);
        return [text.id, chain];
      }),
    );
    const layers = forEachLayer(file, pageId, [...new Set([...chains.values()].flat())], (id) => [
      { command: "node.get", params: { id, fields: ["fills", "opacity", "blend"] } },
    ]);
    for (const text of texts) {
      const [got, contrast] = results.get(text.id) ?? [];
      if (!got?.ok) continue;
      const found = contrast?.ok
        ? contrast.result
        : worked(
            got.result,
            chains.get(text.id).map((id) => layers.get(id)?.[0]?.result),
          );
      if (!found) {
        unjudged++;
        continue;
      }
      const { fontSize, fontWeight } = got.result;
      const large = fontSize >= 18 || (fontSize >= 14 && fontWeight >= 700);
      const needed = large ? 3 : 4.5;
      const { ratio, color, backdrop } = found;
      if (ratio < needed)
        problems.push(
          `${design.label}, page "${text.screen.page}", "${text.screen.name}": "${text.words.replace(/\s+/g, " ").slice(0, 50)}" ${ratio.toFixed(2)} to 1, ${color} on ${backdrop} (${large ? "large text needs 3" : "needs 4.5"})`,
        );
    }
  }
  if (unjudged > 0)
    console.log(
      `${design.label}: ${unjudged} text${unjudged === 1 ? "" : "s"} over a picture, a gradient or a blend, not judged`,
    );
  return problems;
}

const files = filesFrom(process.argv.slice(2));
report(files.flatMap(lint), {
  what: (n) => `text${n === 1 ? "" : "s"} below WCAG AA contrast`,
  fix: "use a text colour role that reaches the ratio on that ground in both themes (design/README.md, Themes).",
  clean: `All text reaches WCAG AA contrast in ${files.length} file${files.length === 1 ? "" : "s"}.`,
});
