import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { linkOf } from "./links.mjs";
import { CONTROL, groupRows } from "./lists.mjs";
import { children, componentOf, node, parseVariant, pathOf } from "./read.mjs";
import { parseTemplate, placements } from "./template.mjs";
import * as tokens from "./tokens.mjs";

/** The kinds of fault, each with what fixes it. */
export const FAULTS = {
  "unlinked-instance":
    "link the component to its code part (code connect), or add the part to packages/ui",
  "raw-value":
    "bind the value to a library variable (Theme role, Base space or corner step, text style)",
  "missing-role": "the code's theme lacks the role: add it to the theme, or bind one the code has",
  "absolute-position":
    "put the layer in auto layout; only a drawing part (chart, map) places by position",
  "not-auto-layout": "turn on auto layout for the frame",
  drawing: "a drawing part (chart, map) is written by hand",
  shape: "a drawn shape outside an icon or drawing part: use an icon part, or a drawing part",
  image: "an image fill: the code takes the picture as data",
  effect: "an effect with no class: use a shadow the theme has",
  "text-not-key":
    "name the text layer by its word key (trade.<screen>.<what>), or {field} for data",
  "variant-mismatch":
    "the variants differ in a way one component cannot draw: make the layer the same kind in each",
  "no-words-module": "pass --words <module that exports t>",
  "link-incomplete":
    "the code link's template has no place for what the design puts in the part: add it to the link",
  "word-mismatch": "one word key shows two texts: rename the layer that shows the other words",
  "native-token": "the native theme has no value for this design token",
  "not-in-base-layer":
    "a block imports the base layer's blocks: add the packages/ui component to blocks/web-base.mjs",
};

const PSEUDO = { hover: "hover:", focus: "focus-visible:" };
// The chart parts are all drawing parts: MeasureRow's marks and HeatCell's shade are placed by
// position too, on a scale the part's code works out.
const DRAWING =
  /(chart|^map|mapbase|radar|sparkline|marker|pin$|maproute|route(line|path)|^bars?$|^bar(column|cell)$|^tick$|^measurerow$|^heatcell$|legend|camera)/i;
const SHAPES = new Set([
  "vector",
  "ellipse",
  "polygon",
  "star",
  "line",
  "arrow",
  "booleanOperation",
  "group",
]);

const camel = (s) => {
  const words = String(s)
    .replace(/[{}]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (!words.length) return "value";
  const id = words
    .map((w, i) => (i === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1)))
    .join("");
  return /^[0-9]/.test(id) ? `v${id}` : id;
};
const pascal = (s) => {
  const c = camel(s);
  return c[0].toUpperCase() + c.slice(1);
};

/** Words, data, or a fault: what a text layer's sample text becomes. */
export const KEY = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9-]+)+$/;
/**
 * Words with data in them: the word key, then its words with each value as a {name}, as the words
 * file keeps them ("gym.session.setOf: Set {n} of {total}"). The layer's text is a sample of them.
 */
export const KEYED = /^([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9-]+)+): (.*\{[A-Za-z_]\w*\}.*)$/;
/** The word key a layer is named by, with or without values in its words. */
export const keyOf = (name) => {
  const s = String(name ?? "").trim();
  return KEY.test(s) ? s : (s.match(KEYED)?.[1] ?? null);
};

/** The values a keyed layer's sample gives its words' {names}, or null when it does not fit them. */
export function valuesIn(template, sample) {
  const names = [];
  const pattern = template
    .split(/(\{[A-Za-z_]\w*\})/)
    .map((part) => {
      const name = part.match(/^\{([A-Za-z_]\w*)\}$/)?.[1];
      if (!name) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      names.push(name);
      return "(.+?)";
    })
    .join("");
  const m = String(sample ?? "")
    .trim()
    .match(new RegExp(`^${pattern}$`, "s"));
  return m ? Object.fromEntries(names.map((name, i) => [name, m[i + 1]])) : null;
}
const MONTH = "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*";
const DAY = "(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*";
const CLOCK = "\\d{1,2}(:\\d{2})?\\s?(am|pm)";
/** A day's options as its sample draws it: a weekday before it, a month's whole name, no year. */
function dayOptions(s) {
  const opts = [];
  const day = s.match(new RegExp(`^(${DAY})`, "i"));
  if (day) opts.push(`weekday: "${/^[A-Za-z]{3,}day/i.test(day[0]) ? "long" : "short"}"`);
  if (
    new RegExp(`\\d ${MONTH}`, "i").test(s) &&
    /\d (January|February|March|April|June|July|August|September|October|November|December)\b/i.test(
      s,
    )
  )
    opts.push('month: "long"');
  if (!/\d{4}/.test(s)) opts.push("year: false");
  return opts;
}

export const DATA = [
  {
    kind: "money",
    re: /^-?\$\s?\d{1,3}(,\d{3})*(\.\d{2})?$/,
    helper: "formatMinor",
    type: "number",
    // An amount the design writes round (a spending limit: "$500") is said round.
    call: (x, sample) =>
      sample !== undefined && !/\.\d{2}$/.test(String(sample).trim())
        ? `formatMinor(${x}, currency, { digits: 0 })`
        : `formatMinor(${x}, currency)`,
  },
  {
    kind: "time range",
    re: new RegExp(`^${CLOCK}\\s?[–-]\\s?${CLOCK}$`, "i"),
    helper: "formatClockRange",
    type: "string",
    call: (x) => `formatClockRange(${x}.start, ${x}.end, timeZone)`,
    zoned: true,
    shape: "{ start: string; end: string }",
  },
  {
    kind: "day and time",
    re: new RegExp(`^(${DAY},? )?\\d{1,2} ${MONTH}( \\d{4})?,? ${CLOCK}$`, "i"),
    helper: "formatDayTime",
    type: "string",
    // Drawn as the sample is: a weekday before it, the year left out when it shows none.
    call: (x, sample) => {
      const opts = sample === undefined ? [] : dayOptions(String(sample));
      return `formatDayTime(${x}, { ${[...opts, "zone: timeZone"].join(", ")} })`;
    },
    zoned: true,
  },
  {
    kind: "date",
    re: new RegExp(
      `^(${DAY},? )?\\d{1,2} ${MONTH}( \\d{4})?$|^${DAY} \\d{1,2}$|^(Today|Tomorrow|Yesterday)$`,
      "i",
    ),
    helper: "formatDay",
    type: "string",
    // Drawn as the sample is: a weekday before it, the month's whole name, the year left out.
    call: (x, sample) => {
      const s = String(sample ?? "");
      // A day without its month (Mon 7, Today) is words the operation gives: formatDay always
      // names the month.
      if (sample !== undefined && !new RegExp(`\\d ${MONTH}`, "i").test(s)) return x;
      const opts = dayOptions(s);
      return opts.length ? `formatDay(${x}, { ${opts.join(", ")} })` : `formatDay(${x})`;
    },
  },
  {
    kind: "time",
    re: new RegExp(`^${CLOCK}$`, "i"),
    helper: "formatClock",
    type: "string",
    call: (x) => `formatClock(${x}, timeZone)`,
    zoned: true,
  },
  { kind: "count", re: /^\d+$/, helper: null, type: "number", call: (x) => x },
];

export function classifyText(name, text) {
  const n = String(name ?? "").trim();
  if (KEY.test(n)) return { kind: "key", key: n };
  const keyed = n.match(KEYED);
  if (keyed) return { kind: "keyed", key: keyed[1], template: keyed[2] };
  const braces = n.match(/^\{([A-Za-z_][\w.]*)\}$/);
  const sample = String(text ?? "").trim();
  const data = DATA.find((d) => d.re.test(sample));
  if (braces) return { kind: "data", field: braces[1], data: data ?? null };
  if (data) return { kind: "data", field: n, data };
  if (sample === "" || !/[\p{L}\p{N}]/u.test(sample)) return { kind: "mark", text: sample };
  return { kind: "words" };
}

export function createContext(doc, opts) {
  return {
    doc,
    opts,
    faults: [],
    imports: new Map(),
    typeImports: new Map(),
    props: new Map(),
    holes: new Map(),
    given: new Set(),
    givenUsed: new Set(),
    // Layers filled with a picture: layer id -> the picture's hash in the file.
    pictures: new Map(),
    // What the part's own link says its layers are (Semantics: in its notes), by layer name.
    semantics: new Map(),
    semanticsUsed: new Set(),
    // Lines of the part's function before it returns (a heading's element, by its level).
    statements: [],
    // A screen's data props as they are added (lists.mjs: a row's own props become its fields),
    // the ones a list took (variant:prop), and each prop's sample by the frame it was drawn in.
    propLog: [],
    rowed: new Set(),
    samples: new Map(),
    shown: [],
    words: new Map(),
    names: new Set(),
    platform: opts.platform ?? "web",
    roles:
      opts.platform === "native"
        ? (opts.nativeRoles ?? tokens.nativeColours())
        : (opts.webRoles ?? tokens.webColours()),
    // The phone's shadows are the theme's own (theme.shadow), read when a layer has one.
    shadows: opts.platform === "native" ? (opts.nativeShadows ?? null) : null,
    // The layers a press lands on (--press), by layer name; "root" is the part itself. One given
    // a name (root=onPress) takes only the handler, a prop of that name (the part's API is named
    // for what it does, not for its layer).
    press: new Set(
      String(opts.press ?? "")
        .split(",")
        .filter(Boolean)
        .map((p) => p.split("=")[0]),
    ),
    pressNames: new Map(
      String(opts.press ?? "")
        .split(",")
        .filter((p) => p.includes("="))
        .map((p) => p.split("=")),
    ),
    // The text layers a person types in (--edit), by layer name: each takes its field from a prop.
    edit: new Set(
      String(opts.edit ?? "")
        .split(",")
        .filter(Boolean),
    ),
    // The layers on a screen drawn by hand (--draw), by layer name: each is a place, as a drawing is.
    draw: new Set(
      String(opts.draw ?? "")
        .split(",")
        .filter(Boolean),
    ),
    // The words a screen draws only when their data is given (--optional, by word key): data a
    // later stage gives, left out until then.
    optional: new Set(
      String(opts.optional ?? "")
        .split(",")
        .filter(Boolean),
    ),
    // The props of the parts inside that this part cannot leave out (--needs).
    needs: new Set(
      String(opts.needs ?? "")
        .split(",")
        .filter(Boolean),
    ),
  };
}

function fault(ctx, kind, n, message) {
  const id = n?.id ?? null;
  const key = `${kind}|${id}|${message}`;
  if (ctx.faults.some((f) => f.key === key)) return;
  ctx.faults.push({
    key,
    kind,
    id,
    path: id === null ? ctx.doc.file : pathOf(ctx.doc, id),
    message,
    file: ctx.doc.file,
  });
}

function addImport(ctx, from, name, type = false) {
  const map = type ? ctx.typeImports : ctx.imports;
  if (!map.has(from)) map.set(from, new Set());
  map.get(from).add(name);
}

/**
 * A prop of the generated component, made unique. On a screen, data (def.unique) is one prop a
 * layer: two rows' {title} are two props, which a list then makes one field of its rows; the same
 * layer drawn in another state (another frame of the screen) is the same prop.
 */
function addProp(ctx, wanted, def) {
  if (def.unique) return addScreenProp(ctx, wanted, def);
  let name = camel(wanted);
  // A property named for an attribute Biome checks on every element (role: an ARIA role) is the
  // part's own: PartyCard's role is partyRole (its link writes partyRole={role}).
  if (CHECKED_ATTRS.has(name) && ctx.setName)
    name = camel(`${ctx.setName.match(/^[A-Z][a-z0-9]*/)?.[0] ?? ""} ${wanted}`);
  if (
    ctx.props.has(name) &&
    JSON.stringify(ctx.props.get(name).sig) === JSON.stringify(def.sig ?? def.type)
  )
    return name;
  for (let i = 2; ctx.props.has(name) || RESERVED.has(name) || ctx.stateNames?.has(name); i++)
    name = `${camel(wanted)}${i}`;
  ctx.props.set(name, { ...def, sig: def.sig ?? def.type });
  return name;
}
/** A screen's data prop: unique within the frame being built, shared across its states. */
function addScreenProp(ctx, wanted, def) {
  const at = ctx.variantAt ?? 0;
  ctx.usedIn ??= new Map();
  if (!ctx.usedIn.has(at)) ctx.usedIn.set(at, new Set());
  const used = ctx.usedIn.get(at);
  const base = camel(wanted);
  // The same state at the other width (a phone frame's desk frame), drawn at once with this one
  // (each hidden at the other's width): a name it gave other data is another layer's, which this
  // one cannot share (the desk's finished stocktakes and the phone's differences to check).
  const frames = ctx.screenFrames ?? [];
  const here = frames[at];
  const twin = here?.values.breakpoint
    ? frames.findIndex(
        (f, j) =>
          j < at &&
          (f.state ?? null) === (here.state ?? null) &&
          f.values.breakpoint &&
          f.values.breakpoint !== here.values.breakpoint,
      )
    : -1;
  const elsewhere = (n) =>
    twin >= 0 &&
    def.sample !== undefined &&
    ctx.samples?.get(twin)?.has(n) &&
    JSON.stringify(ctx.samples.get(twin).get(n)) !== JSON.stringify(def.sample);
  let name = base;
  for (let i = 2; ; i++) {
    const known = ctx.props.get(name);
    const free =
      !used.has(name) &&
      !elsewhere(name) &&
      !RESERVED.has(name) &&
      !ctx.stateNames?.has(name) &&
      (!known ||
        (JSON.stringify(known.sig) === JSON.stringify(def.sig ?? def.type) &&
          (known.helper ?? null) === (def.helper ?? null)));
    if (free) break;
    name = `${base}${i}`;
  }
  used.add(name);
  const { unique: _unique, sample, ...rest } = def;
  if (!ctx.props.has(name))
    ctx.props.set(name, { ...rest, wanted: base, sig: def.sig ?? def.type });
  ctx.propLog?.push(name);
  if (sample !== undefined) {
    ctx.samples ??= new Map();
    if (!ctx.samples.has(at)) ctx.samples.set(at, new Map());
    ctx.samples.get(at).set(name, sample);
  }
  return name;
}

/**
 * Builds a frame's children in order, each knowing the props its build added (for lists). With
 * slot (a part's slot, "Part:slot"), one instance of a part the slot holds a list of elsewhere is
 * a list of one.
 */
function buildKids(ctx, kids, each, slot = null) {
  const out = [];
  for (const [i, k] of kids.entries()) {
    const mark = ctx.propLog.length;
    const child = each(k, i);
    if (child) {
      child.added = ctx.propLog
        .slice(mark)
        .filter((p) => !ctx.rowed.has(`${ctx.variantAt ?? 0}:${p}`));
      out.push(child);
    }
  }
  if (slot && out.length === 1 && out[0].tag === "part" && ctx.listSlots?.size) {
    const inst = node(ctx.doc, out[0].id);
    const name = inst?.type === "instance" ? componentOf(ctx.doc, inst)?.name : null;
    if (name && ctx.listSlots.has(`${slot}:${name}`)) return groupRows(ctx, out, { one: true });
  }
  return groupRows(ctx, out);
}

/**
 * The slots that hold a list somewhere in these layers: "Part:slot:Row" for a slot of Part that
 * holds two instances or more of Row in some instance of Part, or none in one and some in another
 * (a day's visits). Never a control's (a header's buttons).
 */
export function listSlotsIn(doc, roots) {
  const slots = new Map();
  const seen = new Set();
  const walk = (n, owner) => {
    if (!n || seen.has(n.id)) return;
    seen.add(n.id);
    const own = n.type === "instance" ? (componentOf(doc, n)?.name ?? owner) : owner;
    const slot =
      n.prop_refs?.slot ??
      (n.overrides?.includes("slot") ? node(doc, n.mirrorOf)?.prop_refs?.slot : undefined);
    const kids = children(doc, n).filter((k) => k.visible !== false);
    if (slot && owner) {
      const key = `${owner}:${slot}`;
      if (!slots.has(key)) slots.set(key, { names: new Set(), counts: new Set(), mixed: false });
      const s = slots.get(key);
      s.counts.add(kids.length);
      for (const k of kids)
        if (k.type === "instance") s.names.add(componentOf(doc, k)?.name);
        else s.mixed = true;
    }
    for (const k of kids) walk(k, own);
  };
  for (const r of roots) walk(r, null);
  const out = new Set();
  for (const [key, s] of slots) {
    const [name] = [...s.names];
    if (s.mixed || s.names.size !== 1 || CONTROL.test(name ?? "")) continue;
    const counts = [...s.counts];
    if (counts.some((c) => c >= 2) || (counts.includes(0) && counts.some((c) => c >= 1)))
      out.add(`${key}:${name}`);
  }
  return out;
}

