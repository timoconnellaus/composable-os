// What a design value is in the code: a variable bound in the design becomes the theme's utility
// class (web) or theme value (phone); a raw value is taken only when it is a step of the library's
// scale, and anything else is a fault naming the layer.
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT, readDocument, variable } from "./read.mjs";

/** The colour roles packages/ui's theme defines (`--color-<name>` in globals.css). */
export function webColours(root = ROOT) {
  const css = readFileSync(join(root, "packages/ui/src/styles/globals.css"), "utf8");
  return new Set([...css.matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]));
}

/** One group of blocks/native-base/theme.ts's `theme` ("color", "map", "shadow"), as written. */
function nativeGroup(root, group) {
  const ts = readFileSync(join(root, "blocks/native-base/theme.ts"), "utf8");
  const body = ts.slice(ts.indexOf("export const theme"));
  const at = body.indexOf(`${group}: {`);
  return at < 0 ? "" : body.slice(at, body.indexOf("},", at));
}

/**
 * The colour names blocks/native-base/theme.ts holds: `theme.color`'s by name, and the map's
 * (`theme.map`) as "map/<name>", the library's own name for them.
 */
export function nativeColours(root = ROOT) {
  const names = (group) =>
    [...nativeGroup(root, group).matchAll(/^\s+([a-zA-Z]+):/gm)].map((m) => m[1]);
  return new Set([...names("color"), ...names("map").map((n) => `map/${n}`)]);
}

/**
 * The shadows `theme.shadow` holds, by name: each "0px 4px 12px 0px rgba(0,0,0,0.16)" as
 * [x, y, blur, spread, alpha], the way a design's drop shadow is compared.
 */
export function nativeShadows(root = ROOT) {
  const out = new Map();
  for (const m of nativeGroup(root, "shadow").matchAll(/^\s+([a-zA-Z]+):\s*"([^"]+)"/gm)) {
    const lengths = [...m[2].matchAll(/(-?[\d.]+)px/g)].map((x) => Number(x[1]));
    const alpha = Number(m[2].match(/,\s*([\d.]+)\s*\)/)?.[1] ?? 1);
    if (lengths.length === 4) out.set(m[1], [...lengths, alpha]);
  }
  return out;
}

/** The native role a web role is, where the two are one colour (design/README.md, Themes). */
export const NATIVE_OF_WEB = {
  background: "background",
  foreground: "text",
  "muted-foreground": "muted",
  primary: "primary",
  "primary-foreground": "onPrimary",
  border: "border",
  destructive: "danger",
  success: "success",
  muted: "surface",
  popover: "popover",
  "popover-foreground": "text",
};

/** A variable's value in its first mode, following aliases. */
export function resolvedValue(doc, v, seen = new Set()) {
  if (!v || seen.has(v.id)) return undefined;
  seen.add(v.id);
  const first = Object.values(v.values ?? {})[0];
  if (!first) return undefined;
  if (first.type === "alias") return resolvedValue(doc, variable(doc, first.value), seen);
  return first.value ?? first;
}

/** Every Base variable whose name starts with prefix, by value: {16: "4"} for "space/". */
export function scale(doc, prefix) {
  const out = new Map();
  for (const v of doc.variables.values()) {
    if (v.collectionName !== "Base" || !v.name.startsWith(prefix)) continue;
    const value = resolvedValue(doc, v);
    if (typeof value === "number" && !out.has(value)) out.set(value, v.name.slice(prefix.length));
  }
  return out;
}

// Tailwind's spacing step is 4px; a Base step name is its multiple ("0-5" is 0.5, "px" is 1px).
export function spaceStep(name) {
  if (name === "px") return "px";
  return name.replace("-", ".");
}

/** A spacing value (gap, padding) as a Tailwind step, or a fault. */
export function space(doc, value, boundId) {
  if (boundId) {
    const v = variable(doc, boundId);
    if (v?.collectionName === "Base" && v.name.startsWith("space/"))
      return { step: spaceStep(v.name.slice(6)), value: resolvedValue(doc, v) };
    return {
      fault: `binds ${v ? `${v.collectionName} "${v.name}"` : boundId}, not a Base space step`,
    };
  }
  if (!value) return { step: "0", value: 0 };
  const name = scale(doc, "space/").get(value);
  if (name) return { step: spaceStep(name), value };
  return { fault: `raw spacing ${value} matches no Base space step` };
}

// packages/ui's radius classes and Tailwind's own, by pixels.
const RADIUS = { 2: "xs", 6: "sm", 8: "md", 10: "lg", 14: "xl", 16: "2xl", 24: "3xl", 32: "4xl" };

