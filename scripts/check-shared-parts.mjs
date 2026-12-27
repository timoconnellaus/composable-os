#!/usr/bin/env node
// Screens are built from the shared parts (docs/screen-standards.md, ADR 0424 as amended
// 2026-11-30): a web block or the app never hand-writes an element a shared part holds. This
// check, run by `pnpm lint`, reads every .tsx of the web blocks (blocks/, packs/<id>/blocks/) and
// of the app (apps/app/src) and refuses a hand-written <select>, <textarea>, <table>, text or date
// <input>, checkbox or radio <input>, or <button>, naming the part to use. It refuses three
// patterns above one element too (issue #577, step 4), each found by its mark: an error line
// (role="alert", or words in the destructive colour), a hand-written label (<label> or a bare
// Label, where Field and FieldLabel are the part) and a button with aria-pressed (picking by
// toggling buttons: ToggleGroup, Picker or ItemButton). And two of the one rule for a form's fields
// (screen standard E2, ADR 1317): a control with the browser's `required` (the Field's
// need="required" is the setting, and its Form does the checking), and a need written by hand
// ("(optional)", "(required)" or an asterisk in a label's words), which the Field's `need` writes.
// And a street address typed into a box of the screen's own (ADR 1690), where AddressField is the
// one part: found by the browser's name for a street address, or a control named as one.
// A hand-written need is refused in a phone block too (native-base's Field takes the same `need`).
//
//   node scripts/check-shared-parts.mjs            fails on a hand-written element
//   node scripts/check-shared-parts.mjs --update   records fewer in the baseline, never more
//   node scripts/check-shared-parts.mjs --begin "<element>"
//                                                  the day a new kind is counted: records it
//
// Three things may hold one:
// - the shared parts themselves (packages/ui, and blocks/ui-* written from it);
// - ALLOW below: the few places with no part to use, each with its reason;
// - scripts/shared-parts-baseline.json: what was hand-written when the check began (issue #577),
//   file by file. It only shrinks: a file with more than its line fails, and so does a file with
//   fewer until --update takes the line down, so a replaced element never comes back.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** What may not be hand-written, and the shared part that holds it. */
export const PARTS = {
  select: "Select (ui-select; @composable-os/ui/components/select in the app)",
  textarea: "Textarea (ui-textarea; @composable-os/ui/components/textarea)",
  table: "Table (ui-table; @composable-os/ui/components/table)",
  "text input": "Input (ui-input; @composable-os/ui/components/input)",
  "date input": 'Input with type="date" (ui-input; @composable-os/ui/components/input)',
  checkbox: "Checkbox (ui-checkbox; @composable-os/ui/components/checkbox)",
  radio: "RadioGroup (ui-radio-group; @composable-os/ui/components/radio-group)",
  button: "Button (ui-button; @composable-os/ui/components/button)",
  // The patterns above one element (issue #577, step 4), each found by its mark.
  // An element with role="alert", or words in the destructive colour: the line that says what
  // went wrong.
  "error line":
    "FieldError (ui-field) for a line, Alert (ui-alert; @composable-os/ui/components/alert) for a notice with more in it",
  // A <label> or a bare Label: a control's label is the field's.
  label: "Field with FieldLabel around the control (ui-field; @composable-os/ui/components/field)",
  // A button with aria-pressed: picking by toggling buttons.
  "pressed button":
    "ToggleGroup or Toggle (ui-toggle-group, ui-toggle), or a picker that searches where the list can be long (U5); a row that is chosen is ItemButton (ui-item)",
  // The one rule for a form's fields (E2, ADR 1317). A control with the browser's `required`:
  // the browser then checks it its own way, before the Form can go to the field and say its words.
  "required attribute":
    'Field with need="required" and missing="…" around the control, in a Form (ui-field; @composable-os/ui/components/field)',
  // An address typed into a box of the screen's own (ADR 1690): found by the browser's name for
  // a street address on a control, or by a control named or hinted "Street address" or "Address
  // line". Wherever a person types a street address, they type it in the one address field.
  "address box":
    "AddressField (ui-address-field; @composable-os/ui/components/address-field): one field for every address, with the host's suggestions; a record's address is a text field with format \"address\"",
  // "(optional)", "(required)" or an asterisk written into a label's words.
  "need mark":
    'Field with need="optional" (it writes "(optional)" after the label; a required field has no mark), or native-base\'s Field with the same need',
};

/** `<input>` types no shared part holds: the browser's own control is the part. */
const NO_PART = new Set(["file", "hidden", "range", "color"]);
const DATES = new Set(["date", "datetime-local", "time", "month", "week"]);

