// Screens are built from the shared parts (scripts/check-shared-parts.mjs): a hand-written
// element fails, the baseline only shrinks, and the repository itself passes.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ALLOW,
  baselineText,
  handWritten,
  problems,
  readBaseline,
  survey,
} from "./check-shared-parts.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** A repository with one web block, one native block, one base-layer block and an app screen. */
function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "shared-parts-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

test("each hand-written element is found, by what it is", () => {
  const found = handWritten(`
    export function Screen({ several, type }) {
      return (
        <form>
          <select><option>One</option></select>
          <textarea />
          <table><tbody /></table>
          <input />
          <input type="search" />
          <input type={type} />
          <input type="date" />
          <input type={"datetime-local"} />
          <input type="checkbox" />
          <input type={several ? "checkbox" : "radio"} />
          <input type="radio" />
          <button type="button">Go</button>
        </form>
      );
    }`);
  assert.deepEqual(
    found.map((f) => f.element),
    [
      "select",
      "textarea",
      "table",
      "text input",
      "text input",
      "text input",
      "date input",
      "date input",
      "checkbox",
      "checkbox",
      "radio",
      "button",
    ],
  );
  assert.equal(found[0].line, 5);
});

test("the patterns above one element are found by their mark", () => {
  const found = handWritten(`
    export function Screen({ on }) {
      return (
        <div>
          <p role="alert">Not saved.</p>
          <span className="text-sm text-destructive">Too long.</span>
          <label htmlFor="a">Name</label>
          <Label htmlFor="b">Email</Label>
          <Button aria-pressed={on}>Monday</Button>
          <button type="button" aria-pressed={on}>Tuesday</button>
          <FieldError>Not saved.</FieldError>
          <FieldLabel htmlFor="c">Phone</FieldLabel>
          <ToggleGroupItem value="wed">Wednesday</ToggleGroupItem>
          <svg className="text-destructive" />
          <Badge className="text-destructive">Late</Badge>
        </div>
      );
    }`);
  assert.deepEqual(
    found.map((f) => f.element),
    ["error line", "error line", "label", "label", "pressed button", "button", "pressed button"],
  );
});

test("a shared part, a control with no part and words in copy are not hand-written", () => {
  const found = handWritten(`
    export function Screen() {
      return (
        <Field>
          <Select><SelectItem value="a">A</SelectItem></Select>
          <Button>Save</Button>
          <Input type="date" />
          <input type="file" />
          <input type="hidden" name="x" />
          <input type="range" />
          <p>{"Use a <select> or a <button> here"}</p>
          {/* <textarea /> */}
        </Field>
      );
    }`);
  assert.deepEqual(found, []);
});

test("web blocks and the app are read; native blocks and the base layer are not", () => {
  const dir = repo({
    "blocks/web-thing/block.json": '{"skin":"web"}',
    "blocks/web-thing/thing.tsx": "export const A = () => <button>Go</button>;",
    "blocks/native-thing/block.json": '{"skin":"native"}',
    "blocks/native-thing/thing.tsx": "export const A = () => <button>Go</button>;",
    "blocks/ui-button/block.json": '{"skin":"web"}',
    "blocks/ui-button/button.tsx": "export const Button = (p) => <button {...p} />;",
    "packs/gym/blocks/gym-list/block.json": '{"skin":"web"}',
    "packs/gym/blocks/gym-list/parts/row.tsx": "export const A = () => <textarea />;",
    "apps/app/src/routes/page.tsx": "export const A = () => <select />;",
    "apps/app/src/lib/words.ts": 'export const A = "<select>";',
  });
  assert.deepEqual(survey(dir, []), {
    "apps/app/src/routes/page.tsx": { select: [1] },
    "blocks/web-thing/thing.tsx": { button: [1] },
    "packs/gym/blocks/gym-list/parts/row.tsx": { textarea: [1] },
  });
});