const CHECKED_ATTRS = new Set(["role"]);
const RESERVED = new Set([
  "t",
  "cn",
  "currency",
  "timeZone",
  "styles",
  "theme",
  "key",
  "ref",
  "class",
  "default",
  // JavaScript's reserved words: a prop is destructured by its name, so it cannot be one (a
  // shift's "Break" was `break`, 2026-12-15).
  "break",
  "case",
  "catch",
  "const",
  "continue",
  "debugger",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "instanceof",
  "let",
  "new",
  "null",
  "return",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

// ---- pixels and sizes

const px = (v) => Math.round(v * 100) / 100;
function sizeCls(prefix, v) {
  if (typeof v !== "number" || Number.isNaN(v)) return null;
  const p = px(v);
  if (p === 1) return `${prefix}-px`;
  if (Number.isInteger(p)) return `${prefix}-${p % 4 === 0 ? p / 4 : String(p / 4)}`;
  return `${prefix}-[${p}px]`;
}

// ---- a screen drawn only at a desk's width

/**
 * A web screen whose frames are all a desk's (no --phone): on a phone a row of its controls (a
 * search and its filters) wraps, and a control or row of them drawn at a fixed width of 160 or
 * more fills the row, so nothing runs off the side (the exercise bank's filters ran past a
 * phone's edge, 2026-12-11). A screen with a phone frame draws the phone's own layout instead.
 */
export function deskOnly(ctx) {
  return (
    ctx.mode === "screen" &&
    ctx.platform !== "native" &&
    Boolean(ctx.frameWidths?.length) &&
    ctx.frameWidths.every((w) => w === "desktop")
  );
}

/** A fixed width a phone cannot hold beside another (160 or more): it fills the row there. */
const PHONE_FILLS = 160;

/** The parts a person fills in or presses (a field, a dropdown, a button). */
const FIELD_OR_BUTTON = /(^|\/ )(Input|Textarea|Select|SelectTrigger|Combobox|DatePicker|Button)\b/;

/** A control in a row of controls, or the row itself: drawn at a fixed width, it fills its row on a phone. */
function fillsOnPhone(doc, n) {
  const parent = doc.resolved?.get(n.parent) ?? doc.nodes?.[n.parent];
  return (
    (isControl(doc, n) && rowOfControls(doc, parent)) ||
    rowOfControls(doc, n) ||
    Boolean(slotOfControls(doc, n))
  );
}

function isControl(doc, n) {
  return n?.type === "instance" && FIELD_OR_BUTTON.test(componentOf(doc, n)?.name ?? "");
}

/** A row of controls: two or more side by side (a list's search and its filters). */
function rowOfControls(doc, frame) {
  if (frame?.layout?.mode !== "horizontal" || frame.layout.wrap) return false;
  return children(doc, frame).filter((k) => k.visible !== false && isControl(doc, k)).length >= 2;
}

/** The part's slot that is its own first layer and holds a row of controls, if any. */
function slotOfControls(doc, n) {
  return n?.type === "instance"
    ? slotFrames(doc, n).find((m) => m.parent === n.id && rowOfControls(doc, m))
    : undefined;
}

// ---- web tokens for one layer

function layoutTokens(ctx, n) {
  const out = [];
  const L = n.layout;
  const b = n.bound ?? {};
  if (!L) return out;
  if (ctx.platform === "native") return nativeLayout(ctx, n);
  if (L.mode === "grid") {
    out.push("grid");
    const cols = L.column_tracks?.length ? L.column_tracks : null;
    if (cols?.some((t) => typeof t !== "object" || t.sizing !== "flex")) {
      out.push(
        `grid-cols-[${cols.map((t) => (typeof t === "number" ? `${t}px` : typeof t === "object" ? (t.sizing === "fixed" ? `${t.value}px` : t.sizing === "flex" ? `${t.value ?? 1}fr` : "auto") : String(t))).join("_")}]`,
      );
    } else out.push(`grid-cols-${L.grid_columns}`);
  } else out.push(...(L.mode === "vertical" ? ["flex", "flex-col"] : ["flex"]));
  if (L.wrap && L.mode !== "grid") out.push("flex-wrap");
  else if (deskOnly(ctx) && rowOfControls(ctx.doc, n)) out.push("max-md:flex-wrap");
  const spaced =
    L.main_align === "spaceBetween" ||
    L.main_align === "spaceAround" ||
    L.main_align === "spaceEvenly";
  const gap = spaced ? null : tokens.space(ctx.doc, L.gap, b.gap);
  if (gap?.fault) fault(ctx, "raw-value", n, `gap: ${gap.fault}`);
  const wrapped = L.wrap || L.mode === "grid";
  const cross = wrapped
    ? tokens.space(ctx.doc, L.cross_gap, b.crossGap ?? b.counterAxisSpacing)
    : null;
  if (cross?.fault) fault(ctx, "raw-value", n, `row gap: ${cross.fault}`);
  if (wrapped && gap?.step && cross?.step && gap.step !== cross.step) {
    const [x, y] = L.mode === "vertical" ? [cross, gap] : [gap, cross];
    if (x.step !== "0") out.push(`gap-x-${x.step}`);
    if (y.step !== "0") out.push(`gap-y-${y.step}`);
  } else if (gap?.step && gap.step !== "0") out.push(`gap-${gap.step}`);
  out.push(...paddingTokens(ctx, n));
  const main = {
    min: null,
    center: "justify-center",
    max: "justify-end",
    spaceBetween: "justify-between",
    spaceAround: "justify-around",
    spaceEvenly: "justify-evenly",
  }[L.main_align];
  if (main) out.push(main);
  const crossAlign = {
    min: "items-start",
    center: "items-center",
    max: "items-end",
    baseline: "items-baseline",
  }[L.cross_align];
  if (crossAlign && L.mode !== "grid") out.push(crossAlign);
  return out;
}

function paddingSides(ctx, n) {
  const [t, r, bt, l] = n.layout.padding ?? [0, 0, 0, 0];
  const b = n.bound ?? {};
  const side = (v, ...keys) => {
    const id = keys.map((k) => b[k]).find(Boolean);
    const s = tokens.space(ctx.doc, v, id);
    if (s.fault) fault(ctx, "raw-value", n, `padding: ${s.fault}`);
    return s;
  };
  return {
    t: side(t, "paddingTop", "paddingVertical"),
    r: side(r, "paddingRight", "paddingHorizontal"),
    b: side(bt, "paddingBottom", "paddingVertical"),
    l: side(l, "paddingLeft", "paddingHorizontal"),
  };
}

function paddingTokens(ctx, n) {
  const p = paddingSides(ctx, n);
  const s = (x) => x.step ?? "0";
  const out = [];
  if (s(p.t) === s(p.b) && s(p.l) === s(p.r) && s(p.t) === s(p.l)) {
    if (s(p.t) !== "0") out.push(`p-${s(p.t)}`);
    return out;
  }
  if (s(p.l) === s(p.r)) {
    if (s(p.l) !== "0") out.push(`px-${s(p.l)}`);
  } else {
    if (s(p.l) !== "0") out.push(`pl-${s(p.l)}`);
    if (s(p.r) !== "0") out.push(`pr-${s(p.r)}`);
  }
  if (s(p.t) === s(p.b)) {
    if (s(p.t) !== "0") out.push(`py-${s(p.t)}`);
  } else {
    if (s(p.t) !== "0") out.push(`pt-${s(p.t)}`);
    if (s(p.b) !== "0") out.push(`pb-${s(p.b)}`);
  }
  return out;
}

/** A layer's sizing each way (hug, fill, fixed); a layer that says nothing is fixed, a text as it resizes. */
export function sizingOf(n) {
  const c = n.child_layout ?? {};
  const text = n.type === "text";
  const h = c.sizing_h ?? (text && n.auto_resize === "width" ? "hug" : "fixed");
  const v =
    c.sizing_v ??
    (text && (n.auto_resize === "width" || n.auto_resize === "height") ? "hug" : "fixed");
  return { h, v };
}

/** How a layer sizes in its parent's auto layout. */
/**
 * A layer whose proportions the design locks (a photo held to 3:4) keeps them: its height follows
 * its width (an aspect ratio), not the height its sample was drawn at.
 */
function sizeTokens(ctx, n, parentLayout, isRoot) {
  const out = sizeTokensOf(ctx, n, parentLayout, isRoot);
  const s = sizingOf(n);
  if (
    isRoot ||
    n.constrain_proportions !== true ||
    !(n.width > 0 && n.height > 0) ||
    (s.h === "fill" && s.v === "fill")
  )
    return out;
  const native = ctx.platform === "native";
  const [w, h] = ratioOf(n.width, n.height);
  const tall = native ? /^(height|minHeight|maxHeight):/ : /^(h|min-h|max-h|md:h)-/;
  const grow = native ? /^(flex:1|minHeight:0)$/ : /^(flex-1|min-h-0)$/;
  // In a column the height is what the ratio sets, so the layer no longer grows into it.
  const vertical = parentLayout?.mode === "vertical";
  return [
    ...out.filter((t) => !tall.test(t) && !(vertical && grow.test(t))),
    native ? `aspectRatio:${w} / ${h}` : `aspect-[${w}/${h}]`,
  ];
}

/** A width and height as their smallest whole ratio (171 by 228 is 3 by 4), else as drawn. */
function ratioOf(width, height) {
  const W = Math.round(width);
  const H = Math.round(height);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const g = gcd(W, H) || 1;
  return [W / g, H / g];
}

/** A component with the other variants of its set, or alone. */
function everyVariant(doc, n) {
  const set = n.parent != null ? doc.nodes[n.parent] : null;
  return set?.type === "componentSet" ? children(doc, set) : [n];
}

function sizeTokensOf(ctx, n, parentLayout, isRoot) {
  const out = [];
  const c = { ...(n.child_layout ?? {}), sizing_h: sizingOf(n).h, sizing_v: sizingOf(n).v };
  const native = ctx.platform === "native";
  if (isRoot) {
    // A part of a fixed height keeps it on the phone too (a key, a step of a track); its width is
    // its place's.
    if (native) {
      // A phone screen one of whose layers fills its height (its body between the header and the
      // action bar) fills its place, so the bar sits at the foot of the phone. So does a page that
      // fills its place and centres what it holds (a kiosk's PIN pad, in the middle of the tablet).
      if (ctx.mode === "screen")
        return (n.layout?.mode === "vertical" &&
          children(ctx.doc, n).some((k) => k.visible !== false && sizingOf(k).v === "fill")) ||
          (sizingOf(n).v === "fill" && ["center", "max"].includes(n.layout?.main_align))
          ? ["flex:1"]
          : [];
      // A part that hugs its height but is never shorter than a floor (a notice's 56, whether or
      // not it has an action) keeps the floor, as on the web.
      if (c.sizing_v !== "fixed" || ctx.mode !== "component" || typeof n.height !== "number")
        return c.min_h != null && ctx.mode === "component" ? [`minHeight:${px(c.min_h)}`] : [];
      // A part one of whose layers fills its height (an app's frame: the screen between its bars)
      // is as tall as its place: the design can only draw that at a phone's height.
      const fills =
        n.layout?.mode === "vertical" &&
        children(ctx.doc, n).some((k) => k.visible !== false && sizingOf(k).v === "fill");
      return fills ? ["flex:1"] : [`height:${px(n.height)}`];
    }
    if (c.sizing_h === "hug" || (!c.sizing_h && n.layout && n.layout.mode)) {
      if (c.sizing_h === "hug") out.push("w-fit");
      // As with its height: a part that hugs its words but is never narrower than a floor (a
      // tab a finger presses) keeps the floor.
      if (c.sizing_h === "hug" && c.min_w != null && ctx.mode === "component")
        out.push(sizeCls("min-w", c.min_w));
    }
    // A part with nothing in it in any of its variants (a bar, a mark) has only its own width:
    // where it is placed without one (inside another part, which leaves a part to size itself),
    // it would have none.
    if (
      c.sizing_h === "fixed" &&
      ctx.mode === "component" &&
      typeof n.width === "number" &&
      everyVariant(ctx.doc, n).every((v) => !children(ctx.doc, v).some((k) => k.visible !== false))
    )
      out.push(sizeCls("w", n.width), "shrink-0");
    if (c.sizing_v === "fixed" && ctx.mode === "component") out.push(sizeCls("h", n.height));
    // A part that hugs its height but is never shorter than a floor (a row a finger presses, a
    // table's cell) keeps the floor.
    else if (c.min_h != null && ctx.mode === "component") out.push(sizeCls("min-h", c.min_h));
    return out;
  }
  if (c.absolute) return out;
  const mode = parentLayout?.mode;
  const horizontal = mode === "horizontal";
  const vertical = mode === "vertical";
  const grid = mode === "grid";
  const minmax = [];
  if (c.min_w != null) minmax.push(native ? `minWidth:${c.min_w}` : sizeCls("min-w", c.min_w));
  if (c.max_w != null) minmax.push(native ? `maxWidth:${c.max_w}` : sizeCls("max-w", c.max_w));
  if (c.min_h != null) minmax.push(native ? `minHeight:${c.min_h}` : sizeCls("min-h", c.min_h));
  if (c.max_h != null) minmax.push(native ? `maxHeight:${c.max_h}` : sizeCls("max-h", c.max_h));
  if (native) {
    const w = c.sizing_h ?? "fixed";
    const h = c.sizing_v ?? "fixed";
    if (horizontal) {
      if (w === "fill") out.push("flex:1", "minWidth:0");
      else if (w === "fixed") out.push(`width:${px(n.width)}`, "flexShrink:0");
      if (h === "fill") out.push('alignSelf:"stretch"');
      else if (h === "fixed") out.push(`height:${px(n.height)}`);
    } else if (vertical) {
      if (h === "fill") out.push("flex:1", "minHeight:0");
      else if (h === "fixed") out.push(`height:${px(n.height)}`, "flexShrink:0");
      if (w === "fill") out.push('alignSelf:"stretch"');
      else if (w === "fixed") out.push(`width:${px(n.width)}`);
    } else {
      if (w === "fixed") out.push(`width:${px(n.width)}`);
      if (h === "fixed") out.push(`height:${px(n.height)}`);
    }
    return [...out, ...minmax].filter(Boolean);
  }
  const w = c.sizing_h;
  let h = c.sizing_v;
  // On a screen, a layout part (one that holds slots: a record's layout) drawn at a fixed height is
  // as tall as what it holds: the frame's height is its sample's, and the part's own height (a
  // preview's) gives way. Said with the part's own variant (desk:), so it replaces the part's
  // height where the two are merged; md: came earlier in the stylesheet and lost to it.
  if (ctx.mode === "screen" && vertical && h === "fixed" && n.type === "instance") {
    const props = componentOf(ctx.doc, n)?.comp?.props ?? {};
    if (Object.values(props).some((d) => d?.type === "slot")) {
      h = "hug";
      out.push("desk:h-auto");
    }
  }
  if (grid) {
    if (c.grid_column_span > 1) out.push(`col-span-${c.grid_column_span}`);
    if (c.grid_row_span > 1) out.push(`row-span-${c.grid_row_span}`);
    if (w === "fixed") out.push(sizeCls("w", n.width));
    if (h === "fixed") out.push(sizeCls("h", n.height));
    if (w === "hug") out.push("justify-self-start");
  } else if (horizontal) {
    if (w === "fill") out.push("min-w-0", "flex-1");
    else if (w === "fixed") {
      out.push(sizeCls("w", n.width), "shrink-0");
      if (deskOnly(ctx) && n.width >= PHONE_FILLS && fillsOnPhone(ctx.doc, n))
        out.push("max-md:w-full");
    }
    // A hugging layer in a row that wraps is never wider than the row (its text wraps).
    else out.push("shrink-0", ...(parentLayout?.wrap ? ["max-w-full"] : []));
    if (h === "fill") out.push("self-stretch");
    else if (h === "fixed") out.push(sizeCls("h", n.height));
  } else if (vertical) {
    if (h === "fill") out.push("min-h-0", "flex-1");
    else if (h === "fixed") out.push(sizeCls("h", n.height), "shrink-0");
    if (w === "fill") out.push("self-stretch");
    else if (w === "fixed") {
      out.push(sizeCls("w", n.width));
      if (deskOnly(ctx) && n.width >= PHONE_FILLS && fillsOnPhone(ctx.doc, n))
        out.push("max-md:w-full");
    }
  } else {
    if (w === "fixed") out.push(sizeCls("w", n.width));
    if (h === "fixed") out.push(sizeCls("h", n.height));
  }
  return [...out, ...minmax].filter(Boolean);
}

const SHADOWS = [
  ["shadow-2xs", [[0, 1, 0, 0, 0.05]]],
  ["shadow-xs", [[0, 1, 2, 0, 0.05]]],
  [
    "shadow-sm",
    [
      [0, 1, 3, 0, 0.1],
      [0, 1, 2, -1, 0.1],
    ],
  ],
  [
    "shadow-md",
    [
      [0, 4, 6, -1, 0.1],
      [0, 2, 4, -2, 0.1],
    ],
  ],
  [
    "shadow-lg",
    [
      [0, 10, 15, -3, 0.1],
      [0, 4, 6, -4, 0.1],
    ],
  ],
  [
    "shadow-xl",
    [
      [0, 20, 25, -5, 0.1],
      [0, 8, 10, -6, 0.1],
    ],
  ],
  ["shadow-2xl", [[0, 25, 50, -12, 0.25]]],
];

/** The Theme mode a component pins its own layer to ("light" or "dark"), or null. */
function themePin(doc, n) {
  if (n.type !== "component" || !n.var_modes) return null;
  for (const c of doc.json?.variables?.collections ?? []) {
    if (c.name !== "Theme") continue;
    const key = Object.keys(n.var_modes).find((k) => k === c.id || k.endsWith(`:${c.id}`));
    const mode =
      key &&
      c.modes?.find((m) => m.id === n.var_modes[key] || n.var_modes[key].endsWith(`:${m.id}`));
    if (mode && /^(light|dark)$/i.test(mode.name)) return mode.name.toLowerCase();
  }
  return null;
}

function surfaceTokens(ctx, n, { text = false } = {}) {
  const out = [];
  const native = ctx.platform === "native";
  const b = n.bound ?? {};
  const fills = (n.fills ?? []).filter((f) => f.visible !== false);
  // A picture over a Theme role (a Photo's tile): the role shows until the picture is there.
  const backed =
    fills.length === 2 && fills[0].type === "solid" && fills[1].type === "image" && !text;
  if (fills.length > 1 && !backed)
    fault(ctx, "raw-value", n, `${fills.length} fills: a layer takes one Theme role`);
  for (const f of backed ? fills : fills.slice(-1)) {
    // A picture is data: the part takes it as a prop (the sample is exported beside the file).
    if (f.type === "image") {
      ctx.pictures.set(n.id, f.image);
      out.push(...(native ? ['overflow:"hidden"'] : ["bg-cover", "bg-center"]));
    } else if (f.type !== "solid")
      fault(ctx, "raw-value", n, `${f.type} fill: a layer takes one Theme role`);
    else {
      const id = b.fill ?? b["fills/0/color"];
      if (native) {
        const c = tokens.nativeColour(ctx.doc, id, ctx.roles, f);
        if (c.fault)
          fault(
            ctx,
            c.fault.startsWith("raw") ? "raw-value" : "missing-role",
            n,
            `${text ? "text colour" : "fill"}: ${c.fault}`,
          );
        else out.push(`${text ? "color" : "backgroundColor"}:${c.expr}`);
      } else {
        const c = tokens.webColour(ctx.doc, id, ctx.roles, f);
        if (c.fault)
          fault(
            ctx,
            c.fault.startsWith("raw") ? "raw-value" : "missing-role",
            n,
            `${text ? "text colour" : "fill"}: ${c.fault}`,
          );
        else out.push(`${text ? "text" : "bg"}-${c.role}`);
      }
      if (f.opacity !== undefined && f.opacity < 1 && f.opacity > 0)
        fault(
          ctx,
          "raw-value",
          n,
          `fill at ${Math.round(f.opacity * 100)}%: bind the role at that opacity`,
        );
    }
  }
  if (text) return out;
  const strokes = (n.strokes ?? []).filter((s) => s.visible !== false);
  // A stroke with no settings saved is FigCraft's default: 1, inside.
  const st = n.stroke ?? (strokes.length ? { weight: 1, align: "inside" } : null);
  if (strokes.length && st && st.weight > 0) {
    const s = strokes[0];
    const sides = st.sides ?? [st.weight, st.weight, st.weight, st.weight];
    const names = ["t", "r", "b", "l"];
    const nativeNames = ["Top", "Right", "Bottom", "Left"];
    const all = sides.every((x) => x === sides[0]);
    const width = (w) =>
      w === 1 ? "" : w === 2 ? "-2" : w === 4 ? "-4" : w === 8 ? "-8" : `-[${w}px]`;
    if (native) {
      if (all) out.push(`borderWidth:${sides[0]}`);
      else
        sides.forEach((w, i) => {
          if (w) out.push(`border${nativeNames[i]}Width:${w}`);
        });
      const c = tokens.nativeColour(ctx.doc, b.stroke ?? b["strokes/0/color"], ctx.roles, s);
      if (c.fault)
        fault(
          ctx,
          c.fault.startsWith("raw") ? "raw-value" : "missing-role",
          n,
          `stroke: ${c.fault}`,
        );
      else out.push(`borderColor:${c.expr}`);
      if (st.dashes?.length) out.push('borderStyle:"dashed"');
    } else {
      // An inside stroke the frame's layout leaves out (strokesIncluded off) is drawn over its
      // padding and takes no room: an inset ring, where a border would push the content in.
      const over =
        all &&
        !st.dashes?.length &&
        n.layout?.strokes_included === false &&
        (st.align ?? "inside") === "inside";
      if (over) out.push(`inset-ring${sides[0] === 1 ? "" : `-${sides[0]}`}`);
      else if (all) out.push(`border${width(sides[0])}`);
      else
        sides.forEach((w, i) => {
          if (w) out.push(`border-${names[i]}${width(w)}`);
        });
      const c = tokens.webColour(ctx.doc, b.stroke ?? b["strokes/0/color"], ctx.roles, s);
      if (c.fault)
        fault(
          ctx,
          c.fault.startsWith("raw") ? "raw-value" : "missing-role",
          n,
          `stroke: ${c.fault}`,
        );
      else out.push(`${over ? "inset-ring" : "border"}-${c.role}`);
      if (st.dashes?.length) out.push("border-dashed");
    }
  }
  const radii = n.corners?.radii;
  if (radii?.some((r) => r > 0)) {
    const same = radii.every((r) => r === radii[0]);
    if (same) {
      const r =
        n.type === "ellipse"
          ? { cls: "full", value: 9999 }
          : tokens.corner(ctx.doc, radii[0], b.cornerRadius);
      if (r.fault) fault(ctx, "raw-value", n, `corner: ${r.fault}`);
      if (r.cls)
        out.push(native ? `borderRadius:${r.value >= 999 ? 9999 : r.value}` : `rounded-${r.cls}`);
    } else {
      const keys = ["topLeftRadius", "topRightRadius", "bottomRightRadius", "bottomLeftRadius"];
      const web = ["tl", "tr", "br", "bl"];
      const nat = [
        "borderTopLeftRadius",
        "borderTopRightRadius",
        "borderBottomRightRadius",
        "borderBottomLeftRadius",
      ];
      radii.forEach((v, i) => {
        if (!v) return;
        const r = tokens.corner(ctx.doc, v, b[keys[i]] ?? b.cornerRadius);
        if (r.fault) fault(ctx, "raw-value", n, `corner: ${r.fault}`);
        else out.push(native ? `${nat[i]}:${r.value}` : `rounded-${web[i]}-${r.cls}`);
      });
    }
  } else if (n.type === "ellipse") out.push(native ? "borderRadius:9999" : "rounded-full");
  const effects = (n.effects ?? []).filter((e) => e.visible !== false);
  const ring =
    effects.length === 1 &&
    !effects[0].radius &&
    !effects[0].offset?.[0] &&
    !effects[0].offset?.[1] &&
    effects[0].spread > 0
      ? effects[0]
      : null;
  if (ring) {
    // A shadow with no blur and no offset is a ring: inside (innerShadow) or out.
    const inset = ring.type === "innerShadow" ? "inset-" : "";
    const c = native ? null : tokens.webColour(ctx.doc, b["effects/0/color"], ctx.roles, ring);
    if (native) fault(ctx, "native-token", n, "a ring: native-base has no ring");
    else if (c.fault)
      fault(ctx, c.fault.startsWith("raw") ? "raw-value" : "missing-role", n, `ring: ${c.fault}`);
    else {
      // FigCraft draws an inner shadow from the outer edge, over an inside stroke; CSS draws an
      // inset ring inside the border, so the stroke's width is taken off.
      const under =
        ring.type === "innerShadow" && (n.strokes ?? []).some((s) => s.visible !== false)
          ? (n.stroke?.weight ?? 1)
          : 0;
      const w = Math.max(ring.spread - under, 0);
      if (w) out.push(`${inset}ring${w === 1 ? "" : `-${w}`}`, `${inset}ring-${c.role}`);
    }
  } else if (effects.length) {
    if (effects.some((e) => e.type !== "dropShadow"))
      fault(ctx, "effect", n, `${effects.map((e) => e.type).join(", ")}`);
    else {
      const got = effects.map((e) => [
        e.offset?.[0] ?? 0,
        e.offset?.[1] ?? 0,
        e.radius ?? 0,
        e.spread ?? 0,
        Math.round((e.color?.a ?? 0) * 100) / 100,
      ]);
      const close = (s) =>
        s.length === got.length &&
        s.every((x, i) => x.every((v, j) => Math.abs(v - got[i][j]) < 0.02));
      // The phone's theme names its own shadows (theme.shadow), each one shadow deep.
      if (native) ctx.shadows ??= tokens.nativeShadows();
      const own = native ? [...ctx.shadows].find(([, s]) => close([s])) : null;
      const hit = native ? null : SHADOWS.find(([, s]) => close(s));
      if (own) out.push(`boxShadow:theme.shadow.${own[0]}`);
      else if (native)
        fault(
          ctx,
          "effect",
          n,
          `shadow ${JSON.stringify(got)} is none of native-base's shadows (theme.shadow)`,
        );
      else if (!hit)
        fault(ctx, "effect", n, `shadow ${JSON.stringify(got)} is none of the theme's shadows`);
      else if (!native) out.push(hit[0]);
      else fault(ctx, "native-token", n, `${hit[0]}: native-base has no shadow`);
    }
  }
  if (n.opacity !== undefined && n.opacity < 1) {
    const o = Math.round(n.opacity * 100);
    out.push(native ? `opacity:${o / 100}` : o % 5 === 0 ? `opacity-${o}` : `opacity-[${o / 100}]`);
  }
  if (n.clip && n.layout) out.push(native ? 'overflow:"hidden"' : "overflow-hidden");
  return out;
}

function nativeLayout(ctx, n) {
  const L = n.layout;
  const b = n.bound ?? {};
  const out = [];
  if (L.mode === "grid") {
    fault(ctx, "native-token", n, "grid layout: React Native has no grid");
    return out;
  }
  out.push(L.mode === "vertical" ? 'flexDirection:"column"' : 'flexDirection:"row"');
  if (L.wrap) out.push('flexWrap:"wrap"');
  const named = {
    4: "theme.space.xs",
    8: "theme.space.sm",
    16: "theme.space.md",
    24: "theme.space.lg",
  };
  const sp = (v, id, what) => {
    const s = tokens.space(ctx.doc, v, id);
    if (s.fault) {
      fault(ctx, "raw-value", n, `${what}: ${s.fault}`);
      return null;
    }
    return s.value ? (named[s.value] ?? String(s.value)) : null;
  };
  const spaced = ["spaceBetween", "spaceAround", "spaceEvenly"].includes(L.main_align);
  const gap = spaced ? null : sp(L.gap, b.gap, "gap");
  if (gap) out.push(`gap:${gap}`);
  const [t, r, bt, l] = L.padding ?? [0, 0, 0, 0];
  const pt = sp(t, b.paddingTop ?? b.paddingVertical, "padding");
  const pr = sp(r, b.paddingRight ?? b.paddingHorizontal, "padding");
  const pb = sp(bt, b.paddingBottom ?? b.paddingVertical, "padding");
  const pl = sp(l, b.paddingLeft ?? b.paddingHorizontal, "padding");
  if (pt === pb && pl === pr && pt === pl) {
    if (pt) out.push(`padding:${pt}`);
  } else {
    if (pl === pr) pl && out.push(`paddingHorizontal:${pl}`);
    else {
      if (pl) out.push(`paddingLeft:${pl}`);
      if (pr) out.push(`paddingRight:${pr}`);
    }
    if (pt === pb) pt && out.push(`paddingVertical:${pt}`);
    else {
      if (pt) out.push(`paddingTop:${pt}`);
      if (pb) out.push(`paddingBottom:${pb}`);
    }
  }
  const main = {
    center: "center",
    max: "flex-end",
    spaceBetween: "space-between",
    spaceAround: "space-around",
    spaceEvenly: "space-evenly",
  }[L.main_align];
  if (main) out.push(`justifyContent:"${main}"`);
  let cross = { min: "flex-start", center: "center", max: "flex-end", baseline: "baseline" }[
    L.cross_align
  ];
  // What a slot holds is the screen's, so it cannot stretch itself as a layer of the part does:
  // where the design fills the slot with parts that fill it across (or with nothing), the slot
  // stretches them.
  if (n.prop_refs?.slot && cross === "flex-start") {
    const held = children(ctx.doc, n).filter((k) => k.visible !== false);
    const across = (k) => (L.mode === "vertical" ? sizingOf(k).h : sizingOf(k).v) === "fill";
    if (held.every(across)) cross = "stretch";
  }
  if (cross) out.push(`alignItems:"${cross}"`);
  return out;
}

// ---- what a layer is (headings, landmarks, roles, props passed through, links)

/** The elements a layer may be named as: landmarks, lists, a paragraph, a heading by its level. */
export const ELEMENTS = new Set([
  "nav",
  "header",
  "footer",
  "main",
  "aside",
  "section",
  "article",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "p",
  "label",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);

/**
 * What a part's own link says its layers are: a line of its notes,
 *
 *   Semantics: root=section; title=h2 props; tasks=ul props; count=props; about=node
 *
 * one entry a layer ("root" is the part itself), each a list of: an element (nav, section, ul, li,
 * h2, …); `heading`, a heading whose level is the prop <layer>Level; `role:<ARIA role>`; `props`,
 * the layer's element takes the prop <layer>Props (an id, a test id, a handler); `node`, the
 * layer's words may be any node (links), not only a string. Returns Map(layer -> {as, heading,
 * role, props, node, unknown}).
 */
export function semanticsOf(link) {
  const out = new Map();
  const said = /(?:^|\n|\s)Semantics:\s*([^\n]*)/i.exec(String(link?.notes ?? ""))?.[1];
  if (!said) return out;
  for (const entry of said.split(";")) {
    const m = entry.trim().match(/^([^=]+)=(.+?)\.?$/);
    if (!m) continue;
    const s = {};
    for (const tok of m[2].trim().split(/\s+/)) {
      if (ELEMENTS.has(tok)) s.as = tok;
      else if (tok === "heading") s.heading = true;
      else if (tok === "props") s.props = true;
      else if (tok === "none") s.none = true;
      else if (tok === "node") s.node = true;
      else if (/^role:[a-z]+$/.test(tok)) s.role = tok.slice(5);
      else s.unknown = tok;
    }
    out.set(m[1].trim() === "root" ? "root" : camel(m[1]), s);
  }
  return out;
}

/** What the part's link says a layer is, or null: its own layers only, never what fills a slot. */
function meaningOf(ctx, n, isRoot, inSlot) {
  if (ctx.mode !== "component" || inSlot || ctx.platform === "native") return null;
  const key = isRoot ? "root" : camel(n.name ?? "");
  const sem = ctx.semantics?.get(key);
  if (!sem) return null;
  ctx.semanticsUsed.add(key);
  if (sem.unknown)
    fault(
      ctx,
      "link-incomplete",
      n,
      `the link's Semantics say "${n.name}" is ${sem.unknown}, which is no element, role:<role>, heading, props, node or none`,
    );
  return sem;
}

/** A layer's element, role and passed-through props, as the link's Semantics say them. */
function mean(ctx, el, sem, { isRoot = false, level = null } = {}) {
  if (!sem) return;
  const name = isRoot ? "root" : camel(el.name);
  if (sem.as) el.as = sem.as;
  if (sem.role) el.role = sem.role;
  // A slot with no element of its own (cells=none): what fills it sits straight in the layer
  // around it, as a row's cells sit in the row (no element may come between a tr and its td).
  if (sem.none) el.bare = true;
  if (sem.heading) {
    el.heading = addProp(ctx, `${name}Level`, {
      type: "1 | 2 | 3 | 4 | 5 | 6",
      optional: true,
      default: level ?? 2,
      design: "the heading's level in the page it is drawn in",
    });
    delete el.as;
  }
  // The part itself takes every other prop of its element already (…props).
  if (sem.props && !isRoot) {
    const tag = el.heading ? "h2" : (el.as ?? (el.tag === "text" ? "span" : "div"));
    el.spread = addProp(ctx, `${name}Props`, {
      type: `ComponentProps<"${tag}"> & ${DATA_PROPS}`,
      optional: true,
      design: "what the caller gives the layer's element: an id, a test id, a handler",
    });
    addImport(ctx, "react", "ComponentProps", true);
  }
}

/** A test id and the like, which an object of props may hold as an element's attributes may. */
const DATA_PROPS = "{ [key: `data-${string}`]: string | undefined }";
/** A control's name for a screen reader, given to a part whose props go on the element round it. */
export const NAME_PROPS = '{ "aria-label"?: string; "aria-labelledby"?: string }';

/** The prop that gives the part its link component (the app's router link); an anchor without. */
function linkProp(ctx) {
  if (!ctx.props.has("link")) {
    addProp(ctx, "link", {
      type: 'ElementType<ComponentProps<"a">>',
      optional: true,
      default: "a",
      alias: "Link",
      design: "the component a link is drawn with (the app's router link); an anchor when left out",
    });
    addImport(ctx, "react", "ComponentProps", true);
    addImport(ctx, "react", "ElementType", true);
  }
  return "Link";
}

/** The level of a heading text style ("Heading 3" is 3), or null. */
export const headingLevel = (styleName) => {
  const m = /^Heading ([1-6])\b/.exec(String(styleName ?? ""));
  return m ? Number(m[1]) : null;
};

// ---- the element tree

/**
 * One layer as an element: {key, id, tag, tokens, when, text, children, part}. Returns null for a
 * layer that is not drawn.
 */
/**
 * A drawing on a screen (a day of visits by the clock, a chart, a map): the generator cannot write
 * it, so its box is a named place, a required ReactNode prop named for the layer (`day`), which
 * the screen's caller fills with the part written by hand from the design (stage 96). The box keeps
 * the layer's size and place; what it draws is the hand part's, checked by the frames check.
 */
/** Whether --draw names the layer, by its name or its id (a layer whose name others share). */
function drawn(ctx, n) {
  return ctx.draw.has(n.name ?? "") || ctx.draw.has(String(n.id ?? ""));
}

function drawnPlace(ctx, el, n) {
  el.slot = addProp(ctx, n.name ?? "drawing", {
    type: "ReactNode",
    imports: [["react", "ReactNode", true]],
    design: `drawn by hand: ${pathOf(ctx.doc, n.id)}`,
  });
  addImport(ctx, "react", "ReactNode", true);
  // A place --draw names is the caller's own (the page a sheet opens over): marked, so the frames
  // check's structure leaves what the caller draws there out.
  if (drawn(ctx, n)) el.callers = true;
  ctx.drawn ??= [];
  ctx.drawn.push({ id: n.id, prop: el.slot, path: pathOf(ctx.doc, n.id) });
  return el;
}

/** An instance whose link places it by a value the code gives (`<Tick at=… />`). */
function placedByValue(ctx, n) {
  const info = componentOf(ctx.doc, n);
  if (!info) return false;
  const link = linkOf(ctx.doc, info.comp, info.set, ctx.opts.connect);
  return /\sat=(…|\{…\})/.test(link?.template ?? "");
}

export function build(
  ctx,
  n,
  { parentLayout = null, key = "", isRoot = false, inSlot = false } = {},
) {
  if (ctx.mode === "component" && !isRoot && !inSlot && ctx.given?.has(camel(n.name ?? "")))
    return givenLayer(ctx, n, parentLayout, key);
  const refs = n.prop_refs ?? {};
  let when = null;
  if (n.visible === false) {
    if (refs.visible && ctx.mode === "component") when = ownProp(ctx, refs.visible);
    else return null;
  } else if (refs.visible && ctx.mode === "component") when = ownProp(ctx, refs.visible);
  const name = n.name ?? "layer";
  const el = {
    key: key || name,
    id: n.id,
    name,
    tag: "box",
    tokens: [],
    when,
    children: [],
    text: null,
    part: null,
  };
  const sem = meaningOf(ctx, n, isRoot, inSlot);
  el.sem = sem;
  const c = n.child_layout ?? {};
  if (c.absolute && !isRoot) {
    // A sheet, dialog, toast or menu placed over the layout is that part open (it draws itself
    // in a portal); its scrim is its own.
    const over = n.type === "instance" ? overlayKind(ctx.doc, n) : null;
    if (over === "scrim") return null;
    if (over === "part") return openPart(ctx, { ...n, child_layout: undefined }, key);
    // A plain fill pinned to every side of its box (a cell's shade a boolean shows) is a layer
    // over the box's background, under what the box holds.
    const pin = n.constraints ?? {};
    if (
      ctx.platform !== "native" &&
      (n.type === "rectangle" || (n.type === "frame" && !n.children?.length)) &&
      pin.horizontal === "leftRight" &&
      pin.vertical === "topBottom"
    ) {
      el.tokens = ["absolute", "inset-0", "-z-10", ...surfaceTokens(ctx, n)];
      el.pinned = true;
      return el;
    }
    // A part its link places by value (a Tick's at, along a MeasureRow's track): where the design
    // drew it is data, which the code gives.
    if (n.type === "instance" && placedByValue(ctx, n))
      return build(
        ctx,
        { ...n, child_layout: { ...c, absolute: false } },
        { parentLayout, key, inSlot },
      );
    fault(ctx, "absolute-position", n, "placed by position, outside auto layout");
    return null;
  }
  // A part or a shape --draw names (the page a sheet is opened over, a code's pattern) is the
  // caller's place, as a drawing is.
  if (
    (n.type === "instance" || SHAPES.has(n.type)) &&
    ctx.mode === "screen" &&
    !isRoot &&
    drawn(ctx, n)
  ) {
    el.tokens = sizeTokens(ctx, n, parentLayout, isRoot);
    return drawnPlace(ctx, el, n);
  }
  if (n.type === "instance") {
    const part = buildPart(ctx, n, el, parentLayout);
    // Words drawn only when their data is given (--optional): the part is drawn when it is there.
    const when = ctx.optionalOf
      ? [n, ...descendants(ctx.doc, n)].map((m) => ctx.optionalOf.get(m.id)).find(Boolean)
      : null;
    if (part && when) part.when = part.when ? `${part.when} && ${when}` : when;
    return part;
  }
  if (SHAPES.has(n.type)) {
    if (n.type === "ellipse" && !n.children?.length) {
      el.tokens = [...sizeTokens(ctx, n, parentLayout, isRoot), ...surfaceTokens(ctx, n)];
      return el;
    }
    fault(
      ctx,
      n.type === "group" ? "not-auto-layout" : "shape",
      n,
      n.type === "group" ? "a group: use an auto layout frame" : `a drawn ${n.type}`,
    );
    return null;
  }
  if (n.type === "text") {
    el.tag = "text";
    const font = tokens.fontOf(ctx.doc, n);
    if (ctx.platform === "native") {
      const nf = tokens.nativeFont(ctx.doc, font);
      for (const m of nf.faults) fault(ctx, "raw-value", n, m);
      el.tokens.push(...Object.entries(nf.style).map(([k, v]) => `${k}:${v}`));
    } else {
      const wf = tokens.webFont(ctx.doc, font);
      for (const m of wf.faults) fault(ctx, "raw-value", n, m);
      el.tokens.push(...wf.classes);
    }
    el.tokens.push(...surfaceTokens(ctx, n, { text: true }));
    // Words in a heading text style are a heading of its level, unless the link says otherwise.
    const level = ctx.platform === "native" ? null : headingLevel(font.styleName);
    if (level) el.as = `h${level}`;
    mean(ctx, el, sem, { level });
    if (ctx.platform !== "native") {
      if (n.max_lines === 1 || n.auto_resize === "truncate") el.tokens.push("truncate");
      else if (n.max_lines > 1) el.tokens.push(`line-clamp-${n.max_lines}`);
      else if (n.auto_resize === "width") el.tokens.push("whitespace-nowrap");
      // Words drawn on several lines of their own keep their line breaks.
      if (n.max_lines !== 1 && n.auto_resize !== "truncate" && /\n/.test(n.characters ?? ""))
        el.tokens.push("whitespace-pre-line");
      const align = { center: "text-center", right: "text-right", justified: "text-justify" }[
        n.align_h
      ];
      if (align) el.tokens.push(align);
    } else {
      if (n.max_lines) el.lines = n.max_lines;
      else if (n.auto_resize === "truncate") el.lines = 1;
      const align = { center: '"center"', right: '"right"' }[n.align_h];
      if (align) el.tokens.push(`textAlign:${align}`);
    }
    el.tokens.unshift(...sizeTokens(ctx, n, parentLayout, isRoot).filter(Boolean));
    el.text = textExpr(
      ctx,
      n,
      refs.characters && ctx.mode === "component" ? refs.characters : null,
      n.characters,
      name,
    );
    // Words the part's own link gives somewhere to go (link1Href={…}) are a link to there.
    const words = /^[A-Za-z_]\w*$/.test(el.text?.expr ?? "") ? el.text.expr : null;
    if (words && ctx.mode === "component" && ctx.platform !== "native") {
      const to = `${words}Href`;
      if (ctx.given?.has(to)) {
        ctx.givenUsed.add(to);
        el.href = addProp(ctx, to, { type: "string", design: `where ${words} goes` });
        el.hrefOf = words;
        linkProp(ctx);
      }
    }
    if (el.text === null) return null;
    if (ctx.mode === "component" && ctx.edit.has(name)) {
      el.edit = addProp(ctx, `${name}Edit`, {
        type: "ReactNode",
        optional: true,
        design: "the field a person types in, in the words' place, from the hand-written export",
      });
      addImport(ctx, "react", "ReactNode", true);
    }
    pressOf(ctx, el, name);
    return el;
  }
  // A frame, a component, a rectangle.
  el.tokens.push(
    ...[
      ...layoutTokens(ctx, n),
      ...sizeTokens(ctx, n, parentLayout, isRoot),
      ...surfaceTokens(ctx, n),
    ].filter(Boolean),
  );
  // A part drawn in one theme whatever the page's (Paper: a sheet stays light in the dark) says so.
  if (isRoot && ctx.mode === "component" && ctx.platform !== "native") {
    const pin = themePin(ctx.doc, n);
    if (pin) el.tokens.push(pin);
  }
  if (ctx.pictures.has(n.id)) {
    const native = ctx.platform === "native";
    el.picture = addProp(ctx, "picture", {
      type: native ? "ImageSourcePropType" : "string",
      optional: true,
      design: "the picture the layer shows",
      picture: true,
      layer: n.id,
      layerName: n.name,
    });
    // Each variant's layer of the picture, so a screen's instance finds the one it draws.
    const known = ctx.props.get(el.picture);
    if (known)
      known.chain = [...new Set([...(known.chain ?? []), n.id, ...mirrorChain(ctx.doc, n)])];
    if (native) addImport(ctx, "react-native", "ImageSourcePropType", true);
  }
  pressOf(ctx, el, isRoot ? "root" : name);
  mean(ctx, el, sem, { isRoot });
  // A layer the part's own link gives somewhere to go (backHref={…}) is a link to there.
  if (ctx.mode === "component" && ctx.platform !== "native" && !isRoot && !inSlot) {
    const to = `${camel(name)}Href`;
    if (ctx.given?.has(to)) {
      ctx.givenUsed.add(to);
      el.href = addProp(ctx, to, {
        type: "string",
        optional: shownByProp(ctx.doc, n),
        design: `where ${name} goes`,
      });
      linkProp(ctx);
    }
  }
  const kids = children(ctx.doc, n);
  if (refs.slot && ctx.mode === "component" && !inSlot) {
    el.slot = addProp(ctx, refs.slot, {
      type: "ReactNode",
      optional: true,
      imports: [["react", "ReactNode", true]],
    });
    addImport(ctx, "react", "ReactNode", true);
    return el;
  }
  const visibleKids = kids.filter(
    (k) => k.visible !== false || (k.prop_refs?.visible && ctx.mode === "component"),
  );
  // A drawing on a screen (a map, a chart) drawn in the design's own layers: the caller's place.
  if (
    ctx.mode === "screen" &&
    !isRoot &&
    n.type !== "instance" &&
    (DRAWING.test(name) || drawn(ctx, n))
  )
    return drawnPlace(ctx, el, n);
  // A frame with no auto layout around one layer at its corner (a screen around its shell) holds it.
  const at = (k) => k.transform ?? [1, 0, 0, 1, 0, 0];
  // A sheet, dialog, toast or popover drawn over a screen is the part open over the screen beneath:
  // the screen is generated, and the part is given open (it draws itself in a portal).
  const overlays = !n.layout ? overlaysOver(ctx.doc, n, visibleKids) : null;
  if (overlays) {
    el.tokens.unshift("flex", "flex-col");
    const base = visibleKids[0];
    const child = build(
      ctx,
      {
        ...base,
        child_layout: {
          ...(base.child_layout ?? {}),
          sizing_h: "fill",
          sizing_v: "hug",
          absolute: false,
        },
      },
      { parentLayout: { mode: "vertical" }, key: `${el.key}/${base.name ?? "layer"}` },
    );
    if (child) el.children.push(child);
    for (const o of overlays) {
      const part = openPart(
        ctx,
        { ...o, child_layout: undefined },
        `${el.key}/${o.name ?? "overlay"}`,
      );
      if (part) el.children.push(part);
    }
    return el;
  }
  if (!n.layout && visibleKids.length === 1 && !at(visibleKids[0])[4] && !at(visibleKids[0])[5]) {
    el.tokens.unshift("flex", "flex-col");
    const only = visibleKids[0];
    const child = build(
      ctx,
      {
        ...only,
        child_layout: {
          ...(only.child_layout ?? {}),
          sizing_h: "fill",
          sizing_v: only.child_layout?.sizing_v === "fill" ? "fill" : "hug",
          absolute: false,
        },
      },
      { parentLayout: { mode: "vertical" }, key: `${el.key}/${only.name ?? "layer"}` },
    );
    if (child) el.children.push(child);
    return el;
  }
  // Layers placed on a regular grid by position are a CSS grid.
  const grid = !n.layout ? regularGrid(visibleKids) : null;
  if (grid) {
    el.tokens.unshift("grid", `grid-cols-${grid.cols}`);
    for (const [axis, gap] of [
      ["x", grid.gapX],
      ["y", grid.gapY],
    ]) {
      if (!gap) continue;
      const s = tokens.space(ctx.doc, gap);
      if (s.fault) fault(ctx, "raw-value", n, `gap: ${s.fault}`);
      else el.tokens.push(`gap-${axis}-${s.step}`);
    }
    el.children.push(
      ...buildKids(ctx, grid.order, (k, i) =>
        build(
          ctx,
          {
            ...k,
            child_layout: {
              ...(k.child_layout ?? {}),
              sizing_h: "fill",
              sizing_v: "fill",
              absolute: false,
            },
          },
          { parentLayout: { mode: "grid" }, key: `${el.key}/${k.name ?? "layer"}#${i + 1}` },
        ),
      ),
    );
    return el;
  }
  if (!n.layout && visibleKids.length) {
    // Parts placed by position and not on a grid (a day of visits by the clock) are a drawing.
    // On a screen, a drawing inside it is a place the caller fills with the part written by hand.
    const byPosition = visibleKids.length >= 3 && visibleKids.every((k) => k.type === "instance");
    if (ctx.mode === "screen" && !isRoot && (byPosition || DRAWING.test(name)))
      return drawnPlace(ctx, el, n);
    if (byPosition) {
      fault(
        ctx,
        "drawing",
        n,
        `"${name}" places ${visibleKids.length} parts by position, not on a grid (a calendar, a timeline): write it by hand`,
      );
      return el;
    }
    const drawn = visibleKids.find((k) => DRAWING.test(k.name ?? ""));
    if (DRAWING.test(name))
      fault(ctx, "drawing", n, `"${name}" draws by position: write it by hand`);
    else if (drawn)
      fault(
        ctx,
        "drawing",
        drawn,
        `"${drawn.name}" lies under the screen (a map): write it by hand`,
      );
    else
      fault(
        ctx,
        "not-auto-layout",
        n,
        `${visibleKids.length} layer${visibleKids.length === 1 ? "" : "s"} placed by position`,
      );
    return el;
  }
  const seen = new Map();
  // What a boolean already shows needs no second test inside it.
  if (when) ctx.shown.push(when);
  el.children.push(
    ...buildKids(ctx, kids, (k) => {
      const nm = k.name ?? "layer";
      const count = (seen.get(nm) ?? 0) + 1;
      seen.set(nm, count);
      return build(ctx, k, {
        parentLayout: n.layout,
        key: `${el.key}/${nm}${count > 1 ? `#${count}` : ""}`,
      });
    }),
  );
  if (when) ctx.shown.pop();
  // A layer pinned to every side under the others (a cell's shade) draws in this box's own
  // stacking context, above its background and below its content.
  if (el.children.some((k) => k?.pinned)) el.tokens.push("relative", "isolate");
  return el;
}

/**
 * Whether a part's code takes the attribute as a number (PageCount's value: number): read from the
 * link's source, the props of the function the link names.
 */
const codeNumbers = new Map();
const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
function codeTakesNumber(link, prop) {
  const key = `${link.source}#${link.name}`;
  if (!codeNumbers.has(key)) {
    let props = "";
    try {
      const src = readFileSync(REPO_ROOT + String(link.source), "utf8");
      const at = src.search(new RegExp(`export function ${link.name}\\(`));
      if (at >= 0) props = src.slice(at, src.indexOf(") {", at));
    } catch {
      // No source to read: the words stay words.
    }
    codeNumbers.set(key, props);
  }
  return new RegExp(`\\b${prop}\\??:\\s*number\\b`).test(codeNumbers.get(key));
}

/**
 * The part an instance holds for a hole its link leaves to the code (attr={…}): a shown instance
 * named for it (RecordLayout's RecordHeader for recordHeader), a child or inside the instance's
 * own frames (PageHeader's title row holds PageCount for count).
 */
export function heldFor(doc, n, attr) {
  const named = (k) => {
    const name = camel(k.name ?? "");
    return name === attr || name.endsWith(attr[0].toUpperCase() + attr.slice(1));
  };
  const look = (frame, deep) => {
    for (const k of children(doc, frame)) {
      if (k.visible === false) continue;
      if (k.type === "instance") {
        if (deep ? named(k) : camel(k.name ?? "") === attr) return k;
        continue;
      }
      const found = look(k, true);
      if (found) return found;
    }
    return null;
  };
  return look(n, false);
}

/**
 * The props the part's own code link leaves to the code (`search={…}`): a layer of that name in
 * the part's design is the caller's. The design draws a sample there (the search button, the
 * bell, another part); the code takes what the caller gives.
 */
export function givenOf(link) {
  const out = new Set();
  for (const m of String(link?.template ?? "").matchAll(/\s([A-Za-z_]\w*)=(?:\{…\}|…)/g))
    out.add(m[1]);
  return out;
}

function givenProp(ctx, name) {
  ctx.givenUsed.add(name);
  addImport(ctx, "react", "ReactNode", true);
  return addProp(ctx, name, {
    type: "ReactNode",
    optional: true,
    design: "what the part's link leaves to the caller",
  });
}

/** A layer the caller fills: a cell of the layer's size, drawn when the caller gives something. */
function givenLayer(ctx, n, parentLayout, key) {
  const prop = givenProp(ctx, camel(n.name));
  const el = {
    key: key || n.name,
    id: n.id,
    name: n.name,
    tag: "box",
    tokens: ["grid", ...sizeTokens(ctx, n, parentLayout, false)].filter(Boolean),
    when: ctx.shown.includes(prop) ? null : prop,
    children: [],
    text: null,
    part: null,
    slot: prop,
  };
  // What the caller gives sits in a box of ours: the link's Semantics may give the box props
  // (RecordTabsBar=props: where it sits, such as sticking to the top).
  mean(ctx, el, meaningOf(ctx, n, false, false));
  return el;
}

/**
 * Layers on a regular grid: each on its own cell, the columns one width, the rows one height,
 * evenly apart. Returns {cols, gapX, gapY, order} (in reading order) or null.
 */
export function regularGrid(kids) {
  if (kids.length < 2) return null;
  const at = (k) => ({
    x: Math.round(k.transform?.[4] ?? 0),
    y: Math.round(k.transform?.[5] ?? 0),
  });
  const xs = [...new Set(kids.map((k) => at(k).x))].sort((a, b) => a - b);
  const ys = [...new Set(kids.map((k) => at(k).y))].sort((a, b) => a - b);
  if (xs.length * ys.length !== kids.length) return null;
  const w = Math.round(kids[0].width);
  const h = Math.round(kids[0].height);
  if (kids.some((k) => Math.abs(k.width - w) > 1 || Math.abs(k.height - h) > 1)) return null;
  const steps = (v) => v.slice(1).map((x, i) => x - v[i]);
  const sx = steps(xs);
  const sy = steps(ys);
  if (sx.some((s) => s !== sx[0]) || sy.some((s) => s !== sy[0])) return null;
  if ((sx.length && sx[0] < w) || (sy.length && sy[0] < h)) return null;
  const order = [...kids].sort((a, b) => at(a).y - at(b).y || at(a).x - at(b).x);
  return {
    cols: xs.length,
    gapX: sx.length ? sx[0] - w : 0,
    gapY: sy.length ? sy[0] - h : 0,
    order,
  };
}

const OVERLAY =
  /(sheet|dialog|toast|sonner|popover|drawer|dropdown|menu content|command|side ?panel)/i;
const SCRIM = /overlay$|scrim|backdrop/i;

/**
 * The parts drawn over a screen: the first layer covers the frame from its corner, and every other
 * layer is an instance of an overlay part (a scrim is the open part's own). Null when it is not so.
 */
function overlaysOver(doc, n, kids, { below = false } = {}) {
  if (kids.length < 2) return null;
  const [base, ...rest] = kids;
  if (base.type === "text") return null;
  const t = base.transform ?? [1, 0, 0, 1, 0, 0];
  // The screen beneath starts at the corner (on a website, below the site's header) and is as
  // wide as the frame (it may run longer).
  if (t[4] || (t[5] && !below) || Math.abs(base.width - n.width) > 1) return null;
  const parts = [];
  for (const k of rest) {
    const kind = k.type === "instance" ? overlayKind(doc, k) : null;
    if (kind === "scrim") continue;
    if (kind !== "part") return null;
    parts.push(k);
  }
  return parts.length ? parts : null;
}

/** "part" for an instance of an overlay part, "scrim" for the shade behind one, else null. */
function overlayKind(doc, k) {
  const name = componentOf(doc, k)?.name ?? k.name ?? "";
  if (SCRIM.test(name)) return "scrim";
  return OVERLAY.test(name) ? "part" : null;
}

/**
 * The parts a frame draws over its shell (a sheet, a dialog, a toast), each with its box in the
 * frame; a scrim is the open part's own and is left out. Empty when nothing is drawn over it.
 */
export function overlaysOfFrame(doc, frame) {
  const kids = children(doc, frame).filter((k) => k.visible !== false);
  if (sitePageOf(doc, frame)) return overlaysOver(doc, frame, kids.slice(1), { below: true }) ?? [];
  return overlaysOver(doc, frame, kids) ?? [];
}

/**
 * A website's frame (the gym's member website) has no shell with a page slot: the site's header
 * (the library's SiteHeader, which the website draws) sits on top, the page below it is one of the
 * product file's parts, and a dialog, a sheet or a toast may be drawn over both. The page part, or
 * null when the frame is not so.
 */
export function sitePageOf(doc, frame) {
  const [header, page] = children(doc, frame).filter((k) => k.visible !== false);
  if (header?.type !== "instance" || !page || !isProductPart(doc, page)) return null;
  const info = componentOf(doc, header);
  if (!info || (!doc.fromLibrary.has(info.comp.id) && !doc.fromLibrary.has(info.set?.id)))
    return null;
  return /^SiteHeader\b/.test(info.set?.name ?? info.comp.name ?? "") ? page : null;
}

/** Whether an instance shows one of the product file's own parts (not the library's). */
function isProductPart(doc, n) {
  if (n.type !== "instance") return false;
  const info = componentOf(doc, n);
  if (!info) return false;
  return !doc.fromLibrary.has(info.comp.id) && !doc.fromLibrary.has(info.set?.id);
}

/** An overlay part, open: built as a part, given open when it takes it, sized by itself. */
export function openPart(ctx, n, key) {
  // With --unwrap, a product part around one overlay part (the gym's Class sheet around its
  // ItemSheet) opens that part, drawn with the product part's layers.
  if (ctx.opts.unwrap && ctx.mode === "screen" && isProductPart(ctx.doc, n)) {
    const kids = children(ctx.doc, n).filter((k) => k.visible !== false);
    if (kids.length === 1 && overlayKind(ctx.doc, kids[0]) === "part")
      return openPart(ctx, { ...kids[0], child_layout: undefined }, key);
  }
  const part = build(ctx, n, { parentLayout: null, key: `${key}#open` });
  if (!part) return null;
  part.tokens = [];
  // Its change is given once: a link that takes onOpenChange on its root already (an ItemSheet)
  // keeps its own.
  const change = (t) => (/^<[^>]*\sonOpenChange=/.test(t) ? " open" : " open onOpenChange={…}");
  if (
    part.template &&
    /(Sheet|Dialog|Popover|Drawer|DropdownMenu)$/.test(part.link?.name ?? "") &&
    !/\sopen\b/.test(part.template)
  )
    part.template = part.template.replace(
      /^<([\w.]+)/,
      (_, tag) => `<${tag}${change(part.template)}`,
    );
  // Open is what the frame draws: a link that leaves it to the code (open={…}) is given it; the
  // screen's state that draws the part says when it is.
  else if (part.template && /^<[\w.]+ open=\{…\}/.test(part.template))
    part.template = part.template.replace(
      /^(<[\w.]+) open=\{…\}/,
      (_, open) => `${open}${change(part.template)}`,
    );
  // A dialog's or a sheet's content draws in its root (its portal needs it): the root, open.
  const root = /^(AlertDialog|Dialog|Sheet|Drawer|Popover|DropdownMenu|Select)Content$/.exec(
    part.link?.name ?? "",
  )?.[1];
  if (part.template && root && !part.template.startsWith(`<${root} `))
    part.template = `<${root} open onOpenChange={…}>${part.template}</${root}>`;
  return part;
}

function ownProp(ctx, ref, shownByProp = false, anyNode = false) {
  // A boolean that shows a layer the caller fills is the caller giving it.
  if (ctx.given?.has(camel(ref))) return givenProp(ctx, camel(ref));
  const def = ctx.ownProps?.[ref];
  const type =
    def?.type === "boolean" ? "boolean" : def?.type === "text" && !anyNode ? "string" : "ReactNode";
  if (def?.type === "text" && ctx.variantAt != null) {
    if (!ctx.textSeen.has(ref)) ctx.textSeen.set(ref, new Set());
    ctx.textSeen.get(ref).add(ctx.variantAt);
  }
  return addProp(ctx, ref, {
    type,
    // Text drawn only when a boolean says so need not be given when it is not.
    optional: def?.type === "boolean" || (def?.type === "text" && shownByProp),
    default: def?.type === "boolean" ? def.default : undefined,
    design: ref,
  });
}

/** Whether a layer, or a layer holding it, is shown by a boolean property. */
function shownByProp(doc, n) {
  for (let k = n; k; k = k.parent != null ? doc.nodes[k.parent] : null) {
    if (k.prop_refs?.visible) return true;
    if (k.type === "component" || k.type === "componentSet") return false;
  }
  return false;
}

/**
 * A layer a press lands on (--press) takes the press, its handler and its accessibility, from a
 * prop the hand-written export fills: a Pressable on the phone; on the web packages/ui's Pressable,
 * a button when the press is given.
 */
function pressOf(ctx, el, layer) {
  if (ctx.mode !== "component" || !ctx.press.has(layer)) return;
  const native = ctx.platform === "native";
  if (native && el.tag === "text") return;
  const named = ctx.pressNames?.get(layer);
  if (named) {
    el.press = addProp(ctx, named, {
      type: native ? 'PressableProps["onPress"]' : 'PressProps["onClick"]',
      optional: true,
      design: "what pressing it does",
    });
    el.pressHandler = true;
    if (native) addImport(ctx, "react-native", "PressableProps", true);
    else {
      addImport(ctx, WEB_PRESSABLE, "Pressable");
      addImport(ctx, WEB_PRESSABLE, "PressProps", true);
    }
    return;
  }
  el.press = addProp(ctx, `${layer}Press`, {
    type: native ? 'Omit<PressableProps, "style" | "children">' : "PressProps",
    optional: true,
    design: "the press, its handler and its accessibility, from the hand-written export",
  });
  if (native) addImport(ctx, "react-native", "PressableProps", true);
  else {
    addImport(ctx, WEB_PRESSABLE, "Pressable");
    addImport(ctx, WEB_PRESSABLE, "PressProps", true);
  }
}
const WEB_PRESSABLE = "@composable-os/ui/components/pressable";

/** The expression a text layer shows. */
function textExpr(ctx, n, propRef, sample, layerName) {
  if (propRef) {
    // Words the link says may be any node (Semantics: about=node): links, marks, not only a string.
    const anyNode = ctx.mode === "component" && Boolean(ctx.semantics?.get(camel(layerName))?.node);
    if (anyNode) addImport(ctx, "react", "ReactNode", true);
    return { expr: ownProp(ctx, propRef, shownByProp(ctx.doc, n), anyNode) };
  }
  return wordsExpr(ctx, n, layerName, sample);
}

function wordsExpr(ctx, n, layerName, sample, partType = null, { attr = false } = {}) {
  const k = classifyText(layerName, sample);
  if (k.kind === "key") {
    const said = ctx.words.get(k.key);
    if (said !== undefined && said !== String(sample ?? ""))
      fault(ctx, "word-mismatch", n, `"${k.key}" says "${sample}" here and "${said}" elsewhere`);
    else ctx.words.set(k.key, String(sample ?? ""));
    // Before the product has a words module, --literal writes a keyed text as its words, marked.
    if (!ctx.opts.words && ctx.opts.literal)
      return { literal: String(sample ?? ""), todo: true, wordKey: k.key };
    if (!ctx.opts.words)
      fault(ctx, "no-words-module", null, "the region uses t(key): pass --words <module>");
    else addImport(ctx, ctx.opts.words, "t");
    return { expr: `t(${JSON.stringify(k.key)})` };
  }
  if (k.kind === "keyed") {
    const said = ctx.words.get(k.key);
    if (said !== undefined && said !== k.template)
      fault(
        ctx,
        "word-mismatch",
        n,
        `"${k.key}" says "${k.template}" here and "${said}" elsewhere`,
      );
    else ctx.words.set(k.key, k.template);
    const values = valuesIn(k.template, sample);
    if (!values)
      fault(ctx, "word-mismatch", n, `"${sample}" is not "${k.template}" with values in it`);
    // Each value is data, a prop (or a row's field) named as the words name it.
    const args = [...k.template.matchAll(/\{([A-Za-z_]\w*)\}/g)].map(([, name]) => {
      const w = wordsExpr(ctx, n, `{${name}}`, values?.[name] ?? "");
      return [name, w.expr ?? JSON.stringify(w.literal ?? "")];
    });
    const unique = [...new Map(args).entries()];
    // Words drawn only when their data is given (--optional): their first value is optional, and
    // the part showing them is drawn when it is there.
    // Words drawn only when their data is given (--optional): each value is optional, and they are
    // drawn when every one is there. A value's prop is the value itself, or the prop a display
    // helper formats (formatDay(from, …)).
    const valueProps = [
      ...new Set(
        unique
          .map(([, expr]) =>
            [expr, String(expr ?? "").match(/^\w+\(([A-Za-z_]\w*)[,)]/)?.[1]].find(
              (x) => x && ctx.props.has(x),
            ),
          )
          .filter(Boolean),
      ),
    ];
    let optional = null;
    if (ctx.mode === "screen" && n && ctx.optional?.has(k.key) && valueProps.length) {
      for (const p of valueProps) ctx.props.get(p).optional = true;
      // Not "" (a phone draws a bare string outside its Text as a fault).
      optional = valueProps.map((p) => `${p} !== undefined`).join(" && ");
      // Words a part takes as an attribute (an EmptyState's description) are given when their
      // data is (at the attribute); the part itself is drawn either way.
      if (!attr) {
        ctx.optionalOf ??= new Map();
        ctx.optionalOf.set(n.id, optional);
      }
    }
    // Before the product has a words module, --literal writes the words with the values in, marked.
    if (!ctx.opts.words && ctx.opts.literal) {
      const at = new Map(unique);
      const text = k.template
        .split(/(\{[A-Za-z_]\w*\})/)
        .map((part) => {
          const name = part.match(/^\{([A-Za-z_]\w*)\}$/)?.[1];
          return name ? `\${${at.get(name)}}` : part.replace(/[`\\]|\$\{/g, (s) => `\\${s}`);
        })
        .join("");
      return { expr: `\`${text}\` /* TODO-words */`, wordKey: k.key, optional };
    }
    if (!ctx.opts.words)
      fault(ctx, "no-words-module", null, "the region uses t(key): pass --words <module>");
    else addImport(ctx, ctx.opts.words, "t");
    const object = unique.map(([name, expr]) => (name === expr ? name : `${name}: ${expr}`));
    return { expr: `t(${JSON.stringify(k.key)}, { ${object.join(", ")} })`, optional };
  }
  if (k.kind === "mark") return { literal: k.text };
  if (k.kind === "data") {
    const d = k.data;
    // A screen drawn with --literal shows its sample data as it is, but for a layer named by its
    // {field}: that is data, whatever the words.
    if (ctx.opts.literal && ctx.mode === "screen" && !/^\{/.test(String(layerName ?? "").trim())) {
      if ((d?.shape ?? d?.type) === "number" && /^-?\d+(\.\d+)?$/.test(String(sample)))
        return { expr: String(sample) };
      return { literal: String(sample), todo: true };
    }
    if (ctx.variantAt != null && ctx.mode === "component") {
      const field = camel(k.field);
      if (!ctx.dataSeen.has(field)) ctx.dataSeen.set(field, new Set());
      ctx.dataSeen.get(field).add(ctx.variantAt);
    }
    // Words of a part inside that the link says may be any node (Semantics: Table=props node).
    const anyNode =
      ctx.wordsAnyNode && !d?.helper && (d?.shape ?? d?.type ?? "string") === "string";
    if (anyNode) addImport(ctx, "react", "ReactNode", true);
    // A number a part takes as an attribute (a stepper's value) is of the attribute's type when
    // the words name no kind of their own.
    const asPart =
      ctx.mode === "screen" &&
      partType &&
      !d?.shape &&
      (!d?.type || d.type === "string") &&
      !d?.helper &&
      /^-?\d+(\.\d+)?$/.test(String(sample));
    // A count a part's text property shows (a tile's value) is words, as the part takes them.
    const countAsWords = ctx.mode === "screen" && partType && d?.kind === "count";
    if ((asPart || countAsWords) && !anyNode) addImport(ctx, "react", "ComponentProps", true);
    const prop = addProp(ctx, k.field, {
      // A screen's data is one prop a layer, its sample kept for the fixture (lists.mjs).
      unique: ctx.mode === "screen",
      sample: asPart ? Number(sample) : countAsWords ? String(sample) : sampleOf(d, sample),
      type: anyNode
        ? "ReactNode"
        : asPart || countAsWords
          ? partType
          : (d?.shape ?? d?.type ?? "string"),
      // The layer's sources, for a file that draws the layer through another copy of them.
      chain: n?.id != null ? mirrorChain(ctx.doc, n) : [],
      // Data drawn only when a boolean says so need not be given when it is not.
      // (A display helper takes a value, so data shown through one stays required.)
      optional: Boolean(
        !d?.helper && n?.id != null && ctx.mode === "component" && shownByProp(ctx.doc, n),
      ),
      design: `sample "${sample}"`,
      // How it is drawn (formatDayTime, or as words): one prop is drawn one way in every state.
      helper: anyNode ? null : (d?.helper ?? null),
      layer: n?.id,
    });
    // Every variant's layer of the prop, each with its own sources, and the nested part that
    // draws it (with the property of that part the layer shows).
    const known = ctx.props.get(prop);
    if (known?.chain && n?.id != null) {
      known.chain = [...new Set([...known.chain, ...mirrorChain(ctx.doc, n)])];
      let host = node(ctx.doc, n.parent);
      while (host && host.type !== "instance" && host.type !== "component")
        host = node(ctx.doc, host.parent);
      if (host?.type === "instance" && n.prop_refs?.characters) {
        known.hosts ??= [];
        known.hosts.push({
          ids: [host.id, ...mirrorChain(ctx.doc, host)],
          ref: n.prop_refs.characters,
        });
      }
    }
    // A helper the call does not use (a day without its month is drawn as it is) is not imported.
    if (d?.helper && d.call(prop, sample).includes(`${d.helper}(`)) {
      addImport(ctx, ctx.opts.display ?? "@composable-os/client", d.helper);
      if (d.helper === "formatMinor")
        ctx.props.set("currency", {
          type: "string",
          sig: "string",
          design: "the money's currency",
        });
      // A moment's clock is read in the zone the screen is given (the place's, from the host),
      // never the device's: a coach away from the gym sees the gym's times.
      if (d.zoned)
        ctx.props.set("timeZone", {
          type: "string | null",
          sig: "string | null",
          design: "the zone its times are in",
        });
      // The frame's sample is drawn in the business's currency and zone: the designs' businesses
      // are Australian (en-AU), so a fixture's money is in AUD and its clock in Sydney's zone. (A
      // calendar day has neither.)
      if (ctx.mode === "screen" && (d.helper === "formatMinor" || d.zoned)) {
        const at = ctx.variantAt ?? 0;
        ctx.samples ??= new Map();
        if (!ctx.samples.has(at)) ctx.samples.set(at, new Map());
        if (d.helper === "formatMinor") ctx.samples.get(at).set("currency", "AUD");
        else ctx.samples.get(at).set("timeZone", "Australia/Sydney");
      }
      return { expr: d.call(prop, sample) };
    }
    return { expr: prop };
  }
  // Words of a nested part the part exposes are the caller's (exposeProps): no key to name.
  if (ctx.opts.literal || ctx.exposing) return { literal: sample, todo: true };
  fault(
    ctx,
    "text-not-key",
    n,
    `"${String(sample).slice(0, 40)}" is in a layer named "${layerName}", not a word key`,
  );
  return { literal: sample, todo: true };
}

const MONTHS3 = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

const WEEKDAYS3 = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/**
 * A day as the operation gives it, a calendar date, from the words a design draws ("Tue 5 Jan",
 * "5 January 2027"): in the year it names, else the story's (the designs are drawn in 2026), or,
 * when the words name the weekday, the year nearest the story's on which the day falls on it
 * (Tue 5 Jan is 2027). Null when the words are no date.
 */
export function sampleDay(words) {
  const m = String(words ?? "").match(
    /(?:\b([A-Za-z]{3})[a-z]*,? )?(\d{1,2}) ([A-Za-z]{3})[a-z]*(?: (\d{4}))?/,
  );
  const month = m ? MONTHS3.indexOf(m[3].toLowerCase()) : -1;
  if (!m || month < 0) return null;
  const date = Number(m[2]);
  const weekday = m[1] ? WEEKDAYS3.indexOf(m[1].toLowerCase()) : -1;
  let year = m[4] ? Number(m[4]) : 2026;
  if (!m[4] && weekday >= 0) {
    // 2026, then 2027, 2025, 2028, 2024 … until the weekday matches (it does within 11 years).
    for (const step of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
      if (new Date(Date.UTC(2026 + step, month, date)).getUTCDay() === weekday) {
        year = 2026 + step;
        break;
      }
    }
  }
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
}

/**
 * A part's text prop from its words: a TODO literal marked, and a sample count drawn as a string,
 * since a part's text prop takes words (a count shown as-is is "6", not 6).
 */
function textProp(w) {
  if (w.todo) return { expr: `${JSON.stringify(w.literal)} /* TODO-words */`, wordKey: w.wordKey };
  if (typeof w.expr === "string" && /^-?\d+(\.\d+)?$/.test(w.expr)) return { literal: w.expr };
  return w;
}

/** A sample as the operation would give it: a number for a count or money, else its words. */
function sampleOf(d, sample) {
  const s = String(sample ?? "");
  if (d?.kind === "count" && /^\d+$/.test(s)) return Number(s);
  if (d?.kind === "date") {
    const day = sampleDay(s);
    if (day) return day;
  }
  if (d?.kind === "money") return Math.round(Number(s.replace(/[^\d.-]/g, "")) * 100);
  if (d?.shape) return { start: s.split(/\s?[–-]\s?/)[0], end: s.split(/\s?[–-]\s?/)[1] };
  return s;
}

/**
 * An instance's breakpoint is said only where it pins the part to the width the frame would not
 * pick (a phone row in a desk's sheet, a desk row on a phone): elsewhere the window's width does.
 */
export function pinned(ctx, info) {
  if (!info?.variant || !("breakpoint" in info.variant)) return info;
  const at = ctx.mode === "screen" ? ctx.frameWidths?.[ctx.variantAt ?? 0] : null;
  if (at && at !== info.variant.breakpoint) return info;
  const { breakpoint: _, ...variant } = info.variant;
  return { ...info, variant };
}

/**
 * An instance: our code part through its link, never inlined. With --unwrap, a screen draws a part
 * of its product file's own (a body, a timetable placed on many screens) as its own layers, so the
 * screen's rows in it are the screen's data; the library's parts stay parts.
 */
function buildPart(ctx, n, el, parentLayout) {
  const doc = ctx.doc;
  if (ctx.opts.unwrap && ctx.mode === "screen" && isProductPart(doc, n))
    return build(ctx, { ...n, type: "frame" }, { parentLayout, key: el.key });
  const info = pinned(ctx, componentOf(doc, n));
  if (!info) {
    fault(ctx, "unlinked-instance", n, "an instance of a component the file lacks");
    return null;
  }
  const link = linkOf(doc, info.comp, info.set, ctx.opts.connect);
  // A part only the design draws (the phone's status bar and home indicator) is no code of ours.
  if (!link?.template && ctx.opts.connect?.designOnly?.has(info.name)) return null;
  if (!link?.template) {
    fault(ctx, "unlinked-instance", n, `"${info.name}" has no code link`);
    // What the instance's slots hold is the screen's own, however deep: look there too, so every
    // fault is listed.
    for (const m of slotFrames(doc, n)) {
      for (const k of children(doc, m)) {
        if (k.visible !== false) build(ctx, k, { parentLayout: m.layout, key: `${el.key}/slot` });
      }
    }
    return null;
  }
  el.tag = "part";
  el.link = link;
  el.component = info.name;
  // A part that is a list of entries (the tabs of a tab bar) is data: its variant's list.
  if (link.list) {
    el.list = { name: link.name, pick: Object.values(info.variant)[0] ?? null };
    el.values = {};
    return el;
  }
  const defs = info.comp.props ?? {};
  const given = n.kind?.props ?? {};
  const values = {};
  // A prop the template leaves to the code (label=…, actions={…}) takes the design's value when it has one.
  let template = link.template;
  // So does a variant property (tone=…). Inside a quoted piece ({hasCaption ? " caption=…" : ""})
  // the hole stays, and becomes a prop of the part being written.
  for (const prop of [...Object.keys(defs), ...Object.keys(info.variant)]) {
    // On a screen, a variant that picks one of the part's entries by its place (Segments'
    // current=…, drawn 1, 2 or 3) is the screen's data, not the design's place number: the hole
    // stays, a prop of the screen.
    const places = Object.keys(link.values?.[prop] ?? {});
    if (
      ctx.mode === "screen" &&
      places.length &&
      places.every((k) => /^\d+$/.test(k)) &&
      !(prop in defs)
    )
      continue;
    // A variant the link maps to "…" (RadarChart's axes=types, a sample set of names) is data the
    // code gives: the hole stays, a prop of the screen.
    if (Object.values(link.values?.[prop] ?? {}).includes("…")) continue;
    // A boolean that shows a part the link leaves to the code (PageHeader's count, its count={…}
    // the page's PageCount) is not the hole's value: the part the instance holds is (below).
    if (defs[prop]?.type === "boolean" && given[prop] !== false && heldFor(doc, n, prop)) continue;
    const hole = new RegExp(`(\\s${prop})=(\\{…\\}|…)`, "g");
    // On a screen, words the part shows only when a switch is on ({has description ?
    // " description=…" : ""}, an EmptyState's line) are the design's words too, as an unswitched
    // attribute's are: the switch decides whether they are drawn, not where they come from. (In a
    // part being written the hole stays, a prop of that part.)
    const words = ctx.mode === "screen" && defs[prop]?.type === "text";
    template = template
      .split('"')
      .map((piece, i) => (i % 2 && !words ? piece : piece.replace(hole, `$1={${prop}}`)))
      .join('"');
  }
  // In a part whose own link leaves words to the caller that no layer draws, a part it holds that
  // leaves an attribute of that name (value="…") takes the caller's words.
  if (ctx.mode === "component")
    for (const name of ctx.passThrough ?? []) {
      const hole = new RegExp(`(\\s${name})=("…"|\\{…\\}|…)`);
      if (!hole.test(template)) continue;
      template = template.replace(hole, `$1={${name}}`);
      ctx.givenUsed.add(name);
      values[name] = {
        expr: addProp(ctx, name, {
          type: "string",
          design: "the words the link leaves to the caller",
        }),
      };
    }
  // A piece a variant property switches ({variant ? " quiet" : ""}) is on when the variant's value
  // is the piece's own name (variant=quiet is the quiet prop); one that sets an attribute of the
  // property's name ({size ? " size=…" : ""}) is on when the link's values map the value, and takes
  // it (size=large is size="large"; a value the link does not map leaves it out).
  for (const p of parseTemplate(template)) {
    if (p.yes === undefined || !(p.prop in info.variant)) continue;
    const value = String(info.variant[p.prop]);
    // A true/false property is the piece's own switch, as it always was.
    const mappedValue = String(link.values?.[p.prop]?.[value] ?? value);
    if (/^(true|false)$/.test(value) || /^(true|false)$/.test(mappedValue)) continue;
    const named = p.yes.match(/^\s*([A-Za-z][\w-]*)(=…)?\s*$/);
    if (!named) continue;
    const piece = `{${p.prop} ? ${JSON.stringify(p.yes)} : ${JSON.stringify(p.no)}}`;
    let on = "";
    if (named[2] && named[1] === p.prop) {
      const mapped = link.values?.[p.prop]?.[value];
      if (mapped !== undefined) on = ` ${p.prop}=${JSON.stringify(String(mapped))}`;
    } else if (!named[2] && named[1] === value) on = ` ${named[1]}`;
    template = template.replace(piece, on);
  }
  // An icon the instance swaps is the icon the code draws: the template's own ({icon ? "<PlusIcon />"
  // : ""}) names the part's default.
  for (const p of parseTemplate(template)) {
    if (p.yes === undefined || !/^<[A-Z]\w*Icon \/>$/.test(p.yes)) continue;
    const shown = children(doc, n).find(
      (m) =>
        (m.type === "instance" || m.type === "frame") &&
        (m.prop_refs?.visible === p.prop || m.name === p.prop),
    );
    // The property may show a frame that holds the icon (an Alert's icon-slot): its one instance.
    const layer =
      shown?.type === "frame"
        ? children(doc, shown).find((k) => k.type === "instance" && k.visible !== false)
        : shown;
    const icon = layer ? componentOf(doc, layer) : null;
    const iconLink = icon ? linkOf(doc, icon.comp, icon.set, ctx.opts.connect) : null;
    if (!iconLink?.name || !/Icon$/.test(iconLink.name) || p.yes === `<${iconLink.name} />`)
      continue;
    template = template.replace(
      `${p.prop} ? ${JSON.stringify(p.yes)}`,
      `${p.prop} ? ${JSON.stringify(`<${iconLink.name} />`)}`,
    );
  }
  // A toggle of a group that chooses one is told by its words: its value is its label (the group's
  // value is the one drawn pressed, below).
  if ("pressed" in info.variant && /\svalue="…"/.test(template) && /\{label\}/.test(template))
    template = template.replace(/\svalue="…"/, " value={label}");
  el.template = template;
  // A call's template (a toast) fills the object it is given too.
  const pieces = parseTemplate(template, { deep: Boolean(link.raw) });
  const placed = placements(pieces);
  const mirrors = descendants(doc, n);
  for (const [axis, value] of Object.entries(info.variant)) {
    const mapped = link.values?.[axis]?.[value] ?? value;
    // A variant whose values are numbers (a group's spacing) is a number prop in the code.
    values[axis] =
      mapped === "true" || mapped === "false" || typeof mapped === "boolean"
        ? { bool: mapped === "true" || mapped === true }
        : typeof mapped === "number" ||
            // A value the link maps to words (Display's size="64") stays words, and so does one of
            // a part this tool wrote, whose variant is typed by its values as written ("1" | "2").
            (/^-?\d+(\.\d+)?$/.test(String(mapped)) &&
              link.values?.[axis]?.[value] === undefined &&
              !link.generated)
          ? { expr: String(mapped) }
          : { literal: String(mapped) };
  }
  ctx.wordsAnyNode = ctx.mode === "component" && Boolean(el.sem?.node);
  ctx.exposing = ctx.mode === "component" && Boolean(n.exposed);
  for (const [prop, def] of Object.entries(defs)) {
    const v = given[prop] ?? def.default;
    if (def.type === "boolean") values[prop] = { bool: v === true || v === "true" };
    else if (def.type === "variant") values[prop] = { literal: String(v) };
    else if (def.type === "text") {
      if (!(prop in placed)) continue;
      // Two layers may draw the prop (a status quiet and strong): the one the instance shows.
      const drawing = mirrors.filter((m) => m.prop_refs?.characters === prop);
      const bound = drawing.find((m) => shownIn(doc, m, n, given, defs)) ?? drawing[0];
      // Words with no layer in the instance (an empty state, an icon button's label, a
      // placeholder under a value) are the part's own unless the design changed them; changed,
      // they are keyed by the instance's layer name.
      // A layer the instance hides draws no words: nothing to key.
      if (bound && !shownIn(doc, bound, n, given, defs)) continue;
      if (!bound) {
        if (v === def.default || String(v) === "") continue;
        // A prop another variant draws (a short mark, a count) is not drawn in this one: the
        // variant says what the row is, so there are no words to key.
        if (placed[prop] === "attr" && drawnByAnotherVariant(doc, info, prop)) continue;
        // Changed words with no layer in the instance are keyed by the instance's layer name. A
        // prop the part takes as an attribute (an empty state) gets them; words the part shows
        // as its content (a label), with no layer for them (an icon-only button), are its
        // accessible name.
        const to = placed[prop] === "attr" ? prop : "ariaLabel";
        // Words written as their key and words in the value ("gym.set.target: Target {weight}")
        // are keyed by the value, so two words with values sit on one instance (a SetRow's tick
        // and target labels); each {name} is data, as in a layer's name.
        const own = String(v).match(/^([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9-]+)+): (.*)$/s);
        if (own)
          values[to] = KEYED.test(String(v))
            ? wordsExpr(ctx, n, String(v), own[2])
            : wordsExpr(ctx, n, own[1], own[2]);
        else if (keyOf(n.name)) values[to] = wordsExpr(ctx, n, n.name, v);
        // An option's value names the option to its group (an OptionCard's "priya-shah"): data,
        // not words.
        else if (ctx.opts.literal) values[to] = { literal: String(v), todo: true };
        else if (prop === "value" && to === prop) values[to] = wordsExpr(ctx, n, "{value}", v);
        else {
          fault(
            ctx,
            "text-not-key",
            n,
            to === "ariaLabel"
              ? `"${String(v).slice(0, 40)}" names the ${info.name}, which has no layer for it (its aria-label): name the instance by its word key`
              : `"${String(v).slice(0, 40)}" is the ${info.name}'s ${prop}, with no layer for it: name the instance by its word key`,
          );
        }
        if (values[to]?.todo)
          values[to] = {
            expr: `${JSON.stringify(values[to].literal)} /* TODO-words */`,
            wordKey: values[to].wordKey,
          };
        continue;
      }
      const name =
        bound && bound.name !== (node(doc, bound.mirrorOf)?.name ?? bound.name)
          ? bound.name
          : bound?.name;
      // The words drawn are the layer's: an instance's prop can lag what its layer says.
      const drawn = typeof bound?.characters === "string" ? bound.characters : v;
      const w = wordsExpr(
        ctx,
        bound ?? n,
        keyOf(name) || /^\{/.test(name ?? "") ? name : (bound?.name ?? prop),
        drawn,
        placed[prop] === "attr" && link.name && !link.entry
          ? `ComponentProps<typeof ${link.name}>[${JSON.stringify(prop)}]`
          : null,
        { attr: placed[prop] === "attr" },
      );
      // Words drawn only when their data is given (--optional), as an attribute: the attribute
      // is given then.
      if (w.optional && w.expr && placed[prop] === "attr")
        w.expr = `${w.optional} ? ${w.expr} : undefined`;
      // A number a held part (PageHeader's count={…}, its PageCount) shows as an attribute its code
      // takes as a number is the screen's data, of the attribute's type: a prop named for the
      // part, its sample the number drawn.
      if (
        ctx.mode === "screen" &&
        ctx.inHeld &&
        !w.todo &&
        placed[prop] === "attr" &&
        link.name &&
        !link.entry &&
        codeTakesNumber(link, prop) &&
        /^\d+$/.test(w.expr ?? "")
      ) {
        addImport(ctx, "react", "ComponentProps", true);
        values[prop] = {
          expr: addProp(ctx, camel(link.name), {
            unique: true,
            sample: Number(w.expr),
            type: `ComponentProps<typeof ${link.name}>[${JSON.stringify(prop)}]`,
            chain: mirrorChain(ctx.doc, bound ?? n),
          }),
        };
        continue;
      }
      values[prop] = w.todo
        ? { expr: `${JSON.stringify(w.literal)} /* TODO-words */`, wordKey: w.wordKey }
        : // A part's text property takes words: a number drawn as the design's sample is its words.
          /^-?\d+(\.\d+)?$/.test(w.expr ?? "")
          ? { literal: w.expr }
          : w;
    } else if (def.type === "slot") {
      // A slot the part's own link leaves to the caller is passed on, not filled with the sample.
      if (ctx.mode === "component" && ctx.given.has(camel(prop))) {
        if (!(prop in placed))
          fault(ctx, "link-incomplete", n, `"${info.name}"'s link has no {${prop}} for the slot`);
        values[prop] = { expr: givenProp(ctx, camel(prop)) };
        continue;
      }
      // A part of the library leaves what a nested part's slot holds to its caller, as it does the
      // nested part's other properties: the sample in the slot (an ErrorState's "Try again") is a
      // picture of a use, not words of the part's own.
      if (ctx.mode === "component" && ctx.doc.file?.endsWith("library.figcraft")) {
        values[prop] = { expr: "…" };
        continue;
      }
      const frame = mirrors.find(
        (m) =>
          m.prop_refs?.slot === prop ||
          (m.overrides?.includes("slot") && node(doc, m.mirrorOf)?.prop_refs?.slot === prop),
      );
      // A slot the instance hides (its boolean is off) holds nothing the code draws.
      if (!frame || !shownIn(doc, frame, n, given, defs)) continue;
      // The slot --draw names (by its id: one sheet's content) is the caller's place.
      if (ctx.mode === "screen" && drawn(ctx, frame)) {
        const place = build(ctx, frame, {
          parentLayout: frame.layout,
          key: `${el.key}/${prop}`,
          inSlot: true,
        });
        if (place) values[prop] = { elements: [place], slotFrame: frame };
        continue;
      }
      const seen = new Map();
      const kids = buildKids(
        ctx,
        children(doc, frame).filter((k) => k.visible !== false),
        (k) => {
          const nm = k.name ?? "layer";
          const count = (seen.get(nm) ?? 0) + 1;
          seen.set(nm, count);
          return build(ctx, k, {
            parentLayout: frame.layout,
            key: `${el.key}/${prop}/${nm}${count > 1 ? `#${count}` : ""}`,
            inSlot: true,
          });
        },
        `${info.name}:${prop}`,
      );
      if (!kids.length) continue;
      if (!(prop in placed))
        fault(
          ctx,
          "link-incomplete",
          frame,
          `"${info.name}"'s link has no {${prop}} for the slot's content`,
        );
      values[prop] = { elements: slotHeld(ctx, frame, kids), slotFrame: frame };
    }
  }
  // A nested part the part exposes (SettingSentence's SelectTrigger and Switch, Letterhead's
  // PaperHead) gives its properties to the part: a design cannot bind them to the part's own, so
  // its words, its booleans and its true/false variants (checked) are the part's props, passed
  // through. A screen's instance gives them from the nested part as it draws it (below).
  ctx.exposing = false;
  if (ctx.mode === "component" && n.exposed) exposeProps(ctx, n, info, link, el, values);
  // A part this tool wrote shows data its design gives no property for (a count in a nested part):
  // pass what this instance's layer shows.
  if (link.spec && ctx.opts.partProps) {
    const deep = deepDescendants(doc, n);
    for (const [prop, p] of ctx.opts.partProps(link.spec)) {
      if (p.exposed) {
        if (!(prop in values)) passExposed(ctx, n, deep, el, values, prop, p);
        continue;
      }
      // The zone and currency the part's data is drawn in are the caller's, passed on.
      if (p.layer == null && (prop === "timeZone" || prop === "currency")) {
        if (prop in values) continue;
        if (!ctx.props.has(prop))
          ctx.props.set(prop, {
            type: p.type,
            sig: p.sig ?? p.type,
            design: prop === "timeZone" ? "the zone its times are in" : "the money's currency",
          });
        if (ctx.mode === "screen") {
          const at = ctx.variantAt ?? 0;
          ctx.samples ??= new Map();
          if (!ctx.samples.has(at)) ctx.samples.set(at, new Map());
          ctx.samples.get(at).set(prop, prop === "timeZone" ? "Australia/Sydney" : "AUD");
        }
        values[prop] = { expr: prop };
        if (!new RegExp(`\\s${prop}=`).test(el.template))
          el.template = el.template.replace(/\s*\/>$/, ` ${prop}={${prop}} />`);
        continue;
      }
      if (p.layer == null || prop in values) continue;
      // A picture the part takes (a Photo's tile): the picture this instance's layer shows is the
      // screen's data, exported beside the screen.
      if (p.picture) {
        const ids = new Set([p.layer, ...(p.chain ?? [])]);
        // A product file's earlier copy of the part knows the layer by its name.
        const m =
          deep.find(
            (d) => d.visible !== false && [d.id, ...mirrorChain(doc, d)].some((id) => ids.has(id)),
          ) ?? deep.find((d) => d.visible !== false && d.name === p.layerName);
        const image = (m?.fills ?? [])
          .filter((f) => f.visible !== false && f.type === "image")
          .at(-1);
        if (!image) continue;
        ctx.pictures.set(m.id, image.image);
        values[prop] = {
          expr: addProp(ctx, prop, {
            unique: ctx.mode === "screen",
            type: p.type,
            optional: true,
            design: "the picture the layer shows",
            layer: m.id,
          }),
        };
        if (!new RegExp(`\\s${prop}=`).test(el.template))
          el.template = el.template.replace(/\s*\/>$/, ` ${prop}={${prop}} />`);
        continue;
      }
      if (
        p.variants &&
        !p.variants.some((v) => Object.entries(v).every(([a, x]) => (info.variant[a] ?? x) === x))
      )
        continue;
      // The library's part is known by its layer's id in the library as it is now; a product file
      // that holds an earlier copy knows the layer by the field it is named for.
      const m =
        deep.find((d) => mirrorChain(doc, d).includes(p.layer)) ??
        (link.spec.file !== doc.file
          ? deep.find((d) =>
              [d.id, ...mirrorChain(doc, d)].some((id) => node(doc, id)?.name === `{${prop}}`),
            )
          : undefined) ??
        // A nested part the file swapped (another size of the button) draws the layer from the
        // nested part's own copy: the same layer further up its sources.
        deep.find(
          (d) =>
            d.type === "text" &&
            d.visible !== false &&
            (p.chain ?? []).some((s) => mirrorChain(doc, d).includes(s)),
        ) ??
        // Swapped for another variant of the nested part, the layer is that variant's: the one
        // that shows the same property, in the instance that is the nested part here.
        deep.find((d) => {
          if (d.type !== "text" || d.visible === false) return false;
          const host = node(doc, d.parent);
          if (host?.type !== "instance") return false;
          const ids = [host.id, ...mirrorChain(doc, host)];
          return (p.hosts ?? []).some(
            (h) => h.ref === d.prop_refs?.characters && h.ids.some((id) => ids.includes(id)),
          );
        });
      // The words drawn are the layer's: an instance's prop can lag what its layer says.
      const shown = m
        ? typeof m.characters === "string"
          ? m.characters
          : shownText(doc, m, n)
        : null;
      if (shown == null) continue;
      // A layer whose words have values ("trade.myDay.visitCount: Visit {n} of {total}") shows
      // the value among them: the sample is the value, of the part's type.
      const keyed = [m.id, ...mirrorChain(doc, m)]
        .map((id) => String(node(doc, id)?.name ?? "").match(KEYED))
        .find(Boolean);
      const value = keyed ? valuesIn(keyed[2], shown)?.[prop] : undefined;
      values[prop] =
        value !== undefined
          ? wordsExpr(ctx, m, `{${prop}}`, value, p.type)
          : wordsExpr(ctx, m, `{${prop}}`, shown);
      // The part formats what it is given (its money, its clock): it is given the value.
      const raw = p.helper && String(values[prop].expr ?? "").match(/^\w+\(([A-Za-z_]\w*)[,)]/);
      if (raw) values[prop] = { ...values[prop], raw: true };
      if (values[prop].todo)
        values[prop] = {
          expr: `${JSON.stringify(shown)} /* TODO-words */`,
          wordKey: values[prop].wordKey,
        };
      if (!new RegExp(`\\s${prop}=`).test(el.template))
        el.template = el.template.replace(/\s*\/>$/, ` ${prop}={${prop}} />`);
    }
  }
  // A hole the part has no property for is the nested part's, when the part wraps one part (a
  // sheet for an item is a sheet): that part's property of the name (its words, its slot's
  // content), or its frame of the name (what the frame holds).
  const wrapped = children(doc, n).filter((k) => k.type === "instance" && k.visible !== false);
  const host = wrapped.length === 1 && children(doc, n).length === 1 ? wrapped[0] : null;
  const hostInfo = host ? componentOf(doc, host) : null;
  for (const p of hostInfo ? pieces : []) {
    if (p.prop === undefined || p.yes !== undefined) continue;
    if (p.prop in values || p.prop in defs || p.prop in info.variant) continue;
    const hostDefs = hostInfo.comp.props ?? {};
    const hostGiven = host.kind?.props ?? {};
    const within = descendants(doc, host);
    const def = hostDefs[p.prop];
    if (def?.type === "text") {
      const bound = within.find((m) => m.prop_refs?.characters === p.prop);
      if (!bound || !shownIn(doc, bound, host, hostGiven, hostDefs)) continue;
      const named = Boolean(keyOf(bound.name)) || /^\{/.test(bound.name ?? "");
      const w = wordsExpr(
        ctx,
        bound,
        named ? bound.name : p.prop,
        hostGiven[p.prop] ?? def.default,
      );
      values[p.prop] = textProp(w);
      continue;
    }
    const frame =
      def?.type === "slot"
        ? within.find(
            (m) =>
              m.prop_refs?.slot === p.prop ||
              (m.overrides?.includes("slot") && node(doc, m.mirrorOf)?.prop_refs?.slot === p.prop),
          )
        : within.find((m) => m.type === "frame" && m.name === p.prop);
    if (!frame || !shownIn(doc, frame, host, hostGiven, hostDefs)) continue;
    // The slot --draw names (by its id) is the caller's place, drawn by hand.
    if (ctx.mode === "screen" && drawn(ctx, frame)) {
      const place = build(ctx, frame, {
        parentLayout: frame.layout,
        key: `${el.key}/${p.prop}`,
        inSlot: true,
      });
      if (place) values[p.prop] = { elements: [place], slotFrame: frame };
      continue;
    }
    const seen = new Map();
    const kids = buildKids(
      ctx,
      children(doc, frame).filter((k) => k.visible !== false),
      (k) => {
        const nm = k.name ?? "layer";
        const count = (seen.get(nm) ?? 0) + 1;
        seen.set(nm, count);
        return build(ctx, k, {
          parentLayout: frame.layout,
          key: `${el.key}/${p.prop}/${nm}${count > 1 ? `#${count}` : ""}`,
          inSlot: true,
        });
      },
      `${hostInfo.name}:${p.prop}`,
    );
    if (kids.length) values[p.prop] = { elements: slotHeld(ctx, frame, kids), slotFrame: frame };
  }
  // A hole the link leaves to the code ({…}) that names a part the instance holds (RecordLayout's
  // recordHeader={…} and its RecordHeader): that instance, as the design fills it, is the value.
  for (const [, attr] of String(el.template ?? "").matchAll(/\s(\w+)=\{…\}/g)) {
    // A boolean of the hole's name (PageHeader's count) shows the part; off, the part is not drawn.
    if (defs[attr]?.type === "boolean" && given[attr] === false) continue;
    if (attr in values && defs[attr]?.type !== "boolean") continue;
    const held = heldFor(doc, n, attr);
    if (!held) continue;
    const outer = ctx.inHeld;
    ctx.inHeld = true;
    const built = build(ctx, held, {
      parentLayout: n.layout,
      key: `${el.key}/${attr}`,
      inSlot: true,
    });
    ctx.inHeld = outer;
    if (!built) continue;
    values[attr] = { elements: [built], slotFrame: held };
    el.template = el.template.replace(`${attr}={…}`, `${attr}={${attr}}`);
  }
  // A part whose children are parts (a Field: its label, its input or select, its description)
  // leaves its children to the code ({…} between its tags): they are the instance's own parts, as
  // the design draws them, each through its own link.
  if (/>\{…\}</.test(el.template ?? "") && !("children" in values)) {
    const kids = children(doc, n).filter(
      (k) => k.visible !== false && shownIn(doc, k, n, given, defs),
    );
    // A frame among them (a Field's control, its FieldContent) is drawn as the design lays it out.
    if (kids.length && kids.every((k) => k.type === "instance" || k.type === "frame")) {
      const built = kids
        .map((k, i) =>
          build(ctx, k, {
            parentLayout: n.layout,
            key: `${el.key}/children/${k.name ?? "part"}#${i + 1}`,
            inSlot: true,
          }),
        )
        .filter(Boolean);
      if (built.length) {
        values.children = { elements: built, slotFrame: n };
        el.template = el.template.replace(/>\{…\}</, ">{children}<");
      }
    }
  }
  // A hole that is no property of the part but names a layer it holds (a Dialog's {footer}): the
  // parts that layer holds, as the design draws them.
  for (const p of pieces) {
    if (p.prop === undefined || p.yes !== undefined || p.prop in values || p.prop in defs) continue;
    if (!/^[a-z]\w*$/.test(p.prop)) continue;
    const layer = children(doc, n).find(
      (k) => k.type === "frame" && k.visible !== false && camel(k.name ?? "") === p.prop,
    );
    if (!layer) continue;
    const kids = children(doc, layer).filter((k) => k.visible !== false);
    // The layer --draw names (by its id: a sheet's content) is the caller's place, drawn by hand.
    const built =
      (ctx.mode === "screen" && drawn(ctx, layer)
        ? [build(ctx, layer, { parentLayout: n.layout, key: `${el.key}/${p.prop}`, inSlot: true })]
        : null) ??
      kids
        .map((k, i) =>
          build(ctx, k, {
            parentLayout: layer.layout,
            key: `${el.key}/${p.prop}/${k.name ?? "part"}#${i + 1}`,
            inSlot: true,
          }),
        )
        .filter(Boolean);
    if (built.length) values[p.prop] = { elements: slotHeld(ctx, layer, built), slotFrame: layer };
  }
  // A capitalised name in braces that is no property of the part is the code's own (icon={Check}).
  el.names = [];
  for (const p of pieces) {
    if (p.prop === undefined || p.yes !== undefined || p.prop in values) continue;
    if (/^[A-Z][A-Za-z0-9]*$/.test(p.prop) && !(p.prop in defs)) {
      values[p.prop] = { expr: p.prop };
      el.names.push(p.prop);
    }
  }
  if (values.ariaLabel && !/\saria-label=/.test(el.template))
    el.template = el.template.replace(/^<([\w.]+)/, "<$1 aria-label={ariaLabel}");
  // An entry of a list (a tab bar's tab) is an object, not an element: its words are keyed by the
  // instance's name, and its key, where the design gives none, is that name's last part (else the
  // words, as one name).
  if (link.entry) {
    for (const [prop, def] of Object.entries(defs)) {
      if (def.type !== "text") continue;
      const said = given[prop] ?? def.default;
      if (keyOf(n.name)) values[prop] = wordsExpr(ctx, n, n.name, said);
      else if (ctx.opts.literal) values[prop] = { literal: String(said), todo: true };
      else
        fault(
          ctx,
          "text-not-key",
          n,
          `"${String(said).slice(0, 40)}" is the ${info.name}'s ${prop}: name the instance by its word key`,
        );
    }
    delete values.ariaLabel;
    if (!values.key) {
      const said = Object.entries(defs).find(([, d]) => d.type === "text");
      const words = said ? String(given[said[0]] ?? said[1].default ?? "") : "";
      values.key = {
        literal: keyOf(n.name)
          ? keyOf(n.name).split(".").at(-1)
          : camel(words || n.name || "entry"),
      };
    }
    el.values = values;
    el.tokens = [];
    return el;
  }
  // An icon the instance draws whatever its property says (an icon-only button's, which no
  // property shows or hides) is drawn: the template's icon for that property is on.
  for (const p of pieces) {
    if (p.yes === undefined || !/^<[A-Z]\w*Icon \/>$/.test(p.yes)) continue;
    const layer = children(doc, n).find(
      (m) => m.type === "instance" && (m.prop_refs?.visible === p.prop || m.name === p.prop),
    );
    if (layer && layer.visible !== false && !layer.prop_refs?.visible)
      values[p.prop] = { bool: true };
  }
  // A group that chooses one starts on the toggle the design draws pressed (a chosen day).
  if (/^<\w+ type="single"/.test(el.template)) {
    const pressed = slotFrames(doc, n)
      .flatMap((f) => children(doc, f))
      .find(
        (k) =>
          k.type === "instance" &&
          k.visible !== false &&
          componentOf(doc, k)?.variant.pressed === "true",
      );
    const words = pressed
      ? descendants(doc, pressed).find((m) => m.prop_refs?.characters === "label")
      : null;
    const shown = words ? shownText(doc, words, pressed) : null;
    if (shown != null)
      el.template = el.template.replace(
        /^<\w+/,
        (s) => `${s} defaultValue={${JSON.stringify(shown)}}`,
      );
  }
  el.values = values;
  ctx.wordsAnyNode = false;
  // A part a press lands on (--press) takes the rest of its props from the hand-written export.
  if (ctx.mode === "component" && ctx.press.has(n.name ?? "")) {
    el.press = addProp(ctx, `${n.name}Press`, {
      type: `Partial<ComponentProps<typeof ${link.name}>>`,
      optional: true,
      design: "the press, its handler and its accessibility, from the hand-written export",
    });
    addImport(ctx, "react", "ComponentProps", true);
  }
  // On a screen each pressed instance takes its own (a sheet's two buttons, a set's three cells),
  // the same instance in every state of the screen.
  // In a list's row it is the row's own (lists.mjs).
  const said = ctx.mode === "screen" ? (keyOf(n.name) ?? pressKey(doc, n)) : null;
  // What a handler the link leaves to the code (a phone part's onPress={…}) is named for.
  if (said) el.said = said.split(".").at(-1);
  if (
    ctx.mode === "screen" &&
    (ctx.press.has(n.name ?? "") ||
      // or by its part's name, the one a layer named "ProgramLine / phone" (a slash and spaces
      // a marker line cannot hold) is drawn with
      (link.name && ctx.press.has(link.name)) ||
      (said && ctx.press.has(said)) ||
      // A control (a button, a tab, a toggle) is pressed wherever a screen draws it, unless its
      // link leaves its handler to the code already (onPress={…}).
      (CONTROL.test(info.name ?? "") &&
        !/^(Kbd)$/.test(info.name ?? "") &&
        !/\son[A-Z]\w*=\{…\}/.test(link.template ?? "")) ||
      // A part drawn pressable (a phone number to call) is pressed where the screen draws it.
      info.variant?.pressable === "true")
  ) {
    // Named for what it does: its words' key (trade.roster.week.previous is previousPress). One
    // pressed by its part's name is named for the part, whatever words it shows: every row of a
    // list of it takes the same press (a week's VisitChips, one with a note).
    const byPart = !(said && ctx.press.has(said)) && Boolean(link.name && ctx.press.has(link.name));
    // A pressable part with no key of its own is named for the label it shows (Phone is phonePress).
    const shown =
      info.variant?.pressable === "true" && typeof given.label === "string" ? given.label : null;
    el.press = addProp(
      ctx,
      `${byPart ? link.name : said ? said.split(".").at(-1) : (shown ?? n.name)} press`,
      {
        unique: true,
        type: `Partial<ComponentProps<typeof ${link.name}>>`,
        optional: true,
        design: "the press, its handler and its accessibility, from the hand-written export",
      },
    );
    addImport(ctx, "react", "ComponentProps", true);
  }
  // On a screen a control a person types in or chooses with (an Input, a Select, a Checkbox) takes
  // its value and its change from the hand-written export, named for what it holds: its Field's
  // label key (trade.timeOff.form.from is fromInput), else its own key or {field}.
  if (ctx.mode === "screen" && !el.press && INPUT.test(info.name ?? "")) {
    // A chooser drawn by its trigger (Select's) takes its value on the part its link opens with.
    const root = String(link.template ?? "").match(/^<([A-Z]\w*)/)?.[1] ?? link.name;
    // A chooser with no label of its own is named for the words it shows until chosen
    // (gym.programs.bank.allEquipment is allEquipmentSelect).
    const said =
      fieldKey(doc, n) ??
      (root === "Select" ? (pressKey(doc, n)?.split(".").at(-1) ?? null) : null);
    if (root !== link.name) el.pressOn = root;
    // A chooser that cannot draw without its options and value (SearchSelect) takes all of them.
    const whole = GIVEN_WHOLE.test(root);
    el.press = addProp(ctx, `${said ?? n.name} ${root}`, {
      unique: true,
      type: whole ? `ComponentProps<typeof ${root}>` : `Partial<ComponentProps<typeof ${root}>>`,
      optional: !whole,
      design: "the value, its change and its name, from the hand-written export",
    });
    addImport(ctx, "react", "ComponentProps", true);
  }
  // A part the link's Semantics give props (Checkbox=props) takes them after its own. A part whose
  // link opens with another element (SelectTrigger's Select) takes them on that element, where its
  // value and its change are (SettingSentence's select).
  if (el.sem?.props) {
    const opens = String(link.template ?? "").match(/^<([A-Z]\w*)/)?.[1] ?? link.name;
    if (opens !== link.name) el.spreadOn = opens;
    // The part's name for a screen reader is the part's own, not its opening element's: a Select
    // has no element to carry it, its trigger does.
    const named = el.spreadOn ? ` & ${NAME_PROPS}` : "";
    el.spread = addProp(ctx, `${camel(n.name)}Props`, {
      type: `Partial<ComponentProps<typeof ${opens}>> & ${DATA_PROPS}${named}`,
      optional: true,
      design: "what the caller gives the part inside: its state, its handler, its name",
    });
    addImport(ctx, "react", "ComponentProps", true);
  }
  // An instance is sized as it sits in its parent only when it says so; else the part sizes itself.
  el.tokens = n.child_layout
    ? sizeTokens(ctx, n, parentLayout, false).filter(
        (t) => t && !(t === "shrink-0" && sizingOf(n).h !== "fixed"),
      )
    : [];
  // On a desk-only screen, a part whose slot (its own first layer) holds a row of controls wraps
  // that row on a phone, as the screen's own rows of controls do (the bank's filters in a
  // PanelRow).
  if (deskOnly(ctx) && slotOfControls(doc, n)) el.tokens.push("max-md:*:flex-wrap");
  // An icon drawn at a size of its own (not its component's) says the size: a button sizes the
  // icons it holds, a bare one would be drawn at the icon's own 24.
  if (
    ctx.platform !== "native" &&
    !n.child_layout &&
    info.name?.startsWith("icon/") &&
    n.overrides?.includes("size") &&
    n.width === n.height
  )
    el.tokens.push(sizeCls("size", n.width), "shrink-0");
  // A part resized where it sits in a row, with no sizing of its own (a table's head, drawn as
  // wide as the cells under it), keeps that width: the design holds it at the width it was given.
  if (
    ctx.platform !== "native" &&
    !n.child_layout &&
    !info.name?.startsWith("icon/") &&
    n.overrides?.includes("size") &&
    parentLayout?.mode === "horizontal" &&
    typeof n.width === "number" &&
    n.width !== info.comp?.width
  )
    el.tokens.push(sizeCls("w", n.width), "shrink-0");
  el.tokens.push(...overrideTokens(ctx, n));
  // On a phone screen, a part the instance pins to a height of its own (a photo in a tile that is
  // as tall as what it holds) keeps that height: the part fills its place, which has none.
  if (
    ctx.platform === "native" &&
    ctx.mode === "screen" &&
    n.overrides?.includes("resizing") &&
    sizingOf(n).v === "fixed"
  ) {
    const h = typeof n.height === "number" ? n.height : info.comp?.height;
    // Its proportions locked (a photo held to 3:4 at a tile's size): its width, and the height
    // the ratio gives it.
    if (n.constrain_proportions === true && n.width > 0 && h > 0) {
      const [rw, rh] = ratioOf(n.width, h);
      el.tokens = el.tokens.filter((t) => !/^(height|aspectRatio):/.test(t));
      if (sizingOf(n).h === "fixed" && !el.tokens.some((t) => /^width:/.test(t)))
        el.tokens.push(`width:${px(n.width)}`);
      el.tokens.push(`aspectRatio:${rw} / ${rh}`);
      el.pinnedHeight = true;
    } else if (typeof h === "number") {
      el.tokens = el.tokens.filter((t) => !/^height:/.test(t));
      el.tokens.push(`height:${px(h)}`);
      el.pinnedHeight = true;
    }
  }
  // A slot frame the instance stretches across the part (a day's cell whose chips fill it) where
  // the part's own hugs: its children stretch (the slot is a child of the part's root).
  if (
    ctx.platform !== "native" &&
    (n.children ?? []).some((k) => {
      const m = node(doc, k);
      const own = m?.mirrorOf ? node(doc, m.mirrorOf) : null;
      return (
        m?.prop_refs?.slot &&
        m.overrides?.includes("resizing") &&
        m.child_layout?.sizing_h === "fill" &&
        own?.child_layout?.sizing_h !== "fill"
      );
    })
  )
    el.tokens.push("*:self-stretch");
  // A part that hugs (its root is w-fit) stretched across its parent on a screen is as wide as
  // the parent: the stretch alone loses to the part's own width.
  if (
    ctx.mode === "screen" &&
    ctx.platform !== "native" &&
    el.tokens.includes("self-stretch") &&
    sizingOf(info.comp).h === "hug"
  )
    el.tokens.push("w-auto");
  // An icon whose glyph the instance colours (a quiet chevron beside quiet words) is drawn in
  // that colour: an icon takes its colour from the words' colour around it.
  if (ctx.platform !== "native" && info.name?.startsWith("icon/")) {
    const inks = new Set();
    for (const m of descendants(ctx.doc, n)) {
      if (m.visible === false || !m.overrides?.includes("strokes")) continue;
      const s = (m.strokes ?? []).filter((x) => x.visible !== false)[0];
      const id = m.bound?.stroke ?? m.bound?.["strokes/0/color"];
      const c = s && id ? tokens.webColour(ctx.doc, id, ctx.roles, s) : null;
      if (c && !c.fault) inks.add(`text-${c.role}`);
    }
    if (inks.size === 1) {
      // Coloured by hand, it stands outside a part that would size it: it says its size too.
      if (!el.tokens.some((t) => /^(size|w|h)-/.test(t)) && n.width === n.height)
        el.tokens.push(sizeCls("size", n.width), "shrink-0");
      el.tokens.push(...inks);
    }
  }
  return el;
}

/**
 * What an instance changes on its part: another fill, stroke colour or padding, or another colour
 * for its words. The part takes them as classes (packages/ui's parts merge className).
 */
function overrideTokens(ctx, n) {
  if (ctx.platform === "native") return [];
  const changed = new Set(n.overrides ?? []);
  const b = n.bound ?? {};
  const out = [];
  const role = (what, paint, id) => {
    const c = tokens.webColour(ctx.doc, id, ctx.roles, paint);
    if (c.fault)
      fault(
        ctx,
        c.fault.startsWith("raw") ? "raw-value" : "missing-role",
        n,
        `${what}: ${c.fault}`,
      );
    return c.fault ? null : c.role;
  };
  if (changed.has("fills")) {
    const f = (n.fills ?? []).filter((x) => x.visible !== false).at(-1);
    const r = f?.type === "solid" ? role("fill", f, b.fill ?? b["fills/0/color"]) : null;
    if (r) out.push(`bg-${r}`);
  }
  if (changed.has("strokes")) {
    const s = (n.strokes ?? []).filter((x) => x.visible !== false)[0];
    const r = s ? role("stroke", s, b.stroke ?? b["strokes/0/color"]) : null;
    if (r) out.push(`border-${r}`);
    // A dashed edge the instance draws whole (or a whole one it dashes) is said too.
    const own = componentOf(ctx.doc, n)?.comp;
    const dashed = (x) => Boolean(x?.stroke?.dashes?.length);
    if (r && own && dashed(own) !== dashed(n))
      out.push(dashed(n) ? "border-dashed" : "border-solid");
  }
  // An instance that changes its part's corners (a record's square avatar) says the new ones.
  if (changed.has("corners")) {
    const radii = n.corners?.radii;
    if (radii?.length && radii.every((r) => r === radii[0])) {
      const r = tokens.corner(ctx.doc, radii[0], b.cornerRadius);
      if (r.fault) fault(ctx, "raw-value", n, `corner: ${r.fault}`);
      else if (r.cls) out.push(`rounded-${r.cls}`);
    }
  }
  // An instance that changes its part's gap (a sheet's Field, label nearer its input) says the new one.
  if (changed.has("gap") && n.layout && !/^space/.test(n.layout.main_align ?? "")) {
    const g = tokens.space(ctx.doc, n.layout.gap, b.gap);
    if (g.fault) fault(ctx, "raw-value", n, `gap: ${g.fault}`);
    else out.push(`gap-${g.step ?? "0"}`);
  }
  if (changed.has("padding") && n.layout) out.push(...paddingTokens(ctx, n));
  // A part that is one frame under its own (a line tab's trigger over its underline) is padded
  // on that frame: the instance changes the padding there.
  else {
    // (a frame of its own: a part it holds, a Field's Textarea, pads itself)
    const padded = children(ctx.doc, n).filter(
      (m) =>
        m.type !== "instance" &&
        m.layout &&
        m.overrides?.includes("padding") &&
        // A slot frame's padding is its held box's (slotHeld), not the part's.
        !m.overrides.includes("slot") &&
        !m.prop_refs?.slot,
    );
    if (padded.length === 1) {
      const p = paddingTokens(ctx, padded[0]);
      // No padding at all is said too: the part's own would stay otherwise.
      out.push(...(p.length ? p : ["p-0"]));
    }
  }
  const words = new Set();
  for (const m of descendants(ctx.doc, n)) {
    if (m.type !== "text" || m.visible === false || !m.overrides?.includes("fills")) continue;
    const f = (m.fills ?? []).filter((x) => x.visible !== false).at(-1);
    const r = f?.type === "solid" ? role("text colour", f, m.bound?.fill) : null;
    if (r) words.add(`text-${r}`);
  }
  if (words.size === 1) out.push(...words);
  return out;
}

/**
 * Whether a layer inside an instance is drawn: neither it nor a layer holding it (up to the
 * instance) is hidden, by its own flag or by a boolean property the instance turns off.
 */
function shownIn(doc, layer, inst, given, defs) {
  for (let k = layer; k && k.id !== inst.id; k = k.parent != null ? node(doc, k.parent) : null) {
    const ref = k.prop_refs?.visible;
    if (ref && ref in defs) {
      if ((given[ref] ?? defs[ref]?.default) === false) return false;
      if ((given[ref] ?? defs[ref]?.default) === true) continue;
    }
    if (k.visible === false) return false;
  }
  return true;
}

/** Whether a variant of the instance's set other than its own has a text layer for the prop. */
function drawnByAnotherVariant(doc, info, prop) {
  if (!info.set) return false;
  const has = (n) =>
    children(doc, n).some(
      (k) => k.prop_refs?.characters === prop || (k.type !== "instance" && has(k)),
    );
  return children(doc, info.set).some((v) => v.id !== info.comp.id && has(v));
}

/**
 * What a slot holds, as the part is given it: when the instance changes the slot frame's gap (a
 * sheet's fields nearer each other than the part spaces them) or its padding (a queue's rows
 * inset in their card), held in a box with that gap and padding.
 */
function slotHeld(ctx, frame, kids) {
  const L = frame?.layout;
  // A slot the instance pins to a height of its own (a photo tile's, so its photo fills what its
  // words leave): what it holds sits in a box of that height, laid out as the slot is.
  if (
    L &&
    frame.overrides?.includes("resizing") &&
    sizingOf(frame).v === "fixed" &&
    typeof frame.height === "number" &&
    kids.length
  ) {
    const native = ctx.platform === "native";
    // In a part that fills its place's height (a screen's body), the slot's height is what is
    // left: it fills, and what it holds may fill it in turn (a photo).
    const owner = ctx.doc.resolved.get(frame.parent) ?? ctx.doc.nodes[frame.parent];
    const fills = owner && sizingOf(owner).v === "fill";
    const height = fills
      ? native
        ? ["flex:1", "minHeight:0"]
        : ["flex-1", "min-h-0"]
      : [native ? `height:${px(frame.height)}` : sizeCls("h", frame.height)];
    return [
      {
        key: `${kids[0].key}#pinned`,
        id: frame.id,
        name: frame.name ?? "slot",
        tag: "box",
        tokens: [
          ...layoutTokens(ctx, frame),
          ...height,
          native ? 'alignSelf:"stretch"' : "self-stretch",
        ],
        when: null,
        children: kids,
        text: null,
        part: null,
      },
    ];
  }
  if (!L || ctx.platform === "native" || !kids.length) return kids;
  // One element may be a list the screen maps (a queue's rows): its gap holds between them too.
  const gapped = frame.overrides?.includes("gap");
  const padded = frame.overrides?.includes("padding");
  if (!gapped && !padded) return kids;
  const g = gapped ? tokens.space(ctx.doc, L.gap, frame.bound?.gap) : { step: null };
  if (g.fault) {
    fault(ctx, "raw-value", frame, `gap: ${g.fault}`);
    return kids;
  }
  const pad = padded ? paddingTokens(ctx, frame) : [];
  // The wrapper holds the slot's elements in the part's place, so it lines them up as the slot
  // does: a bar chart's columns of different heights stand on one line (items-end).
  const crossAlign = { center: "items-center", max: "items-end", baseline: "items-baseline" }[
    L.cross_align
  ];
  return [
    {
      key: `${kids[0].key}#held`,
      id: frame.id,
      name: frame.name ?? "slot",
      tag: "box",
      tokens: [
        "flex",
        ...(L.mode === "vertical" ? ["flex-col"] : []),
        ...(gapped ? [`gap-${g.step ?? "0"}`] : []),
        ...pad,
        ...(crossAlign && kids.length > 1 ? [crossAlign] : []),
        // In a row the wrapper is the slot's one element: it takes the slot's width, as the
        // elements it holds took it in the design (a bar chart's columns across the chart).
        ...(L.mode === "horizontal" && kids.length > 1 ? ["min-w-0", "flex-1"] : []),
        "self-stretch",
      ],
      when: null,
      children: kids,
      text: null,
      part: null,
    },
  ];
}

/** The slot frames inside an instance, through the instances it holds, with what fills them. */
function slotFrames(doc, n, out = []) {
  for (const k of children(doc, n)) {
    if (k.visible === false) continue;
    if (k.overrides?.includes("slot") || k.prop_refs?.slot) out.push(k);
    else slotFrames(doc, k, out);
  }
  return out;
}

/** Every layer under an instance, through the instances it holds. */
/**
 * The properties of a nested part the part exposes, made the part's own (buildPart): its words
 * (optional: the nested part's placeholder shows without them), its booleans and the true/false
 * variants its link switches an attribute with (Switch's checked is defaultChecked={checked}),
 * defaulting to the design's. Each prop knows the nested part by its layers, for a screen.
 */
function exposeProps(ctx, n, info, link, el, values) {
  const doc = ctx.doc;
  // The nested part is known by its own layer: a screen's copy of the part mirrors it.
  const ids = [n.id];
  // Two nested parts of one kind in a variant (two fields' labels) give two props, numbered in
  // the order they are drawn; each variant's first (a letterhead's desktop and phone PaperHead)
  // is the same prop.
  ctx.exposedSeen ??= new Map();
  const nameFor = (prop) => {
    const key = `${ctx.variantAt}:${info.name}:${prop}`;
    const nth = (ctx.exposedSeen.get(key) ?? 0) + 1;
    ctx.exposedSeen.set(key, nth);
    const bare = camel(prop);
    for (let i = nth; ; i++) {
      const name = i > 1 ? `${bare}${i}` : bare;
      const known = ctx.props.get(name);
      if (!known && !RESERVED.has(name)) return name;
      if (known?.exposed?.nested === info.name && known.exposed.nth === nth) {
        known.exposed.ids.push(...ids);
        return name;
      }
    }
  };
  // Words are optional where the nested part draws without them (a select's placeholder shows) or
  // a boolean of the part hides it.
  const optional = "placeholder" in (info.comp.props ?? {}) || Boolean(shownByProp(doc, n));
  // Its words: only those the design wrote as a sample (words with no data field or key of their
  // own), which are the caller's to give. Words a layer names as data are passed already.
  for (const [prop, def] of Object.entries(info.comp.props ?? {})) {
    if (def.type !== "text" || !/\/\* TODO-words \*\/$/.test(values[prop]?.expr ?? "")) continue;
    const name = nameFor(prop);
    if (!ctx.props.has(name))
      ctx.props.set(name, {
        type: "string",
        sig: "string",
        optional,
        design: `the ${info.name}'s ${prop} (an exposed part)`,
        exposed: {
          ids: [...ids],
          prop,
          nested: info.name,
          nth: ctx.exposedSeen.get(`${ctx.variantAt}:${info.name}:${prop}`),
        },
      });
    values[prop] = { expr: name };
  }
  // Its value as a person sets it (a switch's checked, a toggle's pressed), a true/false variant
  // its link writes as an attribute: the design's value is the default.
  for (const [axis, value] of Object.entries(info.variant)) {
    if (!/^(checked|pressed)$/.test(axis)) continue;
    const mapped = String(link.values?.[axis]?.[value] ?? value);
    if (!/^(true|false)$/.test(mapped)) continue;
    const piece = parseTemplate(el.template).find((p) => p.prop === axis && p.yes !== undefined);
    const attr = piece?.yes.match(/^\s*([A-Za-z][\w-]*)\s*$/)?.[1];
    if (!attr || piece.no !== "") continue;
    const name = nameFor(axis);
    if (!ctx.props.has(name))
      ctx.props.set(name, {
        type: "boolean",
        sig: "boolean",
        optional: true,
        default: mapped === "true",
        design: `the ${info.name}'s ${axis} (an exposed part)`,
        exposed: {
          ids: [...ids],
          axis,
          nested: info.name,
          nth: ctx.exposedSeen.get(`${ctx.variantAt}:${info.name}:${axis}`),
        },
      });
    el.template = el.template.replace(
      `{${axis} ? ${JSON.stringify(piece.yes)} : ""}`,
      ` ${attr}={${name}}`,
    );
    values[axis] = { expr: name };
  }
}

/**
 * A screen's instance of a part that exposes a nested part gives the part what the nested part
 * draws here: its words (as data), its boolean or its variant (checked or not).
 */
function passExposed(ctx, n, deep, el, values, prop, p) {
  const doc = ctx.doc;
  // Every instance's template takes the prop, given or not, so the rows of a list (a switch's
  // and a pick's sentence) are one template.
  if (!new RegExp(`\\s${prop}=`).test(el.template))
    el.template = el.template.replace(/\s*\/>$/, ` ${prop}={${prop}} />`);
  const d = deep.find(
    (m) =>
      m.type === "instance" &&
      [m.id, ...mirrorChain(doc, m)].some((id) => p.exposed.ids.includes(id)),
  );
  if (!d) return;
  const info = componentOf(doc, d);
  if (p.exposed.axis) {
    const v = info?.variant?.[p.exposed.axis];
    if (v === undefined) return;
    const on = String(v) === "true";
    // On a screen, a value a person sets (a setting's switch) is the record's: the screen's data,
    // the design's value its sample. Drawn as the design's, every business would see one choice.
    values[prop] =
      ctx.mode === "screen"
        ? {
            expr: addProp(ctx, prop, {
              unique: true,
              sample: on,
              type: "boolean",
              chain: mirrorChain(doc, d),
            }),
          }
        : { bool: on };
  } else if (p.type === "boolean") {
    const v = d.kind?.props?.[p.exposed.prop] ?? info?.comp?.props?.[p.exposed.prop]?.default;
    values[prop] = { bool: v === true || v === "true" };
  } else {
    const def = info?.comp?.props?.[p.exposed.prop];
    const v = d.kind?.props?.[p.exposed.prop] ?? def?.default;
    // The words the nested part draws: its layer's, which can lag its prop.
    const layer = descendants(doc, d).find(
      (m) => m.prop_refs?.characters === p.exposed.prop && m.visible !== false,
    );
    const shown = typeof layer?.characters === "string" ? layer.characters : v;
    if (shown == null || shown === "") return;
    // A placeholder the nested part shows only without a value is not drawn when it has one.
    if (layer === undefined && p.exposed.prop === "placeholder") return;
    values[prop] = wordsExpr(ctx, layer ?? d, `{${prop}}`, String(shown));
    if (values[prop].todo)
      values[prop] = {
        expr: `${JSON.stringify(String(shown))} /* TODO-words */`,
        wordKey: values[prop].wordKey,
      };
  }
}

function deepDescendants(doc, n, out = []) {
  for (const k of children(doc, n)) {
    out.push(k);
    deepDescendants(doc, k, out);
  }
  return out;
}

/** What a text layer shows: the value its nearest instance gives the property it is bound to. */
function shownText(doc, m, root) {
  const ref = m.prop_refs?.characters;
  if (ref) {
    for (let k = doc.nodes[m.parent]; k; k = k.id === root.id ? null : doc.nodes[k.parent]) {
      const v = k.kind?.props?.[ref];
      if (v != null) return String(v);
      // Only the nearest instance binds the layer: an outer part's prop of the same name (a
      // group's label over its count badge's label) is another prop.
      if (k.id === root.id || node(doc, k.id)?.type === "instance") break;
    }
  }
  return m.characters ?? null;
}

/** A mirror layer's sources, nearest first. */
function mirrorChain(doc, k) {
  const out = [];
  for (let s = doc.nodes[k.id]?.source; s != null && out.length < 20; s = doc.nodes[s]?.source) {
    out.push(s);
    // A layer copied from the library is known there by its library id.
    const lib = doc.fromLibrary?.get(s);
    if (lib) out.push(lib.id);
  }
  return out;
}

/** The parts a person types in or chooses with: a screen gives each its value and its change. */
const INPUT =
  /^(Input|Textarea|Select|SelectTrigger|SearchSelect|Checkbox|Switch|RadioGroup|Slider|DatePicker|Combobox|InputOTP|SetCell)$/;
/** Of those, the ones that cannot draw without what the code gives (options, a value, a change). */
const GIVEN_WHOLE = /^(SearchSelect)$/;

/**
 * What an input holds, for its prop's name: the last word of its Field's label key, else of its
 * own key, else its {field}.
 */
function fieldKey(doc, n) {
  const last = (key) => key?.split(".").at(-1) ?? null;
  for (
    let k = n.parent != null ? doc.nodes[n.parent] : null;
    k;
    k = k.parent != null ? doc.nodes[k.parent] : null
  ) {
    if (componentOf(doc, k)?.name === "Field") {
      const deep = (m) => children(doc, m).flatMap((c) => [c, ...deep(c)]);
      const label = deep(k).find((d) => d.type === "text" && keyOf(d.name) && d.visible !== false);
      if (label) return last(keyOf(label.name));
      break;
    }
    if (k.type === "frame" && k.parent == null) break;
  }
  if (keyOf(n.name)) return last(keyOf(n.name));
  const braced = descendants(doc, n).find((d) => /^\{[A-Za-z_][\w.]*\}$/.test(d.name ?? ""));
  return braced ? last(braced.name.slice(1, -1)) : null;
}

/** The word key a pressed instance's words are named by (its label), if any. */
function pressKey(doc, n) {
  const texts = descendants(doc, n).filter((d) => d.type === "text" && keyOf(d.name));
  return keyOf((texts.find((d) => d.visible !== false) ?? texts[0])?.name);
}

function descendants(doc, n, out = []) {
  for (const k of children(doc, n)) {
    out.push(k);
    if (k.type !== "instance") descendants(doc, k, out);
  }
  return out;
}

// ---- variants

/** The variants of a component set, with hover and focus folded into their resting variant. */
export function variantsOf(ctx, set) {
  const comps = set.type === "componentSet" ? children(ctx.doc, set) : [set];
  // A part whose phone design is a component of its own (--phone) is drawn as one part at two
  // widths: its variants are the breakpoints.
  const all = (
    set.breakpoints ??
    comps.map((c) => ({
      comp: c,
      values: parseVariant(set.type === "componentSet" ? c.name : ""),
    }))
  ).map((v, i) => ({ ...v, index: i }));
  const axes = [...new Set(all.flatMap((v) => Object.keys(v.values)))];
  const rest = all.filter((v) => !Object.values(v.values).some((x) => PSEUDO[x]));
  const pseudo = all.filter((v) => Object.values(v.values).some((x) => PSEUDO[x]));
  return { axes, variants: rest, pseudo };
}

/**
 * Folds a pseudo variant's extra tokens into its resting sibling's tree as hover:/focus-visible:.
 * A layer inside the part changes when the part is pointed at, not when it is itself: the part is
 * a group and the layer takes group-hover:.
 */
function foldPseudo(restTree, pseudoTree, prefix) {
  const index = new Map();
  const walk = (e) => {
    index.set(e.key, e);
    e.children.forEach(walk);
  };
  walk(restTree);
  const visit = (p) => {
    const r = index.get(p.key);
    if (r && r.tag === p.tag) {
      const inner = r !== restTree;
      for (const t of p.tokens) {
        if (r.tokens.includes(t)) continue;
        r.tokens.push(`${inner ? "group-" : ""}${prefix}${t}`);
        if (inner && !restTree.tokens.includes("group")) restTree.tokens.unshift("group");
      }
    }
    p.children.forEach(visit);
  };
  visit(pseudoTree);
}

/** Builds every variant and merges them into one tree. */
export function buildSet(ctx, set) {
  const { axes, variants, pseudo } = variantsOf(ctx, set);
  ctx.ownProps = {};
  for (const c of set.breakpoints
    ? set.breakpoints.map((b) => b.comp)
    : set.type === "componentSet"
      ? children(ctx.doc, set)
      : [set])
    Object.assign(ctx.ownProps, c.props ?? {});
  const ownLink = ctx.opts.connect?.get?.(set.name);
  ctx.setName = set.name;
  // A hole the link's values fill ({…} keyed by a variant) is the part's own variant, not a place.
  ctx.given = new Set([...givenOf(ownLink)].filter((name) => !ownLink?.values?.[name]));
  // A text property the link leaves to the caller that no layer draws (OptionCard's value) is
  // words the code passes through: the part it holds whose link leaves the same attribute
  // (RadioGroupItem's value="…") takes it.
  const drawn = new Set(
    descendants(ctx.doc, set)
      .map((m) => m.prop_refs?.characters)
      .filter(Boolean),
  );
  ctx.passThrough = new Set(
    [...ctx.given].filter((name) => ctx.ownProps[name]?.type === "text" && !drawn.has(name)),
  );
  ctx.semantics = ctx.platform === "native" ? new Map() : semanticsOf(ownLink);
  ctx.textSeen = new Map();
  ctx.dataSeen = new Map();
  const trees = variants.map((v, i) => {
    ctx.variantAt = i;
    return build(ctx, v.comp, { isRoot: true, key: "root" });
  });
  ctx.variantAt = null;
  // Data only some variants draw is theirs: the others need not give it, and an instance of
  // another variant does not look for it.
  for (const [name, seen] of ctx.dataSeen) {
    const prop = ctx.props.get(name);
    if (!prop || seen.size >= variants.length) continue;
    prop.optional = true;
    prop.variants = [...seen].map((i) => variants[i].values);
  }
  // Words only some variants draw need not be given to the others.
  for (const [ref, seen] of ctx.textSeen) {
    const prop = ctx.props.get(camel(ref));
    if (prop && seen.size < variants.length) prop.optional = true;
  }
  // A part its file's hand-written export draws (--local) leaves those to that export.
  for (const name of ctx.opts.local ? [] : ctx.given) {
    if (!ctx.givenUsed.has(name))
      fault(
        ctx,
        "link-incomplete",
        set,
        `the link leaves ${name} to the caller, but the design has no layer or slot of that name`,
      );
  }
  for (const name of ctx.semantics.keys()) {
    if (!ctx.semanticsUsed.has(name))
      fault(
        ctx,
        "link-incomplete",
        set,
        `the link's Semantics name ${name}, but the design has no layer of that name`,
      );
  }
  for (const p of pseudo) {
    const [axis, value] = Object.entries(p.values).find(([, x]) => PSEUDO[x]);
    // The resting variant is the axis's "default", or "rest" where a part names it so.
    const at = (resting) =>
      variants.findIndex((v) =>
        Object.entries({ ...p.values, [axis]: resting }).every(([k, x]) => v.values[k] === x),
      );
    const i = at("default") >= 0 ? at("default") : at("rest");
    if (i < 0) continue;
    const tree = build(
      {
        ...ctx,
        faults: [],
        props: new Map(ctx.props),
        imports: new Map(),
        typeImports: new Map(),
        shown: [],
      },
      p.comp,
      { isRoot: true, key: "root" },
    );
    if (tree && trees[i]) foldPseudo(trees[i], tree, PSEUDO[value]);
  }
  const props = axes
    .filter((a) => a !== "breakpoint")
    .map((a) => ({
      axis: a,
      prop: camel(a),
      values: [...new Set(variants.map((v) => v.values[a]).filter(Boolean))],
    }))
    .filter((a) => a.values.length > 1)
    // A property drawn as true and false is a boolean prop, unless the part's link maps its
    // values to something else (words the code's part takes).
    .map((a) => ({
      ...a,
      bool:
        a.values.every((v) => v === "true" || v === "false") &&
        (!ownLink?.values?.[a.axis] ||
          a.values.every((v) => typeof ownLink.values[a.axis][v] === "boolean")),
    }));
  return { trees, variants, props, axes };
}

// ---- printing

/**
 * Puts `keys` (in place) in an order every variant's children agree with, where one exists,
 * keeping the first-seen order otherwise: a sheet that one state draws before its dialog is
 * written before it, though another state drew that dialog first (a later layer is on top).
 */
function agreeOrder(keys, perVariant) {
  const after = new Map(keys.map((k) => [k, new Set()]));
  const before = new Map(keys.map((k) => [k, 0]));
  for (const [, el] of perVariant)
    for (let i = 1; i < el.children.length; i++) {
      const a = el.children[i - 1].key;
      const b = el.children[i].key;
      if (a === b || after.get(a).has(b)) continue;
      after.get(a).add(b);
      before.set(b, before.get(b) + 1);
    }
  const out = [];
  const ready = keys.filter((k) => before.get(k) === 0);
  while (ready.length) {
    ready.sort((a, b) => keys.indexOf(a) - keys.indexOf(b));
    const k = ready.shift();
    out.push(k);
    for (const b of after.get(k)) {
      before.set(b, before.get(b) - 1);
      if (before.get(b) === 0) ready.push(b);
    }
  }
  if (out.length === keys.length) keys.splice(0, keys.length, ...out);
}

/**
 * Merges one element across variants: {key, per: Map(variant -> element), children}. The children
 * are written in the first variant's order; with `reorder` (the web), a variant that draws another
 * layer first (a phone's side column before its main one) gives that layer `order-first`, which
 * the variant's condition then prefixes (max-md:order-first).
 */
export function merge(perVariant, { reorder = false } = {}) {
  const keyOrder = [];
  const byKey = new Map();
  for (const [vi, el] of perVariant) {
    let last = -1;
    for (const ch of el.children) {
      if (!byKey.has(ch.key)) {
        byKey.set(ch.key, new Map());
        keyOrder.splice(last + 1, 0, ch.key);
      }
      byKey.get(ch.key).set(vi, ch);
      last = keyOrder.indexOf(ch.key);
    }
  }
  agreeOrder(keyOrder, perVariant);
  if (reorder)
    for (const [, el] of perVariant) {
      const own = el.children.map((ch) => ch.key);
      const written = keyOrder.filter((k) => own.includes(k));
      const first = el.children[0];
      if (own.length > 1 && own[0] !== written[0] && !first.tokens.includes("order-first"))
        first.tokens.push("order-first");
    }
  return { per: perVariant, children: keyOrder.map((k) => merge(byKey.get(k), { reorder })) };
}

export { addImport, addProp, camel, DRAWING, fault, pascal };