/**
 * Hand-written on purpose, with why. `file` is from the repository root; `element` a key of
 * PARTS. An entry allows every such element in the file, so keep the file small or the reason
 * true of each.
 * @type {{ file: string, element: keyof typeof PARTS, why: string }[]}
 */
export const ALLOW = [
  {
    file: "packs/forms/blocks/forms-form/form.tsx",
    element: "text input",
    why: "the field a person never sees and a bot fills (off the screen, out of the tab order): it must stay a plain input with nothing drawn",
  },
  {
    file: "packs/forms/blocks/forms-form/form.tsx",
    element: "label",
    why: "the label of that unseen field, for a screen reader that reaches it anyway: plain, as the field is",
  },
  {
    file: "packs/bookings/blocks/bookings-free-class/free-class.tsx",
    element: "text input",
    why: "the field a person never sees and a bot fills, as on the form block: a plain input with nothing drawn",
  },
  {
    file: "packs/bookings/blocks/bookings-free-class/free-class.tsx",
    element: "label",
    why: "the label of that unseen field, for a screen reader that reaches it anyway: plain, as the field is",
  },
  {
    file: "apps/app/src/components/fields.tsx",
    element: "text input",
    why: "the text box inside the chip input: the chips and the box share one border, which Input draws for itself",
  },
  {
    file: "packs/programs/blocks/programs-builder/sheet-cell.tsx",
    element: "text input",
    why: "the field inside a cell of the sheet's set grid, typed where the number stands (the library's SetCell does the same): the cell draws the ring, and Input would draw a border of its own inside it",
  },
  {
    file: "apps/app/src/routes/_app/setup.tsx",
    element: "need mark",
    why: 'the titles of two set-up steps that may be skipped ("Bring in your contacts (optional)"): a step of a checklist, not a field of a form, so no Field writes them',
  },
  {
    file: "apps/app/src/routes/_app/settings/updates.tsx",
    element: "need mark",
    why: 'a line of a report that lists an update\'s secrets, each "(required)" or not: what the update needs of the deployment, not a field a person fills',
  },
];

/** The controls a Field's need is said for: one of these never takes `required` itself. */
const CONTROLS = new Set([
  "input",
  "textarea",
  "select",
  "Input",
  "Textarea",
  "Select",
  "Checkbox",
  "RadioGroup",
  "SearchSelect",
]);

/** The browser's names for a street address's lines: a control that takes one is an address box. */
const STREET = new Set(["street-address", "address-line1", "address-line2", "address-line3"]);
/** A control named or hinted as a street address. */
const STREET_WORDS = /\b(street address|address line|address, second line)\b/i;
const addressBox = (element, file) =>
  STREET.has(literal(element, "autoComplete", file) ?? "") ||
  ["aria-label", "placeholder"].some((name) =>
    STREET_WORDS.test(literal(element, name, file) ?? ""),
  );

/** A need written by hand: the words, or an asterisk alone or ending a label. */
const NEED_WORDS = /\((?:optional|required)\)/i;
const NEED_STAR = /(?:^|\s)\*\s*$/;
/** In a string an asterisk alone is a wildcard or a sum, never a mark: it follows a word there. */
const NEED_STAR_AFTER_WORDS = /\S\s+\*\s*$/;
const needMark = (text, jsx) =>
  NEED_WORDS.test(text) || (jsx ? NEED_STAR.test(text) : NEED_STAR_AFTER_WORDS.test(text));

/** Elements that hold words: one of these in the destructive colour is an error line. */
const WORDS = new Set(["p", "span", "div", "li"]);

/** The elements refused by their tag alone. */
const ELEMENTS = new Set(["select", "textarea", "table", "button"]);

function has(element, name, file) {
  return element.attributes.properties.some(
    (a) => ts.isJsxAttribute(a) && a.name.getText(file) === name,
  );
}

/** An attribute's value when it is written as a string, else null. */
function literal(element, name, file) {
  const attr = element.attributes.properties.find(
    (a) => ts.isJsxAttribute(a) && a.name.getText(file) === name,
  );
  const init = attr?.initializer;
  if (init && ts.isStringLiteral(init)) return init.text;
  if (init && ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression))
    return init.expression.text;
  return null;
}

function inputKind(element, file) {
  const attr = element.attributes.properties.find(
    (a) => ts.isJsxAttribute(a) && a.name.getText(file) === "type",
  );
  if (!attr) return "text input";
  const init = attr.initializer;
  const value =
    init && ts.isStringLiteral(init)
      ? init.text
      : init && ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression)
        ? init.expression.text
        : null;
  // A type worked out at run time (`several ? "checkbox" : "radio"`, a `type` prop): read the
  // words in it, and call it a text input when it names neither.
  const text = value ?? init?.getText(file) ?? "";
  if (value && NO_PART.has(value)) return null;
  if (/checkbox/.test(text)) return "checkbox";
  if (/radio/.test(text)) return "radio";
  if (value && DATES.has(value)) return "date input";
  return "text input";
}