test("a new hand-written element fails, naming the part to use", () => {
  const out = problems({ "apps/app/src/a.tsx": { select: [12] } }, {}, { allow: [] });
  assert.equal(out.length, 1);
  assert.match(
    out[0],
    /^apps\/app\/src\/a\.tsx:12: hand-writes 1 <select>: use Select \(ui-select/,
  );
});

test("the baseline holds what was there, and no more", () => {
  const baseline = { "apps/app/src/a.tsx": { button: 2 } };
  assert.deepEqual(
    problems({ "apps/app/src/a.tsx": { button: [3, 9] } }, baseline, { allow: [] }),
    [],
  );
  const more = problems({ "apps/app/src/a.tsx": { button: [3, 9, 20] } }, baseline, { allow: [] });
  assert.match(more[0], /hand-writes 3 <button> \(2 when the check began\): use Button/);
  // Another element in a file the baseline knows is still new.
  const other = problems({ "apps/app/src/a.tsx": { button: [3, 9], table: [30] } }, baseline, {
    allow: [],
  });
  assert.match(other[0], /hand-writes 1 <table>/);
});

test("the baseline only shrinks: one replaced has to be taken off it", () => {
  const baseline = { "apps/app/src/a.tsx": { button: 2 }, "apps/app/src/gone.tsx": { table: 1 } };
  const out = problems({ "apps/app/src/a.tsx": { button: [3] } }, baseline, { allow: [] });
  assert.equal(out.length, 2);
  assert.match(
    out[0],
    /a\.tsx: has 1 hand-written <button> where the baseline records 2: run .* --update/,
  );
  assert.match(out[1], /gone\.tsx: has 0 hand-written <table> where the baseline records 1/);
});

test("an allowance for nothing is refused", () => {
  const allow = [{ file: "apps/app/src/a.tsx", element: "button", why: "a reason" }];
  const out = problems({}, {}, { allow, allowed: () => false });
  assert.match(
    out[0],
    /ALLOW names apps\/app\/src\/a\.tsx for <button>, which it does not hand-write/,
  );
});

test("the baseline is written an element of a file a line, sorted, and read back", () => {
  const baseline = { "b.tsx": { table: 1 }, "a.tsx": { "text input": 2, button: 1 } };
  const text = baselineText(baseline);
  assert.equal(text, '{\n  "a.tsx button": 1,\n  "a.tsx text input": 2,\n  "b.tsx table": 1\n}\n');
  assert.deepEqual(readBaseline(text), baseline);
});

test("the repository passes: nothing hand-written beyond its baseline, no <select> at all", () => {
  const baseline = readBaseline(
    readFileSync(join(root, "scripts/shared-parts-baseline.json"), "utf8"),
  );
  const everything = survey(root, []);
  assert.deepEqual(
    problems(survey(root), baseline, {
      allowed: (entry) => Boolean(everything[entry.file]?.[entry.element]),
    }),
    [],
  );
  // The dropdown is at zero and held there: no file's line may record one.
  for (const [file, elements] of Object.entries(baseline))
    assert.equal(elements.select, undefined, file);
  for (const entry of ALLOW) assert.ok(entry.why.length > 20, `${entry.file}: say why`);
});

test("a need written by hand, or the browser's required, is found (E2, ADR 1317)", () => {
  const found = handWritten(`
    const FIELDS = [{ key: "line2", label: "Address, second line (optional)" }];
    export function Screen({ item, required }) {
      return (
        <Form>
          <Field need="required" missing="Add a title">
            <FieldLabel>Title <span aria-hidden="true">*</span></FieldLabel>
            <Input name="title" required />
          </Field>
          <FieldLabel>{item.label}{required && <FieldError> *</FieldError>}</FieldLabel>
          <FieldLabel>{\`\${item.label} (required)\`}</FieldLabel>
          <Textarea required={item.required} />
          <ColumnPicker required={["name"]} />
          <Field need="optional"><FieldLabel>Note</FieldLabel><Input name="note" /></Field>
          <p>2 * 3 is six, and * marks nothing here</p>
          <Picker value={"*"} label={ACTORS["*"]} />
        </Form>
      );
    }`);
  assert.deepEqual(
    found.map((f) => f.element),
    [
      "need mark",
      "need mark",
      "required attribute",
      "need mark",
      "need mark",
      "required attribute",
    ],
  );
});

test("a phone block is held to the need mark alone", () => {
  const dir = repo({
    "blocks/native-thing/block.json": JSON.stringify({ skin: "native" }),
    "blocks/native-thing/thing.tsx":
      'export const A = () => <Field label="Note (optional)" required />;\nexport const B = () => <button />;',
    "blocks/native-base/block.json": JSON.stringify({ skin: "native" }),
    "blocks/native-base/field.tsx": 'export const OPTIONAL = "(optional)";',
  });
  assert.deepEqual(survey(dir, []), { "blocks/native-thing/thing.tsx": { "need mark": [1] } });
});

test("an address typed into a box of the screen's own is refused (ADR 1690)", () => {
  const found = handWritten(`
    export function Screen({ value, row }) {
      return (
        <Form>
          <Input autoComplete="address-line1" value={value} />
          <Input aria-label="Street address" value={value} />
          <Textarea placeholder={"Address line 2"} />
          <Input autoComplete="postal-code" value={value} />
          <Input aria-label="Email address" value={value} />
          <AddressField value={row} onValueChange={() => {}} rules={RULES} />
        </Form>
      );
    }`);
  assert.deepEqual(
    found.map((f) => f.element),
    ["address box", "address box", "address box"],
  );
});
