// Fills a FigCraft code connect template ("<Badge variant={variant}>{label}</Badge>") with an
// instance's values. Placeholders: {prop} and {prop ? "a" : "b"}; anything else in braces stays
// as written. What the template leaves to the code ("…") becomes a hole the caller names.

/** The template's pieces: literal text and placeholders. */
export function parseTemplate(template, { deep = false } = {}) {
  const out = [];
  let i = 0;
  let text = "";
  while (i < template.length) {
    const c = template[i];
    if (c !== "{") {
      text += c;
      i++;
      continue;
    }
    // Find the matching brace, skipping quoted strings.
    let j = i + 1;
    let depth = 1;
    while (j < template.length && depth > 0) {
      const d = template[j];
      if (d === '"') {
        j++;
        while (j < template.length && template[j] !== '"') j += template[j] === "\\" ? 2 : 1;
      } else if (d === "{") depth++;
      else if (d === "}") depth--;
      j++;
    }
    const inner = template.slice(i + 1, j - 1).trim();
    const cond = inner.match(
      /^([A-Za-z_][\w ]*?)\s*\?\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*")$/,
    );
    if (cond) {
      if (text) out.push({ text });
      text = "";
      out.push({ prop: cond[1].trim(), yes: JSON.parse(cond[2]), no: JSON.parse(cond[3]) });
    } else if (/^[A-Za-z_][\w ]*$/.test(inner)) {
      if (text) out.push({ text });
      text = "";
      out.push({ prop: inner });
    } else if (
      (deep || inner.startsWith("<")) &&
      template[j - 1] === "}" &&
      /\{[A-Za-z_]/.test(inner)
    ) {
      // In a call (deep), braces around more than a placeholder (the object it is given) are kept
      // as written, and the placeholders inside them are filled; so are an element's given as a
      // prop (back={<PageBack …>{backLabel}</PageBack>}).
      text += "{";
      i += 1;
      continue;
    } else {
      text += template.slice(i, j);
    }
    i = j;
  }
  if (text) out.push({ text });
  return out;
}

/** The props a template places, and how: {prop: "attr" | "children" | "cond"}. */
export function placements(pieces) {
  const out = {};
  let before = "";
  for (const p of pieces) {
    if (p.text !== undefined) before += p.text;
    else {
      out[p.prop] = p.yes !== undefined ? "cond" : /=\s*$/.test(before) ? "attr" : "children";
      // What a condition puts in (` line={line}`) places props of its own.
      if (p.yes !== undefined)
        for (const [prop, how] of Object.entries({
          ...placements(parseTemplate(p.no)),
          ...placements(parseTemplate(p.yes)),
        }))
          out[prop] ??= how;
      before += "{}";
    }
  }
  return out;
}

/**
 * The template with each condition's text chosen (`{hasLine ? " line={line}" : ""}`), so the
 * placeholders in what it puts in are filled as the template's own.
 */
function chooseConditions(template, values) {
  const pieces = parseTemplate(template);
  if (!pieces.some((p) => p.yes !== undefined && /\{/.test(p.yes + p.no))) return template;
  return pieces
    .map((p) =>
      p.text !== undefined
        ? p.text
        : p.yes !== undefined
          ? values[p.prop]?.bool
            ? p.yes
            : p.no
          : `{${p.prop}}`,
    )
    .join("");
}

const SAFE_ATTR = /^[^"\\{}<>\n]*$/;
const SAFE_TEXT = /^[^{}<>\n\\]*\S[^{}<>\n\\]*$/;

/**
 * Fills the template. values: {prop: {expr} | {literal: string} | {bool: boolean}}. A prop the
 * template names that values lacks is left out (its attribute dropped). Returns the JSX and the
 * holes ("…") as {at, element, attr | children}.
 */
export function fill(template, values, { deep = false } = {}) {
  const pieces = parseTemplate(chooseConditions(withoutOffElements(template, values), values), {
    deep,
  });
  let out = "";
  for (const p of pieces) {
    if (p.text !== undefined) {
      out += p.text;
      continue;
    }
    let v = values[p.prop];
    // Words that only look like a number ("04", a phone number's start) are words, not a literal JS
    // would read as octal.
    if (v?.expr !== undefined && /^0\d+$/.test(v.expr)) v = { literal: v.expr };
    if (p.yes !== undefined) {
      // A placeholder in the words the condition gives (" line={line}") is filled as one outside
      // it: the design's words (keyed) or data. With no value, or a sample no key or field names
      // (a next class's "5:30 pm Handstands"), it is a hole the caller names, as " line=…" is.
      out += (v?.bool ? p.yes : p.no).replace(/=\{([A-Za-z_]\w*)\}/g, (m, name) => {
        const inner = values[name];
        if (inner?.expr === undefined && inner?.literal === undefined) return "=…";
        if (!inner.wordKey && (inner.todo || /TODO-words/.test(inner.expr ?? ""))) return "=…";
        return fill(` a${m}`, { [name]: inner }).slice(2);
      });
      continue;
    }
    const attr = out.match(/\s([A-Za-z_][\w-]*)=\s*$/);
    if (attr) {
      if (
        v === undefined ||
        (v.literal === undefined && v.expr === undefined && v.bool === undefined)
      ) {
        out = out.slice(0, attr.index);
        continue;
      }
      if (v.bool === false) {
        out += "{false}";
        continue;
      }
      if (v.bool === true) {
        out = `${out.slice(0, attr.index)} ${attr[1]}`;
        continue;
      }
      if (v.literal !== undefined && SAFE_ATTR.test(v.literal)) out += JSON.stringify(v.literal);
      else out += `{${v.expr ?? JSON.stringify(v.literal)}}`;
      continue;
    }
    if (v === undefined) continue;
    // A hole already in braces (placeholder={placeholder}): words are a string there.
    if (/=\{\s*$/.test(out) && v.expr === undefined && v.literal !== undefined) {
      out += JSON.stringify(v.literal);
      continue;
    }
    if (v.literal !== undefined && SAFE_TEXT.test(v.literal)) out += v.literal;
    else if (v.expr !== undefined || v.literal !== undefined)
      out += `{${v.expr ?? JSON.stringify(v.literal)}}`;
  }
  return out;
}

/**
 * An element the template gives a prop (back={<PageBack …/>}) is drawn when the design's boolean
 * of that name is on: off, the prop is left out.
 */
function withoutOffElements(template, values) {
  let out = template;
  for (;;) {
    const m = [...out.matchAll(/\s([A-Za-z_][\w-]*)=\{</g)].find(
      (x) => values[x[1]]?.bool === false,
    );
    if (!m) return out;
    let j = m.index + m[0].length - 2;
    let depth = 0;
    for (; j < out.length; j++) {
      if (out[j] === '"') {
        j++;
        while (j < out.length && out[j] !== '"') j += out[j] === "\\" ? 2 : 1;
      } else if (out[j] === "{") depth++;
      else if (out[j] === "}" && --depth === 0) break;
    }
    out = out.slice(0, m.index) + out.slice(j + 1);
  }
}

/** The holes left in filled JSX: attr=… or attr={…} or >…<. Each with the element it is on. */
export function holes(jsx) {
  const out = [];
  const re = /\s([A-Za-z_][\w-]*)=\{?…\}?|>(\s*)…(\s*)</g;
  for (let m = re.exec(jsx); m; m = re.exec(jsx)) {
    // The element the hole is in: the innermost one still open there (a part's slot filled before
    // its own attributes holds whole elements of its own).
    const head = jsx.slice(0, m.index + 1);
    const stack = [];
    for (const t of head.matchAll(/<\/>|<\/([A-Za-z][\w.]*)\s*>|<([A-Za-z][\w.]*)|\/>/g)) {
      if (t[0] === "</>") continue;
      if (t[2]) stack.push(t[2]);
      else if (t[1]) {
        const at = stack.lastIndexOf(t[1]);
        if (at >= 0) stack.length = at;
      } else stack.pop();
    }
    out.push({
      index: m.index,
      length: m[0].length,
      element: stack.at(-1) ?? null,
      attr: m[1] ?? null,
      text: m[0],
    });
  }
  return out;
}

/** Replaces each hole with what name(hole) gives. */
export function fillHoles(jsx, name) {
  const hs = holes(jsx);
  let out = jsx;
  for (const h of hs.reverse()) {
    const expr = name(h);
    const rep = h.attr ? ` ${h.attr}={${expr}}` : `>{${expr}}<`;
    out = out.slice(0, h.index) + rep + out.slice(h.index + h.length);
  }
  return out;
}

/** The capitalised elements a JSX string uses. */
export function elements(jsx) {
  return [...new Set([...jsx.matchAll(/<([A-Z][\w]*)/g)].map((m) => m[1]))];
}
