// What checks 2 and 3 share (stage 95, ADR 1210): the parts page (apps/screens/parts.html) on
// Vite's dev server in Chromium, the props a design variant maps to, and a variant's look as the
// design gives it.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { axisPlan, ROOT } from "./parts-lib.mjs";

const SCREENS = join(ROOT, "apps/screens");

/** The page, served and opened. */
export async function openHarness({ scale = 1, warm = [] } = {}) {
  const require = createRequire(join(SCREENS, "package.json"));
  const { createServer } = await import(require.resolve("vite"));
  const playwright = await import(require.resolve("@playwright/test"));
  const chromium = playwright.chromium ?? playwright.default.chromium;
  const server = await createServer({
    configFile: join(SCREENS, "vite.config.ts"),
    root: SCREENS,
    server: { port: 0, strictPort: false, hmr: false, watch: null },
    resolve: {
      alias: [{ find: /^#\//, replacement: `${join(ROOT, "apps/app/src")}/` }],
      // One React: packages/ui's Radix parts and the page must share it.
      dedupe: ["react", "react-dom"],
    },
    // The page's own console (React's warnings about a part drawn without handlers) is not the check's.
    logLevel: "silent",
  });
  await server.listen();
  const address = server.httpServer?.address();
  const base = `http://localhost:${address.port}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: scale,
    locale: "en-AU",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(`${base}/parts.html`);
  await page.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 120000 });
  // Load every part once, then start again: Vite bundles what they need on the first load and
  // reloads the page when it has, which must not happen while a part is measured.
  if (warm.length) {
    await page.evaluate((paths) => window.__warm(paths), warm).catch(() => {});
    await page.waitForTimeout(3000);
    await page.goto(`${base}/parts.html`);
    await page.waitForFunction(() => document.body.dataset.ready === "1", null, {
      timeout: 120000,
    });
  }
  return {
    page,
    async render(spec) {
      // A breakpoint is the window's width: the part's md: classes follow it. A part that fills
      // the window (a sheet, a dialog's overlay) names the window the design draws it in: [width, height].
      const [wide, high] = Array.isArray(spec.viewport)
        ? spec.viewport
        : [spec.viewport ?? 1440, 1000];
      const now = page.viewportSize();
      if (now?.width !== wide || now?.height !== high)
        await page.setViewportSize({ width: wide, height: high });
      // The pointer rests in the window's far corner, off the part: one at the top left would hover it.
      await page.mouse.move(wide - 1, high - 1);
      return page.evaluate((s) => window.__renderPart(s), spec);
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

const bool = (v) => (v === "true" ? true : v === "false" ? false : v);

/** Whether a part has a preview of its own (apps/screens/parts/<Part name>.tsx), as the page names it. */
export function hasPreview(name) {
  const file = `${name.replaceAll(" / ", "-").replaceAll(" ", "-")}.tsx`;
  return existsSync(join(SCREENS, "parts", file));
}

/**
 * What the code is given for one variant: its props, its words, the browser state, the frame's
 * width. What cannot be drawn without a preview of the part's own is in why.
 */
export function propsFor(part, link, links, variant, code) {
  const node = variant.node;
  const props = {};
  let pseudo = null;
  let width = Math.round(node?.width ?? 320);
  // A part drawn for one width (ToCheckItem / phone) names the window's in parts-checks.json.
  let viewport = link.entry.viewport;
  let why = null;
  let empty = false;
  for (const [axis, value] of Object.entries(variant.values)) {
    const { rule, prop, values } = axisPlan(part, link, links, axis);
    if (rule?.as === "width") {
      width = Number(rule[value] ?? width);
      // The window is the breakpoint's own width, whatever width the part is drawn at inside it.
      viewport = Number(links.axes?.[axis]?.[value] ?? rule[value] ?? width);
      continue;
    }
    if (rule?.as === "text") {
      if (value === "empty") empty = true;
      continue;
    }
    if (rule?.as === "pseudo" && rule[value] !== undefined) {
      if (rule[value] !== "rest") pseudo = rule[value];
      continue;
    }
    if (
      rule?.as === "data" ||
      rule?.as === "parent" ||
      rule?.as === "inside" ||
      rule?.as === "method"
    ) {
      // The part's own preview takes the variant's values and draws what a prop cannot say.
      if (value !== "default" && value !== "false" && !hasPreview(part.name))
        why = `${axis}=${value} needs a preview of the part's own (${rule.as})`;
      continue;
    }
    const target = Object.hasOwn(values, value) ? values[value] : value;
    if (target === null) continue;
    if (typeof target === "object") Object.assign(props, target);
    else if (code.props[prop]) props[prop] = bool(target);
  }
  // The words: each text property the code also takes, else the first as the children.
  let children;
  for (const [name, def] of Object.entries(part.props ?? {})) {
    if (def.type !== "text") continue;
    const text = variant.texts?.[name] ?? def.default;
    if (empty && /value/i.test(name)) continue;
    const p = code.props[name];
    // Words the part takes as a prop: its own (title, label), or a field's value and placeholder.
    if (p && p.values === null && (p.own || name === "value" || name === "placeholder"))
      props[name] = text;
    else if (children === undefined && ["label", "title", "text", "value", "name"].includes(name))
      children = text;
  }
  for (const [name, p] of Object.entries(code.props)) {
    if (p.optional || name in props) continue;
    if (/^on[A-Z]/.test(name)) props[name] = undefined;
  }
  // A field shown filled is read only: it has no handler here.
  if ("value" in props && code.props.readOnly) props.readOnly = true;
  if (
    code.props.value &&
    children !== undefined &&
    !code.props.children?.own &&
    "value" in code.props &&
    !("children" in code.props)
  )
    children = undefined;
  // A part named like another export of its file (BarCell beside Bar) but drawn alone says so.
  return { props, children, pseudo, width, viewport, why, alone: link.entry.alone === true };
}

