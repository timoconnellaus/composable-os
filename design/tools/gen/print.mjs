// Prints a merged element tree as TSX: Tailwind classes on web elements (cn() where a class depends
// on a prop), React Native styles in a StyleSheet on phone ones.
import { dirname, relative } from "node:path";
import { besideBlock, inBlock } from "./blocks.mjs";
import { addImport, addProp, camel, fault, merge, pascal } from "./core.mjs";
import { elements, fill, fillHoles } from "./template.mjs";

/** A state a part is drawn chosen in: pressed, checked, selected, active, current or on. */
const CHOSEN_STATE = /^(pressed|checked|selected|active|current|on)$/;

const JSX_SAFE = /^[^{}<>\n]*$/;

function textOf(t) {
  if (!t) return "";
  if (t.expr !== undefined) return `{${t.expr}}`;
  const s = t.literal ?? "";
  const todo = t.todo ? " /* TODO-words */" : "";
  if (!todo && JSX_SAFE.test(s) && s === s.trim() && s) return s;
  return `{${JSON.stringify(s)}${todo}}`;
}

/** Where an import from a code link comes from, seen from the file written. */
function importFrom(ctx, link) {
  const from = link.importPath;
  if (from?.startsWith(".") && link.source && ctx.opts.out) {
    const beside = besideBlock(ctx.opts.out, link.source);
    if (beside) return beside;
    let rel = relative(dirname(ctx.opts.out), link.source);
    if (!rel.startsWith(".")) rel = `./${rel}`;
    // The web imports a module by its name; native-base writes the extension.
    // A block writes it too: a client app's bundler takes the file as it is named.
    if (link.generated && ctx.platform !== "native" && !inBlock(ctx.opts.out))
      rel = rel.replace(/\.tsx?$/, "");
    return rel;
  }
  return from;
}

/** The link of another part a template names as an element, when it is in another module. */
function otherPart(ctx, name, link) {
  for (const l of ctx.opts.connect?.values?.() ?? [])
    if (l.name === name && l.importPath && l.importPath !== link.importPath && !l.raw) return l;
  return null;
}

/** An entry of a list (a tab) as the object its link's template writes. */
export function entryJs(_ctx, el) {
  return (el.template ?? el.link.template).replace(/\{([A-Za-z_]\w*)\}/g, (_, prop) => {
    const v = el.values?.[prop];
    if (!v) return "undefined";
    if (v.expr !== undefined) return v.expr;
    return `${JSON.stringify(v.literal ?? "")}${v.todo ? " /* TODO-words */" : ""}`;
  });
}

/** A list part (a file's own part holding entries) where it is used: its variant's list. */
function listJs(ctx, el) {
  addImport(ctx, importFrom(ctx, el.link), el.list.name);
  if (el.list.pick == null) return el.list.name;
  return /^[A-Za-z_]\w*$/.test(el.list.pick)
    ? `${el.list.name}.${el.list.pick}`
    : `${el.list.name}[${JSON.stringify(el.list.pick)}]`;
}

/** Parts whose `tabs` slot holds tab triggers, drawn in a Tabs root (packages/ui's tabs). */
const TAB_HOLDERS = new Set(["RecordTabsBar"]);
const TABS_MODULE = "@composable-os/ui/components/tabs";

const isData = (e) => Boolean(e?.link?.entry || e?.list);