/** A corner as a rounded- class suffix, or a fault. */
export function corner(doc, value, boundId) {
  if (boundId) {
    const v = variable(doc, boundId);
    if (v?.collectionName === "Radius" && /^radius-(sm|md|lg|xl)$/.test(v.name))
      return { cls: v.name.slice(7), value: resolvedValue(doc, v) };
    if (
      v &&
      (v.collectionName === "Radius" ||
        (v.collectionName === "Base" && v.name.startsWith("corner/")))
    ) {
      const px = resolvedValue(doc, v);
      if (v.name === "corner/full" || px >= 999) return { cls: "full", value: px };
      return { cls: RADIUS[px] ?? `[${px}px]`, value: px };
    }
    // The brand's button corner: packages/ui's --button-radius (the default brand's 8, a brand's own).
    if (v?.name === "button-radius")
      return { cls: "[var(--button-radius,var(--radius-md))]", value: resolvedValue(doc, v) };
    return {
      fault: `binds ${v ? `${v.collectionName} "${v.name}"` : boundId}, not a Radius role or Base corner`,
    };
  }
  if (!value) return { cls: null, value: 0 };
  if (value >= 999) return { cls: "full", value };
  const name = scale(doc, "corner/").get(value);
  if (name) return { cls: RADIUS[value] ?? `[${value}px]`, value };
  return { fault: `raw corner ${value} matches no Radius role or Base corner` };
}

/** A colour binding as the web theme's role (with /NN for a role at an opacity), or a fault. */
export function webColour(doc, boundId, roles, paint) {
  if (!boundId) {
    if (paint?.color?.a === 0 || paint?.opacity === 0) return { role: "transparent" };
    return { fault: `raw colour ${hex(paint?.color)}: bind a Theme role` };
  }
  const v = variable(doc, boundId);
  if (!v) return { fault: `binds a variable the file lacks (${boundId})` };
  if (v.collectionName !== "Theme")
    return { fault: `binds ${v.collectionName} "${v.name}", not a Theme role` };
  if (v.name === "transparent") return { role: "transparent" };
  if (v.name === "white") return { role: "white" };
  if (roles.has(v.name)) return { role: v.name };
  const at = v.name.match(/^(.*)-(\d{1,2})$/);
  if (at && roles.has(at[1])) return { role: `${at[1]}/${at[2]}` };
  return { fault: `Theme role "${v.name}" has no colour in packages/ui (globals.css)` };
}

/** A colour binding as native-base's theme.color name, or a fault. */
export function nativeColour(doc, boundId, roles, paint) {
  if (!boundId) {
    if (paint?.color?.a === 0 || paint?.opacity === 0) return { expr: '"transparent"' };
    return { fault: `raw colour ${hex(paint?.color)}: bind a Theme role` };
  }
  const v = variable(doc, boundId);
  if (!v) return { fault: `binds a variable the file lacks (${boundId})` };
  if (v.collectionName !== "Theme")
    return { fault: `binds ${v.collectionName} "${v.name}", not a Theme role` };
  // black and white are the same in every theme; the phone's theme holds them by those names.
  if ((v.name === "black" || v.name === "white") && roles.has(v.name))
    return { expr: `theme.color.${v.name}` };
  if (v.name.startsWith("map/") && roles.has(v.name))
    return { expr: `theme.map.${v.name.slice(4)}` };
  const name = v.name.startsWith("native/") ? v.name.slice(7) : NATIVE_OF_WEB[v.name];
  if (name === "transparent") return { expr: '"transparent"' };
  if (name && roles.has(name)) return { expr: `theme.color.${name}` };
  return { fault: `Theme role "${v.name}" has no colour in native-base's theme.ts` };
}