/** A node as drawn: an instance's layer is its main's layer with the instance's overrides. */
export function effective(nodes, node) {
  if (!node) return null;
  if (!node.mirror && node.type) return node;
  const source = effective(nodes, nodes[node.source]);
  const out = {
    ...source,
    ...node,
    type: source?.type,
    children: node.children ?? source?.children,
  };
  // An instance's layer keeps what it overrides (its words, its text style) under kind.
  if (node.kind?.characters !== undefined) out.characters = node.kind.characters;
  if (node.kind?.style) out.style = node.kind.style;
  return out;
}

const WEIGHTS = {
  Thin: 100,
  "Extra Light": 200,
  Light: 300,
  Regular: 400,
  Medium: 500,
  "Semi Bold": 600,
  Bold: 700,
  "Extra Bold": 800,
  Black: 900,
};

const hex = (c, opacity = 1) => {
  const to = (x) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, "0");
  const a = (c.a ?? 1) * opacity;
  return `#${to(c.r)}${to(c.g)}${to(c.b)}${a < 0.999 ? to(a) : ""}`;
};

/** A variant's look as the design gives it: each value, with the variable it is bound to. */
export function designLook(lib, nodeId, modes) {
  const { nodes, varName, resolveVar } = lib;
  // A box that is an instance (parts-checks.json's box) is its main's layer with its overrides.
  const n = effective(nodes, nodes[nodeId]);
  const look = {};
  const named = (key) => (n.bound?.[key] ? varName(n.bound[key]) : null);
  const fill = (n.fills ?? []).find((f) => f.visible !== false && f.type === "solid");
  look.fill = fill
    ? { value: colorOf(lib, n.bound?.fill, fill, modes), token: named("fill") }
    : { value: null, token: null };
  const stroke = (n.strokes ?? []).find((f) => f.visible !== false && f.type === "solid");
  // A stroke with no weight of its own is 1 wide (FigCraft's default).
  const weight = n.stroke?.weight ?? 1;
  look.stroke =
    stroke && weight > 0
      ? {
          value: colorOf(lib, n.bound?.stroke, stroke, modes),
          token: named("stroke"),
          weight,
          sides: n.stroke?.sides ?? null,
          align: n.stroke?.align ?? "inside",
        }
      : null;
  const radii = n.corners?.radii;
  if (radii)
    look.radius = {
      value: radii.length === 4 ? radii : [radii[0], radii[0], radii[0], radii[0]],
      token: named("cornerRadius"),
    };
  const layout = n.layout;
  if (layout?.mode && layout.mode !== "none") {
    const p = layout.padding ?? [0, 0, 0, 0];
    const pad =
      p.length === 4 ? p : p.length === 2 ? [p[0], p[1], p[0], p[1]] : [p[0], p[0], p[0], p[0]];
    look.padding = {
      value: pad,
      token:
        [
          named("paddingVertical") ?? named("paddingTop"),
          named("paddingHorizontal") ?? named("paddingRight"),
        ]
          .filter(Boolean)
          .join(" ") || null,
    };
    const visible = (n.children ?? [])
      .map((id) => effective(nodes, nodes[id]))
      .filter((c) => c && c.visible !== false && !c.child_layout?.absolute);
    if (
      (layout.mode === "horizontal" || layout.mode === "vertical") &&
      visible.length > 1 &&
      layout.main_align !== "space_between"
    )
      look.gap = { value: layout.gap, axis: layout.mode, token: named("gap") };
  }
  if (n.child_layout?.sizing_h === "fixed") look.width = Math.round(n.width);
  if (n.child_layout?.sizing_v === "fixed") look.height = Math.round(n.height);
  const text = firstText(nodes, n);
  if (text) {
    const s = text.style ?? {};
    const lh = s.line_height;
    look.text = {
      characters: text.characters,
      family: s.font_family,
      size: s.font_size,
      weight: s.variations?.wght ?? WEIGHTS[s.font_style?.replace(/ Italic$/, "")] ?? 400,
      lineHeight:
        lh?.unit === "pixels"
          ? lh.value
          : lh?.unit === "percent"
            ? (s.font_size * lh.value) / 100
            : null,
      color: (() => {
        const f = (text.fills ?? []).find((x) => x.visible !== false && x.type === "solid");
        return f
          ? {
              // A layer faded as a whole (SidebarGroupLabel's words at 70%) fades its colour.
              value: colorOf(
                lib,
                text.bound?.fill,
                { ...f, opacity: (f.opacity ?? 1) * (text.opacity ?? 1) },
                modes,
              ),
              // A faded layer is compared by its value: its variable alone is the unfaded colour.
              token:
                text.bound?.fill && (text.opacity ?? 1) === 1 ? varName(text.bound.fill) : null,
            }
          : null;
      })(),
    };
  }
  look.width_ = Math.round(n.width);
  look.height_ = Math.round(n.height);
  return look;

  function colorOf(lib, varId, paint, modes) {
    const resolved = varId ? lib.resolveVar(varId, modes) : null;
    const c = resolved && typeof resolved === "object" ? resolved : paint.color;
    return hex(c, paint.opacity ?? 1);
  }
}

