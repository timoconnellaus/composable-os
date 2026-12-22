// A list's rows bound to data (stage 96, ADR 1220): on a screen, the instances of one part side by
// side in a frame or a slot (a queue's rows, a week's days) are one row mapped over a prop that takes
// an array, its first instance the row drawn for each; what differs between the rows (their words,
// their {field} data, a true/false or variant property) is a field of each row, and the frame's own
// rows are the sample, written as the fixture (gen.mjs --fixture). A row may be more than one layer
// (a separator and the row after it; a group's heading and its list), and a row may hold a list of
// its own (a person's week holds its days, a day its visits, none or many), a field of the row.
import { addProp, camel, pascal } from "./core.mjs";

/** "Mon 7 Dec" /* TODO-words *\/ as the words it holds, or null. */
const TODO = /^("(?:[^"\\]|\\.)*") \/\* TODO-words \*\/$/;

/** The part a slot's content repeats (none or many of one part), or null. */
function repeated(elements) {
  const parts = (elements ?? []).flatMap((e) =>
    e.tag === "list" ? (e.units ?? []).map((u) => u[0]) : [e],
  );
  if (!parts.length) return null;
  if (!parts.every((e) => e.tag === "part" && e.component === parts[0].component)) return null;
  if ((elements ?? []).some((e) => e.tag === "list" && e.units?.some((u) => u.length > 1)))
    return null;
  return parts[0].component;
}

/**
 * What an element draws, its data left out: two rows of one list have the same shape. A slot that
 * repeats one part, none or many times, is the same shape at any count.
 */
export function shapeOf(el) {
  if (!el) return "-";
  if (el.tag === "list") return `L(${el.template.map(shapeOf).join(",")})`;
  const own = [el.tag, el.component ?? "", el.link?.name ?? "", el.tokens.join(" "), el.slot ?? ""];
  if (el.tag === "part") {
    for (const key of Object.keys(el.values ?? {}).sort()) {
      const v = el.values[key];
      if (v?.elements && repeated(v.elements)) continue;
      // A prop's words or value may be given in one row and not another (a status shown or not):
      // the row's shape is its slots.
      if (v?.elements) own.push(`${key}[${v.elements.map(shapeOf).join(",")}]`);
    }
  }
  if (el.when) own.push("when");
  return `${own.join("|")}(${el.children.map(shapeOf).join(",")})`;
}

/** Parts whose words are a control's (an action, a tab), never a row's data. */
export const CONTROL =
  /(^|\/ )(Button|Tab|TabsTrigger|Toggle|ToggleGroupItem|Kbd|MenuItem|DropdownMenuItem|SliceLink|RowAction)$/;