/** One part's JSX for one variant. */
function partJsx(ctx, set, el) {
  const values = {};
  // A group that chooses one over a list whose rows say which is pressed (a chosen day): its value
  // is the pressed row's, not the toggle the design happens to draw pressed.
  let chosenOf = null;
  for (const [k, v] of Object.entries(el.values ?? {})) {
    // A prop that takes a list of entries (a tab bar's tabs): an array of their objects, or the
    // list part that holds them.
    if (v.elements?.length && v.elements.every(isData)) {
      const items = v.elements.map((e) => (e.list ? listJs(ctx, e) : entryJs(ctx, e)));
      values[k] = {
        expr:
          v.elements.length === 1 && v.elements[0].list
            ? items[0]
            : `[${v.elements.map((e, i) => (e.list ? `...${items[i]}` : items[i])).join(", ")}]`,
      };
    } else if (v.elements) {
      let inner = v.elements.map((e) => printSingle(ctx, set, e)).join("\n");
      // A record's tabs are tab triggers, which draw inside a Tabs root and its list (the part's
      // code link leaves them to the caller, as the app's record page gives them).
      if (k === "tabs" && TAB_HOLDERS.has(el.link?.name ?? "")) {
        const from = importFrom(ctx, { ...el.link, importPath: TABS_MODULE });
        addImport(ctx, from, "Tabs");
        addImport(ctx, from, "TabsList");
        // The chosen tab is the root's value: each trigger is valued by its tab (a list's by its
        // id, a tab the design places by its place), so the one drawn active shows chosen.
        let value = "";
        const list = inner.match(/\{(\w+)\.map\(\((\w+)\)\s*=>\s*\(?\s*<(\w+)\b/);
        if (list && new RegExp(`active=\\{${list[2]}\\.active\\}`).test(inner)) {
          const [, items, item, tag] = list;
          inner = inner.replace(`<${tag}`, `<${tag} tabsTriggerValue={${item}.id}`);
          value = ` value={${items}.find((tab) => tab.active)?.id}`;
        } else {
          let i = 0;
          let chosen = null;
          inner = inner.replace(/<RecordTab\b([^>]*?)(\/?)>/g, (all, attrs, close) => {
            i += 1;
            if (/\sactive(?:=\{true\})?(?=[\s/>]|$)/.test(attrs) && chosen === null) chosen = i;
            return `<RecordTab tabsTriggerValue="${i}"${attrs}${close}>`;
          });
          if (chosen !== null) value = ` value="${chosen}"`;
        }
        inner = `<Tabs className="contents"${value}><TabsList variant="line" className="contents">${inner}</TabsList></Tabs>`;
      }
      const chooses = inner.match(
        /^\{(\w+)\.map\(\((\w+)\)\s*=>\s*\(?\s*<\w+\b[^>]*?\svalue=\{\2\.(\w+)\}/,
      );
      if (chooses) {
        const row = String(ctx.props.get(chooses[1])?.type ?? "").replace(/\[\]$/, "");
        if (/\bpressed\??:/.test(ctx.rowTypes?.get(row) ?? ""))
          chosenOf = `${chooses[1]}.find((item) => item.pressed)?.${chooses[3]} ?? ""`;
      }
      // A slot that holds a list alone is the list's array (a native List counts its rows).
      values[k] = {
        expr:
          v.elements.length === 1 && v.elements[0].tag === "list" && /^\{[\s\S]*\}$/.test(inner)
            ? inner.slice(1, -1)
            : v.elements.length === 1 && !inner.startsWith("{")
              ? inner
              : `<>${inner}</>`,
      };
    } else if (v.raw && v.expr !== undefined)
      // A part that formats what it is given (its money, its clock) is given the value.
      values[k] = {
        ...v,
        expr: String(v.expr).replace(/^\w+\(([A-Za-z_][\w.]*)[,)][\s\S]*$/, (_, id) =>
          // A value the screen may not be given (--optional) is given as nothing said.
          ctx.props?.get(id)?.optional ? `${id} ?? ""` : id,
        ),
      };
    else values[k] = v;
  }
  // A call, not an element (a toast): the screen says it where the design draws it, as a note
  // for the action that raises it. Nothing is drawn and nothing imported.
  // Something the phone draws itself (its status bar) is no code at all: a note where it sits.
  if (el.link.raw && el.link.drawnBy) return `{/* ${el.link.template} */}`;
  if (el.link.raw) {
    const call = fill(el.template ?? el.link.template, values, { deep: true })
      .replace(/"\{([^{}]+)\}"/g, "$1")
      .replace(/"\{(t\(.*?\))\}"/g, "$1")
      .replace(/\*\//g, "* /");
    return `{/* On the action that raises it: ${call} */}`;
  }
  let jsx = fill(el.template ?? el.link.template, values);
  if (chosenOf) jsx = jsx.replace(/\sdefaultValue=\{"[^"]*"\}/, ` value={${chosenOf}}`);
  // A chooser a person uses (a Select the screen gives its value) lists its own choices, named for
  // what it holds (workSelect's are workOptions), and shows the chosen one's words once it has a
  // value; until then, the design's.
  const chooser = el.press && !el.press.includes(".") && /Select$/.test(el.press) ? el.press : null;
  if (chooser)
    jsx = jsx.replace(
      /(<SelectValue\b[^>]*>)\{([\s\S]*?)\}(<\/SelectValue>)/,
      `$1{${chooser}?.value === undefined ? $2 : undefined}$3`,
    );
  jsx = fillHoles(jsx, (h) => {
    if (chooser && !h.attr && h.element === "SelectContent") {
      addImport(ctx, "react", "ReactNode", true);
      return addProp(ctx, `${chooser.replace(/Select$/, "")} options`, {
        type: "ReactNode",
        optional: true,
        design: "the choices (SelectItems), from the hand-written export",
      });
    }
    const base = `${camel(el.name)}${pascal(h.attr ?? "children")}`;
    const isElement = h.element && /^[A-Z]/.test(h.element);
    const type =
      h.attr && isElement
        ? `ComponentProps<typeof ${h.element}>[${JSON.stringify(h.attr)}]`
        : "ReactNode";
    if (type.startsWith("ComponentProps")) addImport(ctx, "react", "ComponentProps", true);
    else addImport(ctx, "react", "ReactNode", true);
    // What a row's part leaves to the code (its press, its name) is the row's own in a list: each
    // row says what pressing it does.
    if (screenHandler(ctx, h)) {
      const row = ctx.rowStack?.at(-1);
      if (row) return rowHandler(ctx, row, h.attr, isElement ? h.element : null, type);
      // On the phone, a handler a control's link leaves to the code (a button's onPress={…}) is named, as a
      // web control's press, for its words' key (gym.training.finish's onPress is finishPress), the
      // same name at each width; the part's own type says whether it may be left out.
      // Anything else it leaves (a stepper's name, a header's line) is the instance's too. An
      // instance no key names is told apart by its place (nativeStepperChange2).
      if (ctx.platform === "native" && isElement && h.element === el.link.name) {
        const what = /^on[A-Z]/.test(h.attr) ? h.attr.slice(2) : pascal(h.attr);
        const name = instanceName(ctx, el, what);
        // A press --optional names (one a later stage gives) may be left out, and the control is
        // drawn only when it is given: never a control that does nothing.
        const later = ctx.optional?.has(name);
        if (later)
          el.when = el.when ? `(${el.when}) && ${name} !== undefined` : `${name} !== undefined`;
        return addProp(ctx, name, {
          type,
          optional: Boolean(later),
          design: `what ${el.component}'s link leaves to the code`,
        });
      }
    }
    // On a screen, the data one instance's link leaves to the code (a chart's axes and shapes, a
    // select's items) is that instance's: a second instance of the part (a second chart) is named
    // as its press is (step 4), by its words' key or its layer's name, and by its place only when
    // that is taken too (radarChartAxes2). The first keeps the part's name.
    if (ctx.mode === "screen" && h.attr && !/^on[A-Z]/.test(h.attr) && !ctx.rowStack?.length) {
      const name = holeName(ctx, el, base, pascal(h.attr));
      return addProp(ctx, name, {
        type,
        optional: !ctx.needs?.has(name),
        design: `what ${el.component}'s link leaves to the code`,
      });
    }
    return addProp(ctx, base, {
      type,
      // --needs names the ones the part inside cannot do without (a stepper's label and change).
      optional: !ctx.needs?.has(base),
      design: `what ${el.component}'s link leaves to the code`,
    });
  });
  const from = importFrom(ctx, el.link);
  // A part in the file being written is there already: a module does not import itself.
  const here = Boolean(ctx.opts.out && el.link.source && el.link.source === ctx.opts.out);
  if (!here) addImport(ctx, from, el.link.name);
  // The elements the filled template draws come from the part's module (one a false property
  // leaves out is not imported); what fills a slot imports itself.
  // A name the template takes from the code (icon={Check}) is an icon of the platform's set.
  for (const name of el.names ?? [])
    addImport(ctx, ctx.platform === "native" ? "lucide-react-native" : "lucide-react", name);
  const own = fill(el.template ?? el.link.template, {
    ...values,
    ...Object.fromEntries(
      Object.entries(values)
        .filter(([, v]) => v.expr)
        .map(([k]) => [k, { literal: "" }]),
    ),
  });
  for (const name of elements(own)) {
    if (name === el.link.name) continue;
    if (/Icon$/.test(name))
      addImport(ctx, ctx.platform === "native" ? "lucide-react-native" : "lucide-react", name);
    else {
      // An element that is another linked part (an Input inside a Field) comes from that part's
      // own module, not from this one's.
      const other = otherPart(ctx, name, el.link);
      if (other) addImport(ctx, importFrom(ctx, other), name);
      else if (!here) addImport(ctx, from, name);
    }
  }
  if (el.tokens.length) {
    const attr = ctx.platform === "native" ? null : ` className="${el.tokens.join(" ")}"`;
    // The classes go on the part itself: a link may wrap it (a Select around its SelectTrigger).
    const named = new RegExp(`(<${el.link.name})(?![\\w.])`);
    if (attr) jsx = jsx.replace(named.test(jsx) ? named : /^(<[A-Za-z][\w.]*)/, `$1${attr}`);
    // A phone's part this tool wrote takes no style: one that fills its place sits in a view that
    // does (a hand-written part of the base layer places itself).
    // On a screen, a part drawn at a fixed width (a keypad whose keys share its width, in the
    // middle of a tablet) keeps it: its place is the design's, which does not stretch it.
    const fills = el.tokens.filter(
      (t) =>
        /^(flex:1|minWidth:0|minHeight:0|alignSelf:"stretch")$/.test(t) ||
        (ctx.mode === "screen" && /^width:/.test(t)) ||
        (el.pinnedHeight && /^height:/.test(t)) ||
        /^aspectRatio:/.test(t),
    );
    // On a screen this tool writes, a hand-written part that fills its place sits in such a view
    // too: the screen's own layout is the design's, which may not stretch what it holds.
    if (!attr && fills.length && !el.press && (el.link.generated || ctx.mode === "screen")) {
      addImport(ctx, "react-native", "View");
      jsx = `<View style={{ ${fills.map((t) => t.replace(":", ": ")).join(", ")} }}>${jsx}</View>`;
    }
  }
  // A pressed part (--press) takes its handler and its accessibility after its own props; so
  // does a part the link's Semantics give props.
  for (const given of [el.press, el.spread]) {
    if (!given) continue;
    const name =
      (given === el.press && el.pressOn) || (given === el.spread && el.spreadOn) || el.link.name;
    const start = jsx.search(new RegExp(`<${name}(?![\\w.])`));
    if (start < 0) continue;
    const end = openTagEnd(jsx, start);
    const head = jsx.slice(0, end).trimEnd();
    jsx = `${head} {...${given}}${jsx.slice(head.length)}`;
    // Props that go on the element round the part (a Select round its trigger) leave the part
    // with no name: it takes the name from them itself (NAME_PROPS).
    if (given === el.spread && el.spreadOn) {
      const at = jsx.search(new RegExp(`<${el.link.name}(?![\\w.])`));
      if (at >= 0) {
        const partHead = jsx.slice(0, openTagEnd(jsx, at)).trimEnd();
        jsx = `${partHead} aria-label={${given}?.["aria-label"]} aria-labelledby={${given}?.["aria-labelledby"]}${jsx.slice(partHead.length)}`;
      }
    }
  }
  return jsx;
}

/**
 * Where an opening tag's attributes end (at its `>` or `/>`): a `>` inside an attribute's
 * braces or quotes (an arrow's `=>` in action={rows.map((row) => …)}) is not the tag's.
 */
export function openTagEnd(jsx, start) {
  let depth = 0;
  let quote = null;
  for (let i = start + 1; i < jsx.length; i++) {
    const c = jsx[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (depth === 0 && c === ">") return jsx[i - 1] === "/" ? i - 1 : i;
  }
  return jsx.length;
}

/**
 * The screen prop for what one instance's link leaves to the code: named for its words' key, else
 * for the part and its place among the unkeyed instances of it (the same instance in every state).
 */
function instanceName(ctx, el, what) {
  const base = el.said ?? camel(el.name);
  ctx.instanceNames ??= new Map();
  const at = `${base}|${what}`;
  const taken = ctx.instanceNames.get(at) ?? [];
  let k = taken.indexOf(el.key);
  if (k < 0) {
    k = taken.length;
    taken.push(el.key);
    ctx.instanceNames.set(at, taken);
  }
  // A keyed instance drawn again (at the other width) is the same press.
  return camel(`${base} ${what}${el.said || k === 0 ? "" : k + 1}`);
}

/**
 * The screen prop for data one instance's link leaves to the code: the part's name (base) for the
 * first instance that takes it, and every instance its words' key names alike; another instance's
 * by its words' key or its layer's name, then by its place.
 */
function holeName(ctx, el, base, what) {
  ctx.holeNames ??= new Map();
  // An instance its words' key names is the same one at each width (a desk's and a phone's header).
  const who = el.said ? `key:${el.said}` : el.key;
  const owner = ctx.holeNames.get(base);
  if (owner === undefined || owner === who) {
    ctx.holeNames.set(base, who);
    return base;
  }
  const own = camel(`${el.said ?? camel(el.name)} ${what}`);
  for (let k = 1; ; k++) {
    const name = k === 1 ? own : `${own}${k}`;
    const taken = ctx.holeNames.get(name);
    if (taken === undefined || taken === who) {
      ctx.holeNames.set(name, who);
      return name;
    }
  }
}

/** A press or a change a part leaves to the code, on a screen: its handler is said where it lands. */
const screenHandler = (ctx, h) => ctx.mode === "screen" && Boolean(h.attr);

/**
 * A row's handler or value, given by each row: the part's own prop, as the part takes it (the row
 * type picks it from the part's props, so one the part needs the row needs), or else a field.
 */
function rowHandler(ctx, row, attr, element, type) {
  const field = camel(attr);
  if (element && field === attr) {
    ctx.rowPicks ??= new Map();
    const pick = ctx.rowPicks.get(row.type) ?? { element, attrs: new Set() };
    if (pick.element === element) {
      pick.attrs.add(attr);
      ctx.rowPicks.set(row.type, pick);
      // A field the rows' design values gave the same prop (a heat cell's level, a variant in the
      // design, a number in the part) is the part's prop now: the pick types it, not the field.
      const body = ctx.rowTypes?.get(row.type);
      const own = new RegExp(`^  ${field}\\??: [^\\n]*;\\n?`, "m");
      if (body !== undefined && own.test(body)) ctx.rowTypes.set(row.type, body.replace(own, ""));
      return `${row.item}.${field}`;
    }
  }
  const body = ctx.rowTypes?.get(row.type);
  if (body !== undefined && !new RegExp(`^  ${field}\\?:`, "m").test(body))
    ctx.rowTypes.set(row.type, `${body}\n  ${field}?: ${type};`);
  return `${row.item}.${field}`;
}

/**
 * A list's rows (lists.mjs): the row drawn for each item of its prop, known by the item's id. A row
 * of one part takes the key; a row of several layers is a fragment that does.
 */
function listJsx(ctx, set, el) {
  ctx.rowStack ??= [];
  ctx.rowStack.push({ item: el.item, type: String(el.type ?? "").replace(/\[\]$/, "") });
  let rows;
  try {
    rows = el.template.map((e) => printSingle(ctx, set, e));
  } finally {
    ctx.rowStack.pop();
  }
  let row;
  if (rows.length === 1 && /^<[A-Za-z]/.test(rows[0]))
    row = rows[0].replace(/^<([A-Za-z][\w.]*)/, `<$1 key={${el.item}.id}`);
  else {
    addImport(ctx, "react", "Fragment");
    row = `<Fragment key={${el.item}.id}>${rows.join("\n")}</Fragment>`;
  }
  return `{${el.source}.map((${el.item}) => (${row}))}`;
}

/** A single variant's element, as JSX (slot contents, which belong to one variant). */
function printSingle(ctx, set, el) {
  const m = merge(new Map([[0, el]]));
  return printMerged(ctx, { ...set, single: true }, m, new Set([0]), false);
}

function classAttr(ctx, base, conditional, extra = null) {
  if (ctx.platform === "native") return "";
  const lit = base.join(" ");
  if (!conditional.length && !ctx.className && !extra) return lit ? ` className="${lit}"` : "";
  addImport(ctx, ctx.opts.cn ?? "@composable-os/ui/lib/utils", "cn");
  const args = [
    lit ? JSON.stringify(lit) : null,
    ...conditional.map(([pred, toks]) => `${paren(pred)} && ${JSON.stringify(toks.join(" "))}`),
  ];
  if (extra) args.push(extra);
  if (ctx.className) args.push("className");
  return ` className={cn(${args.filter(Boolean).join(", ")})}`;
}

/** Native styles: tokens "key:value" grouped into named StyleSheet entries. */
function styleAttr(ctx, el, base, conditional) {
  if (ctx.platform !== "native") return "";
  const name = uniqueStyle(ctx, el.key === "root" ? "root" : camel(el.name));
  const entries = [];
  if (base.length) {
    ctx.styles.set(name, base);
    entries.push(`${ctx.stylesName ?? "styles"}.${name}`);
  }
  conditional.forEach(([pred, toks], i) => {
    const n2 = uniqueStyle(ctx, `${name}${i + 2}`);
    ctx.styles.set(n2, toks);
    entries.push(`${paren(pred)} && ${ctx.stylesName ?? "styles"}.${n2}`);
  });
  if (!entries.length) return "";
  return entries.length === 1 && base.length
    ? ` style={${entries[0]}}`
    : ` style={[${entries.join(", ")}]}`;
}

function uniqueStyle(ctx, name) {
  let n = name;
  for (let i = 2; ctx.styles.has(n); i++) n = `${name}${i}`;
  return n;
}

function tokensOf(ctx, set, m, present) {
  const has = new Map();
  for (const [vi, el] of m.per)
    for (const t of el.tokens) {
      if (!has.has(t)) has.set(t, new Set());
      has.get(t).add(vi);
    }
  // On the phone, a style every variant sets, each its own way (a label's colour), takes the first
  // variant's in the base and the others' over it: a text then always has its colour and its font,
  // which the blocks' lint asks of every <Text> (scripts/check-blocks.mjs).
  if (ctx.platform === "native" && present.size > 1) {
    const byKey = new Map();
    for (const [t, H] of has) {
      const key = t.slice(0, t.indexOf(":"));
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push([t, H]);
    }
    const first = Math.min(...present);
    for (const list of byKey.values()) {
      if (list.length < 2) continue;
      const drawn = new Set(list.flatMap(([, H]) => [...H]));
      const own = list.find(([, H]) => H.has(first));
      if (own && drawn.size === present.size) has.set(own[0], new Set(present));
    }
  }
  const base = [];
  const cond = new Map();
  for (const [t, H] of has) {
    for (const c of set.conditionsFor(H, present)) {
      const tok = ctx.platform === "native" ? t : `${c.prefix}${t}`;
      if (c.pred === null) base.push(tok);
      else {
        if (!cond.has(c.pred)) cond.set(c.pred, []);
        cond.get(c.pred).push(tok);
      }
    }
  }
  return { base, conditional: [...cond] };
}

/** Whether merged elements are drawn by one component (a tag, a part, a slot). */
function sameKind(els) {
  const first = els[0];
  return els.every(
    (e) =>
      e.tag === first.tag &&
      (e.tag !== "part" || e.component === first.component) &&
      e.slot === first.slot,
  );
}

/** One merged element as JSX. present: the variants its parent is drawn in. */
export function printMerged(ctx, set, m, present, isRoot) {
  const has = new Set(m.per.keys());
  const els = [...m.per.values()];
  const first = els[0];
  const conds = set.conditionsFor(has, present);
  let wrapPred = null;
  let split = false;
  const hide = [];
  if (!(conds.length === 1 && conds[0].pred === null && conds[0].prefix === "")) {
    const preds = [...new Set(conds.map((c) => c.pred))];
    const prefixes = new Set(conds.map((c) => c.prefix));
    if (preds.length === 1) {
      // One condition on the props, drawn at some widths only.
      wrapPred = preds[0];
      if (prefixes.has("md:") && !prefixes.has("max-md:") && !prefixes.has(""))
        hide.push("max-md:hidden");
      else if (prefixes.has("max-md:") && !prefixes.has("md:") && !prefixes.has(""))
        hide.push("md:hidden");
    } else if (conds.every((c) => c.prefix === ""))
      wrapPred = conds.map((c) => c.pred).join(" || ");
    else if (
      ctx.mode === "screen" &&
      ctx.platform !== "native" &&
      (first.tag === "part" || first.tag === "list" || !sameKind(els))
    )
      // A part drawn in some states at one width and others at the other (a sheet a desk opens
      // to publish and a phone opens for an item): each way is drawn under its own condition,
      // hidden at the other width, below.
      split = true;
    else {
      fault(
        ctx,
        "variant-mismatch",
        { id: first.id },
        `"${first.name}" is drawn under one condition at one width and another at another`,
      );
    }
  }
  const same = sameKind(els);
  let out;
  if (!same || first.tag === "part" || first.tag === "list") {
    // Alternatives: each group of variants that print the same.
    const groups = new Map();
    for (const [vi, el] of m.per) {
      const jsx =
        el.tag === "part"
          ? partJsx(ctx, set, el)
          : el.tag === "list"
            ? listJsx(ctx, set, el)
            : printMerged(ctx, set, merge(new Map([[vi, el]])), new Set([vi]), false);
      if (!groups.has(jsx)) groups.set(jsx, new Set());
      groups.get(jsx).add(vi);
    }
    // A part drawn at one width only is hidden at the other, as a layer is.
    if (hide.length && ctx.platform !== "native") {
      const hidden = new Map();
      for (const [jsx, H] of groups) {
        // A part open in a portal (a dialog on a desk, a sheet on a phone) is drawn outside the
        // screen, where a class cannot hide it: only the one for the window's width is drawn.
        const portal = hide.length === 1 && OPEN_PART.test(jsx);
        if (portal) addImport(ctx, "@composable-os/ui/components/at-width", "AtWidth");
        hidden.set(
          portal
            ? `<AtWidth${hide[0] === "md:hidden" ? " phone" : " phone={false}"}>${jsx}</AtWidth>`
            : /^<[A-Za-z]/.test(jsx)
              ? withClass(jsx, hide)
              : `<div className="contents ${hide.join(" ")}">${jsx}</div>`,
          H,
        );
      }
      groups.clear();
      for (const [jsx, H] of hidden) groups.set(jsx, H);
    }
    if (groups.size === 1 && !split) out = [...groups.keys()][0];
    else {
      const list = [...groups];
      // Split: the conditions are the parent's, as no wrap says when the layer is drawn.
      const conds2 = list.map(([, H]) => set.conditionsFor(H, split ? present : has));
      // A screen's layer drawn one way on a phone and another on a desk (a header's actions, a
      // list's rows): both, each hidden at the other width. So is a part's, where the part is drawn
      // at both widths (SettingSentence's touch SelectTrigger on a phone): its classes are pinnable.
      const byWidth =
        (ctx.mode === "screen" || conds2.some((cs) => cs.some((c) => c.prefix))) &&
        ctx.platform !== "native" &&
        conds2.every((cs) => cs.every((c) => /^(|md:|max-md:)$/.test(c.prefix)));
      if (byWidth) {
        const pieces = [];
        list.forEach(([jsx], i) => {
          for (const c of conds2[i]) {
            const hide =
              c.prefix === "md:" ? "max-md:hidden" : c.prefix === "max-md:" ? "md:hidden" : null;
            // A part open in a portal is drawn outside the screen, where a class cannot hide it:
            // only the one for the window's width is drawn.
            const portal = hide && OPEN_PART.test(jsx);
            if (portal) addImport(ctx, "@composable-os/ui/components/at-width", "AtWidth");
            let piece = !hide
              ? jsx
              : portal
                ? `<AtWidth${hide === "md:hidden" ? " phone" : " phone={false}"}>${jsx}</AtWidth>`
                : /^<[A-Za-z]/.test(jsx)
                  ? withClass(jsx, [hide])
                  : `<div className="contents ${hide}">${jsx}</div>`;
            if (c.pred) piece = guard(paren(c.pred), piece);
            pieces.push(piece);
          }
        });
        // Each width draws its own copy, the other hidden (display: none: out of the accessibility
        // tree and the tab order). A form posts a hidden control's value all the same, so a
        // control drawn at both widths takes no name: its value would be sent twice.
        if (pieces.length > 1 && pieces.some(namedControl))
          fault(
            ctx,
            "variant-mismatch",
            { id: first.id },
            `"${first.name}" is a named control drawn at both widths, which a form would send twice`,
          );
        out = pieces.length === 1 ? pieces[0] : `<>${pieces.join("\n")}</>`;
      } else if (conds2.some((cs) => cs.some((c) => c.prefix))) {
        fault(
          ctx,
          "variant-mismatch",
          { id: first.id },
          `"${first.name}" differs between widths in a way classes cannot draw`,
        );
        out = list[0][0];
      } else {
        out = list.reduceRight((acc, [jsx, _H], i) => {
          if (acc === null) return jsx;
          const pred = conds2[i].map((c) => c.pred).join(" || ");
          return `(${pred}) ? (${unwrap(jsx)}) : (${unwrap(acc)})`;
        }, null);
        out = `{${out}}`;
      }
    }
  } else {
    const { base, conditional } = tokensOf(ctx, set, m, has);
    base.push(...hide);
    const native = ctx.platform === "native";
    const isText = first.tag === "text";
    // A layer a press lands on (--press) is a Pressable that takes the press from a prop.
    const pressed = first.press && (!native || !isText);
    // Words with somewhere to go are a link; the one the part's `current` names is the page.
    // So is a layer the part's link gives somewhere to go. The link is the caller's component
    // (the app's router link), an anchor when the caller gives none.
    const href = !native && !pressed ? first.href : null;
    // What the layer is: a heading by its text style, or what the link's Semantics say (an
    // element, a heading by a level prop). Inside a pressed layer it stays a span.
    const meant = els.find((e) => e.as || e.heading) ?? first;
    const heading = !native && !pressed && !ctx.inPress ? meant.heading : null;
    const as = !native && !pressed && !ctx.inPress && !heading ? meant.as : null;
    let headingTag = null;
    if (heading) {
      headingTag = `${pascal(heading)}Tag`;
      const line = `const ${headingTag} = \`h\${${heading}}\` as const;`;
      if (!ctx.statements.includes(line)) ctx.statements.push(line);
    }
    // Inside a pressed layer on the web every layer is a span: a button holds no div.
    // A layer filled with a picture draws it behind what it holds.
    const picture = [...m.per.values()].find((el) => el.picture)?.picture;
    const tag = native
      ? isText
        ? "Text"
        : pressed && !picture
          ? "Pressable"
          : picture
            ? "ImageBackground"
            : "View"
      : pressed
        ? "Pressable"
        : href
          ? "Link"
          : headingTag
            ? headingTag
            : as
              ? as
              : isText || ctx.inPress
                ? "span"
                : "div";
    const now =
      href && set.props?.find((a) => a.prop === "current" && a.values.includes(first.hrefOf));
    const link = href
      ? ` href={${href}}${now ? ` aria-current={current === ${JSON.stringify(first.hrefOf)} ? "page" : undefined}` : ""}`
      : "";
    if (native) addImport(ctx, "react-native", tag);
    const saveClass = ctx.className;
    ctx.className = isRoot && ctx.mode === "component" && !native;
    // A layer the caller gives props takes them before its classes, and the caller's classes
    // after the design's own.
    const spread = !native && !pressed ? els.find((e) => e.spread)?.spread : null;
    let attrs = native
      ? styleAttr(ctx, first, base, conditional)
      : classAttr(ctx, base, conditional, spread ? `${spread}?.className` : null);
    ctx.className = saveClass;
    if (!native) {
      const role = els.find((e) => e.role)?.role;
      if (role) attrs = ` role="${role}"${attrs}`;
      if (spread) attrs = ` {...${spread}}${attrs}`;
      // The part's own element takes every other prop of its element (an id, a test id, a
      // label, a ref), as a packages/ui part does: after its own, so the caller's hold.
      if (isRoot && ctx.mode === "component" && !pressed) {
        ctx.rest = href ? "a" : heading ? "h2" : (as ?? (isText ? "span" : "div"));
        // A part drawn chosen in one of its states (a VisitChip's state=selected) says so, as the
        // parts it is drawn among do (a pressed toggle, a current link): to a screen reader and
        // to the structure check.
        const chosen = href
          ? null
          : set.props?.find(
              (a) => /^state$/i.test(a.prop) && a.values.some((v) => CHOSEN_STATE.test(v)),
            );
        if (chosen) {
          // Each chosen state says so (a table row's ticked one and its open one).
          const is = chosen.values
            .filter((x) => CHOSEN_STATE.test(x))
            .map((v) => `${chosen.prop} === ${JSON.stringify(v)}`)
            .join(" || ");
          attrs += ` aria-current={${is} ? true : undefined}`;
        }
        attrs += " {...props}";
      }
    }
    // A press given only its handler (--press root=onPress) is the handler, and a button.
    const pressAttrs = first.pressHandler
      ? native
        ? ` role="button" onPress={${first.press}}`
        : ` press={{ onClick: ${first.press} }}${isText ? " inline" : ""}`
      : native
        ? ` {...${first.press}}`
        : ` press={${first.press}}${isText ? " inline" : ""}`;
    const lines =
      native && isText && first.lines
        ? ` numberOfLines={${first.lines}}`
        : pressed
          ? native && picture
            ? ""
            : pressAttrs
          : "";
    let inner = "";
    const callers = first.callers && !native ? " data-callers" : "";
    if (first.slot) inner = `{${first.slot}}`;
    else if (isText) {
      const texts = new Map();
      for (const [vi, el] of m.per) {
        const s = textOf(el.text);
        if (!texts.has(s)) texts.set(s, new Set());
        texts.get(s).add(vi);
      }
      if (texts.size === 1) inner = [...texts.keys()][0];
      else {
        const list = [...texts];
        const expr = list.reduceRight((acc, [s, H], _i) => {
          const e = s.startsWith("{") ? s.slice(1, -1) : JSON.stringify(s);
          if (acc === null) return e;
          const pred = set
            .conditionsFor(H, has)
            .map((c) => c.pred)
            .join(" || ");
          return `(${pred}) ? ${e} : ${acc}`;
        }, null);
        inner = `{${expr}}`;
      }
    } else {
      if (pressed && !native) ctx.inPress = (ctx.inPress ?? 0) + 1;
      inner = m.children.map((c) => printMerged(ctx, set, c, has, false)).join("\n");
      if (pressed && !native) ctx.inPress -= 1;
    }
    // A text a person types in (--edit) shows its field in the words' place.
    if (isText && first.edit)
      inner = `{${first.edit} ?? ${inner.startsWith("{") ? inner.slice(1, -1) : JSON.stringify(inner)}}`;
    const shows = !picture
      ? ""
      : native
        ? ` source={${picture}}`
        : ` style={${picture} ? { backgroundImage: \`url(\${${picture}})\` } : undefined}`;
    // A slot the link says has no element of its own: what fills it, and nothing around it.
    if (first.slot && els.some((e) => e.bare)) out = inner;
    else
      out = inner
        ? `<${tag}${link}${attrs}${callers}${shows}${lines}>${inner}</${tag}>`
        : `<${tag}${link}${attrs}${callers}${shows}${lines} />`;
    // On the phone a pressed layer filled with a picture is the picture in a Pressable: a
    // Pressable draws no picture of its own.
    if (native && pressed && picture) {
      addImport(ctx, "react-native", "Pressable");
      out = `<Pressable${pressAttrs}>${out}</Pressable>`;
    }
  }
  // A boolean property that shows the layer: one for every variant, or only where the variant binds it.
  const whens = new Map();
  for (const [vi, el] of m.per) {
    const w = el.when ?? "";
    if (!whens.has(w)) whens.set(w, new Set());
    whens.get(w).add(vi);
  }
  let when = null;
  if (whens.size === 1) when = [...whens.keys()][0] || null;
  else {
    when = [...whens]
      .filter(([w]) => w)
      .map(([w, H]) => {
        const pred = set
          .conditionsFor(H, has)
          .map((c) => c.pred)
          .join(" || ");
        return `(!(${pred}) || ${w})`;
      })
      .join(" && ");
  }
  if (when) out = guard(when, out);
  if (wrapPred) out = guard(paren(wrapPred), out);
  return out;
}

/** A part's JSX with more classes on its first element. */
function withClass(jsx, classes) {
  const open = jsx.match(/^<[A-Za-z][\w.]*/);
  // AtWidth draws its part at one width only already, and takes no class.
  if (!open || open[0] === "<AtWidth") return jsx;
  // A part that draws no element of its own (Select, a Radix root) is hidden by a wrapper.
  if (NO_ELEMENT.test(open[0]))
    return `<div className="contents ${classes.join(" ")}">${jsx}</div>`;
  const rest = jsx.slice(open[0].length);
  const has = rest.match(/^ className="([^"]*)"/);
  if (has)
    return `${open[0]} className="${has[1]} ${classes.join(" ")}"${rest.slice(has[0].length)}`;
  return `${open[0]} className="${classes.join(" ")}"${rest}`;
}

/** A condition, in parentheses only when it needs them before &&. */
const paren = (pred) => (/\|\||\?/.test(pred) ? `(${pred})` : pred);

/** A form control given a name in drawn JSX: a form sends its value. */
export function namedControl(jsx) {
  return /<(?:Select|Switch|Checkbox|RadioGroup|Input|Textarea|NativeSelect|Slider)\b[^>]*\sname=/.test(
    jsx,
  );
}

/** Parts whose root draws no element, so a class on it is lost. */
const NO_ELEMENT = /^<Select$/;

/** A part drawn open (openPart in core.mjs): it draws itself in a portal. */
const OPEN_PART = /^<[\w.]*(?:Sheet|Dialog|Popover|Drawer|DropdownMenu) open\b/;

const unwrap = (jsx) => (jsx.startsWith("{") && jsx.endsWith("}") ? jsx.slice(1, -1) : jsx);

/**
 * JSX drawn only when pred holds. A note (a toast's call, said where the design draws it) draws
 * nothing, so it is not guarded: it says when instead.
 */
function guard(pred, jsx) {
  const note = jsx.match(/^\{\/\* ([\s\S]*) \*\/\}$/);
  if (note && !note[1].includes("*/"))
    return `{/* When ${pred.replaceAll("*/", "* /")}: ${note[1]} */}`;
  return `{${pred} && (${unwrap(jsx)})}`;
}