/**
 * The layer that draws a part's box: the variant itself, or the child parts-checks.json names
 * (box) where the variant is a frame around the part (SidebarInput's frame around its Input).
 */
export function boxOf(nodes, variantId, entry) {
  if (!entry?.box) return variantId;
  for (const id of nodes[variantId]?.children ?? []) {
    const child = effective(nodes, nodes[id]);
    if (child?.name === entry.box) return id;
  }
  return variantId;
}

/** The texts of a variant by the property they show. */
export function textsOf(nodes, nodeId) {
  const out = {};
  const walk = (id) => {
    const n = effective(nodes, nodes[id]);
    if (!n) return;
    if (n.type === "text" && n.prop_refs?.characters && n.characters != null)
      out[n.prop_refs.characters] ??= n.characters;
    for (const c of n.children ?? []) walk(c);
  };
  walk(nodeId);
  return out;
}

function firstText(nodes, n) {
  for (const id of n.children ?? []) {
    const c = effective(nodes, nodes[id]);
    if (!c || c.visible === false) continue;
    if (c.type === "text" && (c.characters ?? "").trim()) return c;
    const deeper = firstText(nodes, c);
    if (deeper) return deeper;
  }
  return null;
}

/** The drawn part's look, measured in the page: its outer element, and its first words. */
export async function codeLook(page, exportName, { wordsInOrder = false, slot } = {}) {
  return page.evaluate(
    ([name, inOrder, slot]) => {
      // The part's outer element is the one its data-slot names; a part whose box is drawn by an
      // element inside that one (Sidebar's container) names it in parts-checks.json (slot).
      const kebab = slot ?? name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
      const frame = document.getElementById("frame");
      // A part another library draws (a toast) has no data-slot: its slot is a selector then.
      let el = document.querySelector(kebab.startsWith("[") ? kebab : `[data-slot="${kebab}"]`);
      if (!el) {
        el = frame?.firstElementChild ?? null;
        while (el && getComputedStyle(el).display === "contents" && el.firstElementChild)
          el = el.firstElementChild;
      }
      if (!el) return null;
      const cs = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      // The first words: a field's own (what is typed in it, or its placeholder), else the first
      // text in the part. A part whose words sit before its field (a cell's label over the number
      // typed under it) says so in parts-checks.json (words: "in order"): the first of the two then.
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      // Words nobody sees are not the part's first words: faded to nothing, or cut away whole by
      // a box that clips (a collapsed sidebar's labels, beside its icons).
      const shown = (node) => {
        const r = node.getBoundingClientRect();
        // Words kept for a screen reader alone are a dot on the page.
        if (r.width <= 1 || r.height <= 1) return false;
        for (let up = node; up && up !== el.parentElement; up = up.parentElement) {
          const s = getComputedStyle(up);
          if (Number(s.opacity) === 0) return false;
          if (up === node || s.overflow === "visible") continue;
          const c = up.getBoundingClientRect();
          if (r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom)
            return false;
        }
        return true;
      };
      let textEl = el.matches("input, textarea")
        ? el
        : inOrder
          ? null
          : el.querySelector("input, textarea");
      while (!textEl && walker.nextNode()) {
        const t = walker.currentNode;
        if (t.nodeType === Node.ELEMENT_NODE) {
          if (t.matches("input:not([type=hidden]), textarea")) textEl = t;
          continue;
        }
        if (
          t.textContent.trim() &&
          t.parentElement &&
          // A style or script element's text is not words.
          !t.parentElement.matches("style, script") &&
          getComputedStyle(t.parentElement).visibility !== "hidden" &&
          shown(t.parentElement)
        ) {
          textEl = t.parentElement;
          break;
        }
      }
      // An empty field shows its placeholder, in the placeholder's colour.
      const ts = textEl
        ? textEl.matches("input, textarea") && !textEl.value
          ? getComputedStyle(textEl, "::placeholder")
          : getComputedStyle(textEl)
        : null;
      const px = (v) => Number.parseFloat(v) || 0;
      const hex = window.__hex;
      const clear = (v) => !v || (v.length === 9 && v.endsWith("00"));
      let border = [
        px(cs.borderTopWidth),
        px(cs.borderRightWidth),
        px(cs.borderBottomWidth),
        px(cs.borderLeftWidth),
      ];
      // The colour of the first side drawn (a scroll bar's left edge alone).
      const sideColours = [
        cs.borderTopColor,
        cs.borderRightColor,
        cs.borderBottomColor,
        cs.borderLeftColor,
      ];
      let borderColor = hex(sideColours[border.findIndex((w) => w > 0)] ?? cs.borderTopColor);
      // A stroke drawn over the padding (the design's strokesIncluded off) is an inset ring in code:
      // a shadow with no offset and no blur, inside.
      const ring = border.some((w) => w > 0)
        ? null
        : cs.boxShadow.match(/([a-z-]+\([^)]*\)|#[0-9a-f]+) 0px 0px 0px ([\d.]+)px inset/i);
      if (ring && px(ring[2]) > 0 && hex(ring[1])) {
        border = [px(ring[2]), px(ring[2]), px(ring[2]), px(ring[2])];
        borderColor = hex(ring[1]);
      }
      // A stroke drawn outside the box (the design's align outside) is a ring in code: a shadow
      // with no offset and no blur, outside (Tailwind's ring-2).
      let outerRing = null;
      for (const m of cs.boxShadow.matchAll(
        /([a-z-]+\([^)]*\)|#[0-9a-f]+) 0px 0px 0px ([\d.]+)px(?! inset)/gi,
      ))
        if (px(m[2]) > 0 && hex(m[1])) {
          outerRing = { width: px(m[2]), color: hex(m[1]) };
          break;
        }
      return {
        rect: { x: box.x, y: box.y, width: box.width, height: box.height },
        // A box a part names (slot) that has no fill or padding and holds one element is drawn by
        // that element's fill.
        fill:
          slot &&
          clear(hex(cs.backgroundColor)) &&
          el.childElementCount === 1 &&
          !px(cs.paddingTop) &&
          !px(cs.paddingLeft)
            ? hex(getComputedStyle(el.firstElementChild).backgroundColor)
            : hex(cs.backgroundColor),
        border,
        borderColor,
        outerRing,
        radius: [
          px(cs.borderTopLeftRadius),
          px(cs.borderTopRightRadius),
          px(cs.borderBottomRightRadius),
          px(cs.borderBottomLeftRadius),
        ],
        padding: [px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft)],
        rowGap: px(cs.rowGap),
        columnGap: px(cs.columnGap),
        display: cs.display,
        flexDirection: cs.flexDirection,
        text: ts
          ? {
              family: ts.fontFamily.split(",")[0].replaceAll('"', "").trim(),
              size: px(ts.fontSize),
              weight: Number(ts.fontWeight),
              lineHeight: ts.lineHeight === "normal" ? null : px(ts.lineHeight),
              // SVG words (a chart's ticks) are painted by their fill, not their colour.
              color: hex(textEl instanceof SVGElement ? ts.fill : ts.color),
            }
          : null,
      };
    },
    [exportName, wordsInOrder, slot ?? null],
  );
}

/** A variant at rest holds no focus: a list that opens gives its chosen item the focus, which is not its look at rest. */
export async function rest(page) {
  await page.evaluate(() => {
    const el = document.activeElement;
    // A field being typed in keeps it: leaving it would end the typing the variant draws.
    if (el instanceof HTMLElement && el !== document.body && !el.matches("input, textarea"))
      el.blur();
  });
}

/** Every theme colour the page's CSS defines, by its variable's name. */
export async function cssTokens(page, names) {
  return page.evaluate((names) => {
    const probe = document.createElement("div");
    document.body.append(probe);
    const out = {};
    for (const name of names) {
      probe.style.backgroundColor = "";
      probe.style.backgroundColor = `var(--${name})`;
      const v = window.__hex(getComputedStyle(probe).backgroundColor);
      if (v) out[name] = v;
    }
    probe.remove();
    return out;
  }, names);
}