/** The hand-written elements of one file's text: `{ line, element }`. */
export function handWritten(source, fileName = "screen.tsx") {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found = [];
  const visit = (node) => {
    const element = ts.isJsxElement(node)
      ? node.openingElement
      : ts.isJsxSelfClosingElement(node)
        ? node
        : null;
    if (element) {
      const tag = element.tagName.getText(file);
      const line = file.getLineAndCharacterOfPosition(element.getStart(file)).line + 1;
      const intrinsic = /^[a-z]/.test(tag);
      const kind = tag === "input" ? inputKind(element, file) : ELEMENTS.has(tag) ? tag : null;
      if (kind) found.push({ line, element: kind });
      if (
        intrinsic &&
        (literal(element, "role", file) === "alert" ||
          (WORDS.has(tag) &&
            /(^|\s)text-destructive(\s|$)/.test(literal(element, "className", file) ?? "")))
      )
        found.push({ line, element: "error line" });
      if (tag === "label" || tag === "Label") found.push({ line, element: "label" });
      if ((intrinsic || tag === "Button") && has(element, "aria-pressed", file))
        found.push({ line, element: "pressed button" });
      if (CONTROLS.has(tag) && has(element, "required", file))
        found.push({ line, element: "required attribute" });
      if (CONTROLS.has(tag) && addressBox(element, file))
        found.push({ line, element: "address box" });
    }
    // Words as they are written: a JSX text, a string, or the fixed part of a template.
    const words = ts.isJsxText(node)
      ? node.text
      : ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
        ? node.text
        : ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)
          ? node.text
          : null;
    if (
      words !== null &&
      needMark(words, ts.isJsxText(node)) &&
      !ts.isImportDeclaration(node.parent)
    ) {
      const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
      found.push({ line, element: "need mark" });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

function tsxFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...tsxFiles(path));
    else if (entry.name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

/** Every .tsx the rule holds: the web blocks that are not the base layer, and the app. */
export function screenFiles(root) {
  const out = [];
  const blocks = (parent) => {
    if (!existsSync(parent)) return;
    for (const name of readdirSync(parent)) {
      const dir = join(parent, name);
      const json = join(dir, "block.json");
      if (!statSync(dir).isDirectory() || !existsSync(json)) continue;
      // The base layer is the shared parts themselves.
      if (name.startsWith("ui-")) continue;
      if (JSON.parse(readFileSync(json, "utf8")).skin === "web") out.push(...tsxFiles(dir));
    }
  };
  blocks(join(root, "blocks"));
  if (existsSync(join(root, "packs"))) {
    for (const pack of readdirSync(join(root, "packs")))
      blocks(join(root, "packs", pack, "blocks"));
  }
  if (existsSync(join(root, "apps/app/src"))) out.push(...tsxFiles(join(root, "apps/app/src")));
  return out.sort();
}

/** Every .tsx of the phone blocks, native-base left out: only a hand-written need is refused there. */
export function nativeFiles(root) {
  const out = [];
  const blocks = (parent) => {
    if (!existsSync(parent)) return;
    for (const name of readdirSync(parent)) {
      const dir = join(parent, name);
      const json = join(dir, "block.json");
      if (!statSync(dir).isDirectory() || !existsSync(json) || name === "native-base") continue;
      if (JSON.parse(readFileSync(json, "utf8")).skin === "native") out.push(...tsxFiles(dir));
    }
  };
  blocks(join(root, "blocks"));
  if (existsSync(join(root, "packs"))) {
    for (const pack of readdirSync(join(root, "packs")))
      blocks(join(root, "packs", pack, "blocks"));
  }
  return out.sort();
}

/** What is hand-written under `root`, allowed ones left out: `{ "<file>": { "<element>": [lines] } }`. */
export function survey(root, allow = ALLOW) {
  const out = {};
  for (const path of screenFiles(root)) {
    const file = relative(root, path).split(sep).join("/");
    for (const { line, element } of handWritten(readFileSync(path, "utf8"), path)) {
      if (allow.some((a) => a.file === file && a.element === element)) continue;
      out[file] ??= {};
      out[file][element] ??= [];
      out[file][element].push(line);
    }
  }
  for (const path of nativeFiles(root)) {
    const file = relative(root, path).split(sep).join("/");
    for (const { line, element } of handWritten(readFileSync(path, "utf8"), path)) {
      if (element !== "need mark") continue;
      if (allow.some((a) => a.file === file && a.element === element)) continue;
      out[file] ??= {};
      out[file][element] ??= [];
      out[file][element].push(line);
    }
  }
  return out;
}

const counts = (found) =>
  Object.fromEntries(
    Object.entries(found).map(([file, elements]) => [
      file,
      Object.fromEntries(
        Object.entries(elements)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([element, lines]) => [element, lines.length]),
      ),
    ]),
  );

/**
 * The problems of what was `found` against the `baseline` (`{ "<file>": { "<element>": n } }`):
 * more than recorded, fewer than recorded (the baseline has to come down), an allowance or a
 * baseline line for nothing.
 */
export function problems(found, baseline, { allow = ALLOW, allowed = () => true } = {}) {
  const out = [];
  for (const file of [...new Set([...Object.keys(found), ...Object.keys(baseline)])].sort()) {
    const now = found[file] ?? {};
    const was = baseline[file] ?? {};
    for (const element of [...new Set([...Object.keys(now), ...Object.keys(was)])].sort()) {
      const lines = now[element] ?? [];
      const before = was[element] ?? 0;
      if (lines.length > before) {
        out.push(
          `${file}:${lines.join(",")}: hand-writes ${lines.length} <${element}>${before ? ` (${before} when the check began)` : ""}: use ${PARTS[element]}. A screen is built from the shared parts; if the part lacks what this needs, change the part`,
        );
      } else if (lines.length < before) {
        out.push(
          `${file}: has ${lines.length} hand-written <${element}> where the baseline records ${before}: run node scripts/check-shared-parts.mjs --update, so it cannot come back`,
        );
      }
    }
  }
  for (const entry of allow) {
    if (!allowed(entry))
      out.push(
        `scripts/check-shared-parts.mjs: ALLOW names ${entry.file} for <${entry.element}>, which it does not hand-write: remove the entry`,
      );
  }
  return out;
}

const total = (baseline) =>
  Object.values(baseline).reduce(
    (sum, elements) => sum + Object.values(elements).reduce((a, b) => a + b, 0),
    0,
  );

/**
 * The baseline as it is written: `"<file> <element>": n`, a line each and sorted, so two pull
 * requests that replace elements in different files never touch the same line.
 */
export function baselineText(baseline) {
  const lines = Object.keys(baseline)
    .sort()
    .flatMap((file) =>
      Object.keys(baseline[file])
        .sort()
        .map((element) => `  ${JSON.stringify(`${file} ${element}`)}: ${baseline[file][element]}`),
    );
  return lines.length ? `{\n${lines.join(",\n")}\n}\n` : "{}\n";
}

/** The baseline file's text as `{ "<file>": { "<element>": n } }`. */
export function readBaseline(text) {
  const out = {};
  for (const [key, n] of Object.entries(JSON.parse(text))) {
    const at = key.indexOf(" ");
    const file = key.slice(0, at);
    out[file] ??= {};
    out[file][key.slice(at + 1)] = n;
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const baselineFile = join(root, "scripts/shared-parts-baseline.json");
  const baseline = existsSync(baselineFile) ? readBaseline(readFileSync(baselineFile, "utf8")) : {};
  const found = survey(root);
  const everything = survey(root, []);
  const allowed = (entry) => Boolean(everything[entry.file]?.[entry.element]);
  // `--begin "<element>"` (repeatable): the day the check begins to count a new kind of element
  // or pattern, it records what is there of that kind; it is never used for one already counted.
  const begun = process.argv.flatMap((arg, i) => (process.argv[i - 1] === "--begin" ? [arg] : []));
  for (const element of begun) {
    if (!(element in PARTS)) throw new Error(`--begin: no such element: ${element}`);
    if (Object.values(baseline).some((elements) => element in elements))
      throw new Error(`--begin: the baseline already counts <${element}>: it only comes down`);
  }
  if (process.argv.includes("--update") || begun.length) {
    // Only ever down: a file's line takes the smaller of what is there and what was recorded.
    // With no baseline file at all (the day the check began) it records what is there.
    const beginning = !existsSync(baselineFile);
    const next = {};
    for (const [file, elements] of Object.entries(counts(found))) {
      for (const [element, n] of Object.entries(elements)) {
        const kept =
          beginning || begun.includes(element) ? n : Math.min(n, baseline[file]?.[element] ?? 0);
        if (!kept) continue;
        next[file] ??= {};
        next[file][element] = kept;
      }
    }
    writeFileSync(baselineFile, baselineText(next));
    console.log(`shared parts: the baseline records ${total(next)} (was ${total(baseline)})`);
  }
  const now = existsSync(baselineFile) ? readBaseline(readFileSync(baselineFile, "utf8")) : {};
  const out = problems(found, now, { allowed });
  for (const line of out) console.error(line);
  if (out.length) process.exitCode = 1;
  else
    console.log(
      `shared parts: ok (no new hand-written element; ${total(now)} from before the check are still to replace)`,
    );
}