/** The plural a list's prop is named by: crewWeeks, itemRows. */
function plural(word) {
  if (/(s|x|ch|sh)$/.test(word)) return `${word}es`;
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

/** The part a row is named by: its first part, or its first layer's name. */
function rowName(unit) {
  const part = unit.find((e) => e.tag === "part" && !/separator/i.test(e.component ?? ""));
  // "Native / Fact" and a product file's "Photo tile / native" are named by the part: fact, photoTile.
  const name = (part?.component ?? unit[0].name ?? "row")
    .replace(/^Native \/\s*/, "")
    .replace(/\s*\/\s*native$/i, "");
  return camel(name.split("/").pop());
}

/**
 * The runs of rows among a frame's elements: a row is one part, or two or three layers (a
 * separator and a row, a heading and its list); two rows at least. Returns the elements with each
 * run as a list.
 */
export function groupRows(ctx, els, { one = false } = {}) {
  // One row in a slot that holds a list of it elsewhere (another frame, another day) is a list of one.
  if (one && ctx.mode === "screen" && els.length === 1) return [listOf(ctx, [els]) ?? els[0]];
  if (ctx.mode !== "screen" || els.length < 2) return els;
  const out = [];
  let i = 0;
  while (i < els.length) {
    let best = null;
    for (const p of [1, 2, 3]) {
      if (i + 2 * p > els.length) break;
      const unit = els.slice(i, i + p);
      if (p === 1 && unit[0].tag !== "part") continue;
      // Rules between rows are not rows: a run of separators alone is drawn as it is.
      if (unit.every((e) => /separator/i.test(e.component ?? ""))) continue;
      if (!unit.some((e) => e.tag === "part" || e.tag === "list")) continue;
      const shape = unit.map(shapeOf).join(";");
      let n = 1;
      while (
        i + (n + 1) * p <= els.length &&
        els
          .slice(i + n * p, i + (n + 1) * p)
          .map(shapeOf)
          .join(";") === shape
      )
        n++;
      if (n >= 2 && (!best || n * p > best.n * best.p)) best = { p, n };
      if (best?.p === 1) break;
    }
    if (!best) {
      out.push(els[i]);
      i++;
      continue;
    }
    const units = [];
    for (let k = 0; k < best.n; k++) units.push(els.slice(i + k * best.p, i + (k + 1) * best.p));
    const list = listOf(ctx, units);
    if (list) out.push(list);
    else out.push(...units.flat());
    i += best.n * best.p;
  }
  return out;
}

/** The props an element's build added (data, a list inside), in the order they were added. */
const addedIn = (unit) => unit.flatMap((e) => e.added ?? []);

/** Rows as one list element over a prop, or null when they differ in a way data cannot say. */
function listOf(ctx, units) {
  const name = rowName(units[0]);
  // Rows that are not one list leave nothing behind: the props a try took, the types it named.
  const rowed = new Set(ctx.rowed);
  const types = new Map(ctx.rowTypes ?? []);
  const a = abstractRows(ctx, units, name);
  if (!a) {
    ctx.rowed = rowed;
    ctx.rowTypes = types;
    return null;
  }
  const prop = addProp(ctx, plural(name), {
    unique: true,
    type: `${a.type}[]`,
    sample: a.rows,
    design: `the rows, each a ${a.type}`,
  });
  return {
    key: `${units[0][0].key}#list`,
    id: units[0][0].id,
    name: plural(name),
    tag: "list",
    tokens: [],
    when: null,
    children: [],
    text: null,
    part: null,
    prop,
    source: prop,
    item: a.item,
    type: `${a.type}[]`,
    template: a.template,
    units,
    added: [prop],
  };
}

/**
 * Rows side by side: the first row's elements with what differs made a field of each row.
 * Returns {template, rows, type, item} or null when the rows differ in a way data cannot say.
 */
function abstractRows(ctx, units, name) {
  const item = name;
  const rows = units.map(() => ({}));
  const fields = new Map();
  const at = ctx.variantAt ?? 0;
  const samples = ctx.samples?.get(at) ?? new Map();
  const isRowed = (p) => ctx.rowed?.has(`${at}:${p}`);
  // Each row's own props (a {field}, a list it holds) become its fields, by the name they wanted.
  const renames = units.map((unit, r) => {
    const map = new Map();
    for (const prop of addedIn(unit)) {
      if (isRowed(prop)) continue;
      const def = ctx.props.get(prop);
      let f = camel(def?.wanted ?? prop);
      for (let k = 2; [...map.values()].includes(f) || f === "id"; k++)
        f = `${camel(def?.wanted ?? prop)}${k}`;
      map.set(prop, f);
      rows[r][f] = samples.get(prop);
      if (!fields.has(f)) fields.set(f, { type: def?.type ?? "string", optional: def?.optional });
    }
    return map;
  });
  const dissolved = new Set();
  // A prop a list in the row takes again: no field of this row's any more.
  const dissolve = (p) => {
    dissolved.add(p);
    for (const [r, map] of renames.entries())
      if (map.has(p)) {
        const f = map.get(p);
        delete rows[r][f];
        // A field another row's own prop still names (a block's note, where another block's
        // row note was taken by the list inside) stays.
        const still = renames.some((m) =>
          [...m.entries()].some(([q, g]) => g === f && !dissolved.has(q)),
        );
        if (!still) fields.delete(f);
      }
  };
  // A string in the expression (a word key, t("gym.programs.levels")) is not a name to rename.
  const one = (expr, r) =>
    String(expr)
      .split(/("(?:[^"\\]|\\.)*")/)
      .map((piece, i) =>
        i % 2 === 1
          ? piece
          : piece.replace(/\b[A-Za-z_]\w*\b/g, (id) =>
              renames[r].has(id) ? `${item}.${renames[r].get(id)}` : id,
            ),
      )
      .join("");
  // The values of words with values (t("key", { name, other: expr })) keep their names: a
  // shorthand value the row gives is written name: row.field.
  const swap = (expr, r) =>
    String(expr)
      .split(/(t\("[^"]*", \{[^{}]*\}\))/)
      .map((piece, i) => {
        if (i % 2 === 0) return one(piece, r);
        const [, head, body] = piece.match(/^(t\("[^"]*", \{)([^{}]*)\}\)$/);
        const entries = body
          .split(",")
          .map((entry) => entry.trim())
          .filter(Boolean)
          .map((entry) => {
            const colon = entry.indexOf(":");
            if (colon < 0) return renames[r].has(entry) ? `${entry}: ${one(entry, r)}` : entry;
            return `${entry.slice(0, colon)}: ${one(entry.slice(colon + 1).trim(), r)}`;
          });
        return `${head} ${entries.join(", ")} })`;
      })
      .join("");
  // A field by the name it wants; a name taken by another of the row's values gets a number.
  const field = (wanted, type, optional) => {
    const base = camel(wanted);
    let f = base;
    for (let k = 2; fields.has(f) || f === "id"; k++) f = `${base}${k}`;
    fields.set(f, { type, optional });
    return f;
  };
  // A value as each row gives it: words, a word key, a true or false, an expression.
  const valueAt = (v, r) => {
    if (v == null) return { kind: "none", key: "none" };
    if (v.bool !== undefined) return { kind: "bool", value: v.bool, key: String(v.bool) };
    if (v.wordKey) {
      const todo = String(v.expr ?? "").match(TODO);
      // Words with values in them (`Set ${n} done`) take each value from the row.
      const e = v.expr !== undefined && !todo ? swap(v.expr, r) : v.expr;
      return {
        kind: "key",
        v: e === v.expr ? v : { ...v, expr: e },
        words: v.literal ?? (todo ? JSON.parse(todo[1]) : undefined),
        key: `k:${v.wordKey}`,
      };
    }
    if (v.literal !== undefined)
      return {
        kind: "words",
        value: v.literal,
        todo: v.todo,
        field: v.field,
        key: `w:${v.literal}`,
      };
    if (v.expr !== undefined) {
      const todo = String(v.expr).match(TODO);
      if (todo) {
        const words = JSON.parse(todo[1]);
        return { kind: "words", value: words, todo: true, field: v.field, key: `w:${words}` };
      }
      const e = swap(v.expr, r);
      return { kind: "expr", value: e, key: `e:${e}` };
    }
    return { kind: "other", key: JSON.stringify(v) };
  };
  let uniform = true;
  // Why rows are not one list, for a person reading the generator's choice (GEN_DEBUG=1).
  const why = (message) => {
    uniform = false;
    if (process.env.GEN_DEBUG) console.error(`not a list of ${name}: ${message}`);
  };
  // One value across the rows: kept when the rows agree, else a field of each row.
  const unify = (vs, wanted, typeOf, layers) => {
    const keys = new Set(vs.map((x) => x.key));
    // Words that differ from row to row are data: each row's layer is named {field}, so the
    // design says so (design/tools/fields.mjs reads these). A control's words (a button's) are not.
    if (keys.size > 1 && layers && ctx.opts.suggest && !CONTROL.test(layers.part ?? "")) {
      const kinds0 = new Set(vs.map((x) => x.kind));
      const said = vs.map((x) => (x.kind === "key" ? x.words : x.value));
      // Data has a number in it somewhere (a time, a count, an address); words the design keys
      // in every row, or a row's label, are words unless some row's are data.
      const data = said.some((w) => /\d/.test(String(w ?? "")));
      const keyed = vs.every((x) => x.kind === "key" || x.kind === "none");
      const label = /^(label|caption|action|tag|heading)$/.test(wanted);
      if (
        [...kinds0].every((k) => k === "words" || k === "key" || k === "none") &&
        (label ? said.every((w) => /\d/.test(String(w ?? ""))) : data || !keyed)
      )
        ctx.opts.suggest.push({
          field: camel(vs.find((x) => x.field)?.field ?? wanted),
          layers: layers.refs,
          words: vs.map((x) => (x.kind === "key" ? x.words : x.value)),
        });
    }
    // Words no key names, the same in every row the frame draws, are still each row's data (a
    // set's "Not done", a day's "8 h"): the sample happens to agree. A control's words are not.
    // A list of one row (a queue's group holding one person) is the same: its words are its data.
    const sampled =
      keys.size === 1 &&
      (vs.length > 1 || units.length === 1) &&
      vs[0].kind === "words" &&
      (vs[0].todo || vs[0].field) &&
      !CONTROL.test(layers?.part ?? "") &&
      layers?.refs;
    if (sampled) {
      const type = typeOf?.() ?? "string";
      const f = field(vs[0].field ?? wanted, type, false);
      vs.forEach((x, r) => {
        rows[r][f] = x.value;
      });
      return { expr: `${item}.${f}` };
    }
    if (keys.size === 1) {
      const x = vs[0];
      if (x.kind === "bool") return { bool: x.value };
      if (x.kind === "key") return x.v;
      if (x.kind === "words")
        return x.todo ? { literal: x.value, todo: true } : { literal: x.value };
      if (x.kind === "expr") return { expr: x.value };
      if (x.kind === "none") return undefined;
      why(`"${wanted}" is not data: ${x.key.slice(0, 80)}`);
      return null;
    }
    // Words the design names by a key are the screen's, never a row's: rows that differ there
    // are not one list (two buttons).
    const kinds = new Set(vs.map((x) => x.kind));
    kinds.delete("none");
    // Keyed words some rows show and others do not (a visit's "Window ends 12 pm") are each row's
    // to say or leave out: an optional field, the words the key gives.
    if (kinds.size === 1 && kinds.has("key") && keys.size === 2 && keys.has("none")) {
      const f = field(wanted, typeOf?.() ?? "string", true);
      vs.forEach((x, r) => {
        if (x.kind === "key") rows[r][f] = x.words;
      });
      return { expr: `${item}.${f}` };
    }
    // A row's data the design keys in one row only, where the same words elsewhere are keyed (a
    // part's name in a table's chosen row, keyed as the open panel's title that says it too), is
    // still the row's data when every other row draws it as words: the words it shows.
    const plain = vs.filter((x) => x.kind === "words");
    if (
      kinds.size === 2 &&
      kinds.has("words") &&
      kinds.has("key") &&
      plain.length >= 2 &&
      plain.length > vs.length - plain.length &&
      vs.every((x) => x.kind !== "key" || typeof x.words === "string") &&
      !CONTROL.test(layers?.part ?? "")
    ) {
      const f = field(plain.find((x) => x.field)?.field ?? wanted, typeOf?.() ?? "string", false);
      vs.forEach((x, r) => {
        rows[r][f] = x.kind === "key" ? x.words : x.value;
      });
      return { expr: `${item}.${f}` };
    }
    if (kinds.size !== 1 || kinds.has("key") || kinds.has("other")) {
      why(`"${wanted}" differs: ${[...keys].slice(0, 3).join(" / ")}`);
      return null;
    }
    // The same data drawn plainly in one row and through a display helper in another (a date, and
    // a date with words after it: "Tue 8 Dec (today)") is words: what the helper cannot say is drawn,
    // and the rows' values are the words.
    // A number the rows draw differently (a count) is the row's number.
    if (
      kinds.size === 1 &&
      kinds.has("expr") &&
      vs.every((x) => x.kind === "none" || /^-?\d+(\.\d+)?$/.test(unquoted(x.value)))
    ) {
      // As the part takes it (a count a part shows as words is its string); a number otherwise.
      const type = typeOf?.() ?? "number";
      const f = field(
        vs.find((x) => x.field)?.field ?? wanted,
        type,
        vs.some((x) => x.kind === "none"),
      );
      vs.forEach((x, r) => {
        if (x.kind !== "none")
          rows[r][f] = type === "number" ? Number(unquoted(x.value)) : unquoted(x.value);
      });
      return { expr: `${item}.${f}` };
    }
    if (kinds.has("expr")) {
      const given = vs.filter((x) => x.kind !== "none");
      const bare = new Set(
        given.map((x) => String(x.value).replace(/^\w+\(([^,()]+)(?:, [^()]+)?\)$/, "$1")),
      );
      const wrapped = given.find((x) => !/^\w+\(/.test(String(x.value))) ?? given[0];
      if (bare.size === 1 && kinds.size === 1) {
        // Drawn as words, every row's value is the words its layer shows.
        const plainField = given.some((x) => /^\w+\(/.test(String(x.value)))
          ? String(wrapped.value).match(new RegExp(`^${item}\\.(\\w+)$`))?.[1]
          : null;
        if (plainField) {
          if (fields.has(plainField)) fields.get(plainField).type = "string";
          renames.forEach((map, r) => {
            for (const [p, f] of map) {
              if (f !== plainField) continue;
              const shown = ctx.props.get(p)?.design?.match(/^sample "([\s\S]*)"$/)?.[1];
              if (shown !== undefined) rows[r][f] = shown;
            }
          });
        }
        // A row that draws none of it has none: the field is optional, and drawn when given.
        if (given.length < vs.length) {
          const f = String([...bare][0]).match(new RegExp(`^${item}\\.(\\w+)$`))?.[1];
          if (f && fields.has(f)) fields.get(f).optional = true;
          // Words with values a row may leave out (a chip's "Window ends {ends}") are drawn when
          // the row gives their values.
          else if (/^t\("/.test(String(wrapped.value))) {
            const used = [
              ...new Set(
                [...String(wrapped.value).matchAll(new RegExp(`\\b${item}\\.(\\w+)`, "g"))].map(
                  (m) => m[1],
                ),
              ),
            ].filter((u) => fields.has(u));
            if (used.length) {
              for (const u of used) fields.get(u).optional = true;
              return {
                expr: `${used.map((u) => `${item}.${u}`).join(" && ")} ? ${wrapped.value} : undefined`,
              };
            }
          }
        }
        return { expr: wrapped.value };
      }
      why(`"${wanted}" is drawn by different code: ${[...keys].slice(0, 3).join(" / ")}`);
      return null;
    }
    const kind = [...kinds][0];
    const type = kind === "bool" ? "boolean" : (typeOf?.() ?? "string");
    const named = vs.find((x) => x.field)?.field;
    const f = field(
      named ?? wanted,
      type,
      vs.some((x) => x.kind === "none"),
    );
    vs.forEach((x, r) => {
      if (x.kind !== "none") rows[r][f] = x.value;
    });
    return { expr: `${item}.${f}` };
  };
  // A slot that holds none or many of one part, differently in each row: a list in each row.
  const nested = (arrays, key) => {
    const part = arrays.map(repeated).find(Boolean);
    if (!part || arrays.some((arr) => arr.length && repeated(arr) !== part)) return null;
    const flat = arrays.map((arr) =>
      arr.flatMap((e) => {
        if (e.tag !== "list") {
          for (const p of addedIn([e])) dissolve(p);
          return [e];
        }
        // The list is made again from its rows: their own props are theirs to take once more.
        dissolve(e.prop);
        ctx.rowed?.add(`${at}:${e.prop}`);
        for (const p of addedIn(e.units.flat())) ctx.rowed?.delete(`${at}:${p}`);
        return e.units.map((u) => u[0]);
      }),
    );
    const inner = camel(
      part
        .replace(/^Native \/\s*/, "")
        .replace(/\s*\/\s*native$/i, "")
        .split("/")
        .pop(),
    );
    const all = flat.flat().map((e) => [e]);
    const a = abstractRows(ctx, all, inner);
    if (!a) return null;
    let k = 0;
    const f = field(plural(inner), `${a.type}[]`);
    flat.forEach((arr, r) => {
      rows[r][f] = arr.map(() => a.rows[k++]);
    });
    return {
      elements: [
        {
          key: `${key}#list`,
          id: all[0][0].id,
          name: plural(inner),
          tag: "list",
          tokens: [],
          when: null,
          children: [],
          text: null,
          part: null,
          source: `${item}.${f}`,
          item: inner === item ? `${inner}Item` : inner,
          type: `${a.type}[]`,
          template: a.template.map((e) =>
            renameItem(e, inner, inner === item ? `${inner}Item` : inner),
          ),
        },
      ],
    };
  };
  const walk = (els) => {
    const first = els[0];
    const out = { ...first, children: [], added: undefined, units: undefined };
    // A list in each row: its rows, all the rows' together, made one list again.
    if (first.tag === "list") {
      const v = nested(
        els.map((e) => [e]),
        first.key,
      );
      if (!v) {
        why(`the lists in "${first.name}" differ`);
        return out;
      }
      return v.elements[0];
    }
    if (first.text) {
      const vs = els.map((e, r) => valueAt(e.text, r));
      const v = unify(vs, (first.name ?? "text").replace(/[{}]/g, ""), null, {
        part: null,
        refs: els.map((e) => ({ id: e.id })),
      });
      if (v) out.text = v.bool !== undefined ? { literal: String(v.bool) } : v;
    }
    // A pressed part's press is the row's (each row says what pressing it does).
    if (first.press) {
      const ps = new Set(els.map((e, r) => swap(e.press, r)));
      if (ps.size !== 1) why("pressed by different props");
      out.press = swap(first.press, 0);
    }
    if (first.when) {
      const ws = new Set(els.map((e, r) => swap(e.when, r)));
      if (ws.size !== 1) why("shown under different conditions");
      out.when = swap(first.when, 0);
    }
    if (first.tag === "part") {
      out.values = {};
      const keys = [...new Set(els.flatMap((e) => Object.keys(e.values ?? {})))];
      for (const key of keys) {
        const arrays = els.map((e) => e.values?.[key]?.elements);
        if (arrays.some(Boolean)) {
          const lists = arrays.map((x) => x ?? []);
          const same =
            lists.every((x) => x.length === lists[0].length) &&
            new Set(lists.map((x) => x.map(shapeOf).join(";"))).size === 1 &&
            lists[0].length > 0;
          if (same) {
            const v0 = els[0].values[key];
            const kids = v0.elements.map((_, k) => walk(els.map((e) => e.values[key].elements[k])));
            out.values[key] = { ...v0, elements: kids };
          } else {
            const v = nested(lists, `${first.key}/${key}`);
            if (!v) why(`the slot "${key}" holds different parts`);
            else
              out.values[key] = { ...(els.find((e) => e.values?.[key])?.values[key] ?? {}), ...v };
          }
          continue;
        }
        const vs = els.map((e, r) => valueAt(e.values?.[key], r));
        // The part's own prop it fills, when it is on the part's tag: one a wrapper around it takes
        // (a Select's defaultValue around its SelectTrigger) is not the part's to type.
        const attr = first.link?.name
          ? first.template?.match(
              new RegExp(
                `<${first.link.name.replace(".", "\\.")}\\b[^>]*?\\s([A-Za-z][\\w-]*)=\\{${key}\\}`,
              ),
            )?.[1]
          : undefined;
        // A property a template switches on by itself ({p ? "a" : "b"}) cannot come from data.
        const switched = new RegExp(`\\{\\s*${key}\\s*\\?`).test(first.template ?? "");
        if (switched && new Set(vs.map((x) => x.key)).size > 1) {
          // A true or false that only adds an attribute ({checked ? " defaultChecked" : ""}) is
          // each row's: the attribute takes the row's field (a checklist's ticked rows).
          const flag = new RegExp(`\\{\\s*${key}\\s*\\?\\s*" ([A-Za-z][\\w-]*)"\\s*:\\s*""\\s*\\}`);
          const attrOf = first.template?.match(flag)?.[1];
          if (attrOf && vs.every((x) => x.kind === "bool" || x.kind === "none")) {
            const f = field(key, "boolean", false);
            vs.forEach((x, r) => {
              rows[r][f] = x.kind === "bool" ? x.value : false;
            });
            out.template = out.template.replace(flag, ` ${attrOf}={${key}}`);
            out.values[key] = { expr: `${item}.${f}` };
            continue;
          }
          why(`"${key}" switches the template`);
          continue;
        }
        const v = unify(
          vs,
          key,
          () =>
            attr && first.link?.name && !first.link.entry
              ? `NonNullable<ComponentProps<typeof ${first.link.name}>[${JSON.stringify(attr)}]>`
              : "string",
          { part: first.component, refs: els.map((e) => ({ instance: e.id, prop: key })) },
        );
        if (v !== undefined && v !== null) out.values[key] = v;
      }
    }
    if (els.some((e) => e.children.length !== first.children.length))
      why(`"${first.name}" holds different layers`);
    else out.children = first.children.map((_, k) => walk(els.map((e) => e.children[k])));
    return out;
  };
  const template = units[0].map((_, k) => walk(units.map((u) => u[k])));
  if (!uniform) return null;
  for (const t of fields.values())
    if (t.type.includes("ComponentProps<")) {
      if (!ctx.typeImports.has("react")) ctx.typeImports.set("react", new Set());
      ctx.typeImports.get("react").add("ComponentProps");
    }
  // Each row is known by its id, as an operation's record is.
  const keyed = rows.map((row, r) => ({ id: String(r + 1), ...row }));
  fields.set("id", { type: "string" });
  // The row's own props are its fields now, not the screen's.
  for (const map of renames) for (const prop of map.keys()) ctx.rowed?.add(`${at}:${prop}`);
  return { template, rows: keyed, type: rowType(ctx, pascal(name), fields), item };
}

/** A row's elements with the row's variable renamed (a list in a row of the same part). */
function renameItem(el, from, to) {
  if (from === to) return el;
  const re = new RegExp(`\\b${from}\\.`, "g");
  const swap = (v) => (v?.expr ? { ...v, expr: v.expr.replace(re, `${to}.`) } : v);
  const out = { ...el, text: swap(el.text), when: el.when?.replace(re, `${to}.`) ?? el.when };
  if (el.tag === "list") out.source = el.source.replace(re, `${to}.`);
  if (el.values)
    out.values = Object.fromEntries(
      Object.entries(el.values).map(([k, v]) => [
        k,
        v?.elements ? { ...v, elements: v.elements.map((e) => renameItem(e, from, to)) } : swap(v),
      ]),
    );
  out.children = el.children.map((e) => renameItem(e, from, to));
  if (el.template)
    out.template = Array.isArray(el.template)
      ? el.template.map((e) => renameItem(e, from, to))
      : el.template;
  return out;
}

/** The type of a row, named for the screen; one name a shape. */
function rowType(ctx, base, fields) {
  ctx.rowTypes ??= new Map();
  const body = [...fields]
    .sort(([a], [b]) => (a === "id" ? -1 : b === "id" ? 1 : 0))
    .map(([f, t]) => `  ${f}${t.optional ? "?" : ""}: ${t.type};`)
    .join("\n");
  for (let k = 1; ; k++) {
    const name = `${ctx.screenName ?? ""}${base}${k > 1 ? k : ""}`;
    const known = ctx.rowTypes.get(name);
    if (!known) {
      ctx.rowTypes.set(name, body);
      return name;
    }
    if (known === body) return name;
  }
}

/** A count drawn in a part's words is its string ("6"): the number it says. */
function unquoted(v) {
  return String(v).replace(/^"(-?\d+(?:\.\d+)?)"$/, "$1");
}