export function hex(c) {
  if (!c) return "?";
  const h = (x) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${h(c.r)}${h(c.g)}${h(c.b)}${c.a !== undefined && c.a < 1 ? h(c.a) : ""}`;
}

// Tailwind's text sizes and the line height each brings.
const SIZES = {
  12: ["xs", 16],
  14: ["sm", 20],
  16: ["base", 24],
  18: ["lg", 28],
  20: ["xl", 28],
  24: ["2xl", 32],
  30: ["3xl", 36],
  36: ["4xl", 40],
  48: ["5xl", 48],
};
const WEIGHTS = {
  100: "thin",
  200: "extralight",
  300: "light",
  400: null,
  500: "medium",
  600: "semibold",
  700: "bold",
  800: "extrabold",
  900: "black",
};

/** The font of a text layer, from its text style or its own values: {size, leading, weight, family, tracking, upper}. */
export function fontOf(doc, n) {
  const styleId = n.style?.style_id ?? n.styles?.text;
  const style = styleId ? doc.styles.get(styleId) : null;
  const s = n.style ?? style?.style ?? {};
  const lh = s.line_height?.unit === "pixels" ? s.line_height.value : null;
  return {
    styleName: style?.name ?? null,
    family: s.font_family,
    size: s.font_size,
    leading: lh,
    weight: s.variations?.wght ?? weightOf(s.font_style),
    tracking: s.letter_spacing?.unit === "percent" ? s.letter_spacing.value : 0,
    upper: s.case === "upper",
    italic: /italic/i.test(s.font_style ?? ""),
    strike: s.decoration === "strikethrough",
    underline: s.decoration === "underline",
    tabular: Boolean(n.features?.tnum),
    // The brand's heading roles the layer is bound to (design/README.md, Themes): a theme draws them.
    brand: {
      family: boundName(doc, n.bound?.fontFamily) === "heading-family",
      weight: boundName(doc, n.bound?.fontWeight) === "heading-weight",
      upper: boundName(doc, n.bound?.textCase) === "heading-case",
      size: boundName(doc, n.bound?.fontSize) === "section-head-size",
    },
  };
}

/** The name of a variable a layer is bound to, from the file or the library it came from. */
function boundName(doc, id) {
  if (!id) return null;
  const local = String(id).split(":").slice(-2).join(":");
  const v = doc.variables.get(id) ?? doc.variables.get(local);
  if (v) return v.name;
  for (const l of doc.libraries?.values?.() ?? []) {
    try {
      const lib = readDocument(relative(ROOT, l.path));
      const w = lib.variables.get(id) ?? lib.variables.get(local);
      if (w) return w.name;
    } catch {
      // A library not on this machine: the layer's own values stand.
    }
  }
  return null;
}

function weightOf(styleName = "") {
  const table = [
    ["thin", 100],
    ["extra light", 200],
    ["light", 300],
    ["medium", 500],
    ["semi bold", 600],
    ["extra bold", 800],
    ["bold", 700],
    ["black", 900],
  ];
  const lower = styleName.toLowerCase();
  for (const [k, w] of table) if (lower.includes(k)) return w;
  return 400;
}

/** A font as Tailwind classes, with faults for what the scale lacks. */
export function webFont(doc, f) {
  const classes = [];
  const faults = [];
  // A heading bound to the brand's heading roles takes the theme's face, weight and case (font-heading).
  if (f.brand?.family) classes.push("font-heading");
  else if (f.family && !/^Inter/.test(f.family)) {
    if (/Menlo|mono/i.test(f.family)) classes.push("font-mono");
    else faults.push(`font "${f.family}" is not Inter and has no class`);
  }
  const sizes = scale(doc, "text/");
  const known = SIZES[f.size];
  if (known) classes.push(`text-${known[0]}`);
  else if (sizes.has(f.size) || !sizes.size) classes.push(`text-[${f.size}px]`);
  else faults.push(`text size ${f.size} matches no Base text step`);
  if (f.leading && (!known || known[1] !== f.leading)) {
    const leads = scale(doc, "leading/");
    if (leads.size && !leads.has(f.leading))
      faults.push(`line height ${f.leading} matches no Base leading step`);
    classes.push(`leading-${String(f.leading / 4).replace(/\.0+$/, "")}`);
  }
  const w = WEIGHTS[f.weight];
  if (w === undefined) faults.push(`font weight ${f.weight} has no class`);
  else if (w && !(f.brand?.family && f.brand?.weight)) classes.push(`font-${w}`);
  if (f.tracking) {
    if (Math.abs(f.tracking + 2.5) < 0.01) classes.push("tracking-tight");
    else if (Math.abs(f.tracking - 2.5) < 0.01) classes.push("tracking-wide");
    else faults.push(`letter spacing ${f.tracking}% has no class`);
  }
  if (f.upper && !(f.brand?.family && f.brand?.upper)) classes.push("uppercase");
  if (f.italic) classes.push("italic");
  if (f.strike) classes.push("line-through");
  if (f.underline) classes.push("underline");
  if (f.tabular) classes.push("tabular-nums");
  return { classes, faults };
}

/** A font as React Native style entries (expressions), with faults. */
export function nativeFont(_doc, f) {
  const style = {};
  const faults = [];
  if (f.family && !/^Inter/.test(f.family))
    faults.push(`font "${f.family}" is not Inter (theme.font.family)`);
  // A heading bound to the brand's heading roles takes the theme's (a brand's face, weight and case).
  style.fontFamily = f.brand?.family ? "theme.font.headingFamily" : "theme.font.family";
  const named = { 16: "theme.font.body", 13: "theme.font.small", 24: "theme.font.title" };
  style.fontSize = f.brand?.size ? "theme.font.sectionHead" : (named[f.size] ?? String(f.size));
  // A text with no line height of its own takes Inter's (1.21 of its size, as the design draws it),
  // written out: a phone would else take its own font's, and two lines would not add up to the
  // design's height.
  // A size bound to the brand's heading size grows with that size: its height follows the brand's
  // (Impact at 20 draws 24 high, Inter at 16 draws 19), as the design's auto line height does.
  style.lineHeight = f.leading
    ? String(f.leading)
    : f.brand?.size
      ? "Math.round(theme.font.sectionHead * 1.21)"
      : String(Math.round(f.size * 1.21));
  if (f.brand?.weight) style.fontWeight = "theme.font.headingWeight";
  else if (f.weight && f.weight !== 400) style.fontWeight = JSON.stringify(String(f.weight));
  if (f.tracking) style.letterSpacing = String(Math.round(f.size * f.tracking) / 100);
  if (f.brand?.upper) style.textTransform = "theme.font.headingCase";
  else if (f.upper) style.textTransform = '"uppercase"';
  if (f.strike) style.textDecorationLine = '"line-through"';
  if (f.underline) style.textDecorationLine = '"underline"';
  if (f.tabular) style.fontVariant = '["tabular-nums"]';
  return { style, faults };
}
