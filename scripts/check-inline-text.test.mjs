// Words live in message files (scripts/check-inline-text.mjs): inline words fail, the baselines
// are split by area and only shrink, and the repository itself passes.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  areaOf,
  baselineText,
  inlineText,
  nextBaselines,
  problems,
  readBaselines,
  survey,
} from "./check-inline-text.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "inline-text-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

const kinds = (found) => found.map((f) => f.kind);

test("JSX text with a letter is inline; punctuation, numbers and t() are not", () => {
  const found = inlineText(`
    export function Screen({ t, n }) {
      return (
        <div>
          <p>Saved</p>
          <p>{"Nothing here"}</p>
          <p>{\`Open \${n}\`}</p>
          <p>{t("today.title")}</p>
          <span> · </span>
          <span>{n} / 3</span>
          <span>→</span>
        </div>
      );
    }`);
  assert.deepEqual(kinds(found), ["text", "text", "text"]);
});

test("a person-facing prop with written words is inline; a key or a value is not", () => {
  const found = inlineText(`
    export function Screen({ t, name, open }) {
      return (
        <form>
          <Field label="Name" />
          <Field label={open ? "Open" : t("closed")} />
          <img alt="" src="/x.png" />
          <Input placeholder={t("search.placeholder")} />
          <Button aria-label="Close" title={name} />
          <Card description={\`For \${name}\`} help={name ?? "None"} />
          <Thing className="text-sm" data-testid="row" variant="ghost" />
        </form>
      );
    }`);
  assert.deepEqual(kinds(found), [
    "prop label",
    "prop label",
    "prop aria-label",
    "prop description",
    "prop help",
  ]);
});

test("a toast with written words is inline", () => {
  const found = inlineText(`
    function save(t) {
      toast("Saved");
      toast.success(\`Sent to \${who}\`);
      toast.error(error.message);
      toast.success(t("saved"));
    }`);
  assert.deepEqual(kinds(found), ["toast", "toast"]);
});

test("mail code: an object's person-facing keys count, a model's do not", () => {
  const source = `
    export const kinds = {
      confirmed: { label: "Booking confirmed", description: "Sent when…", subject: "You're booked", key: "confirmed" },
      notice: { title: words("x.title"), body: \`\${n} went out\` , modelDescription: "For the model" },
    };`;
  assert.deepEqual(kinds(inlineText(source, "routine-mail.ts", { mail: true })), [
    "prop label",
    "prop description",
    "prop subject",
    "prop body",
  ]);
  // The same object in a screen's code is not read as mail.
  assert.deepEqual(inlineText(source, "screen.ts"), []);
});

test("each file belongs to one area", () => {
  assert.equal(areaOf("apps/app/src/routes/today.tsx"), "app");
  assert.equal(areaOf("packages/core/src/routine-mail/index.ts"), "core");
  assert.equal(areaOf("packages/ui/src/components/sheet.tsx"), "ui");
  assert.equal(areaOf("blocks/ui-sheet/sheet.tsx"), "ui");
  assert.equal(areaOf("blocks/web-sign-in/sign-in.tsx"), "blocks");
  assert.equal(areaOf("packs/shop/blocks/shop-basket/basket.tsx"), "shop");
  assert.equal(areaOf("packs/ticketing/routine-mail.ts"), "ticketing");
});

test("the baselines only shrink: more fails, a new file fails, fewer asks for --update", () => {
  const dir = repo({
    "packs/shop/blocks/shop-a/block.json": JSON.stringify({ skin: "web" }),
    "packs/shop/blocks/shop-a/a.tsx": "export const A = () => <p>One</p>;",
    "packs/shop/routine-mail.ts": 'export const m = { subject: "Sent" };',
    "apps/app/src/screen.tsx": "export const S = () => <p>Two</p>;",
  });
  const found = survey(dir);
  assert.deepEqual(Object.keys(found).sort(), [
    "apps/app/src/screen.tsx",
    "packs/shop/blocks/shop-a/a.tsx",
    "packs/shop/routine-mail.ts",
  ]);
  // The day it began: every area gets its file, a pack with nothing an empty one.
  const begun = nextBaselines(dir, found, {}, true);
  assert.deepEqual(begun.shop, {
    "packs/shop/blocks/shop-a/a.tsx": 1,
    "packs/shop/routine-mail.ts": 1,
  });
  assert.deepEqual(begun.core, {});
  const baseline = { ...begun.app, ...begun.shop };
  assert.deepEqual(problems(found, baseline), []);
  // A new inline word.
  const more = {
    ...found,
    "apps/app/src/screen.tsx": [...found["apps/app/src/screen.tsx"], { line: 2, kind: "text" }],
  };
  assert.match(problems(more, baseline)[0], /writes 2 inline words \(1 when the check began\)/);
  // A file the baseline does not know.
  assert.match(
    problems({ ...found, "apps/app/src/new.tsx": [{ line: 1, kind: "toast" }] }, baseline)[0],
    /new\.tsx: writes 1 inline word at 1 \(toast\)/,
  );
  // Moved words: the baseline has to come down, and --update never raises it.
  const fewer = { "packs/shop/routine-mail.ts": found["packs/shop/routine-mail.ts"] };
  assert.equal(problems(fewer, baseline).length, 2);
  assert.match(
    problems(fewer, baseline)[0],
    /app\.json records 1: run node scripts\/check-inline-text\.mjs --update/,
  );
  const lowered = nextBaselines(dir, more, baseline, false);
  assert.deepEqual(lowered.app, { "apps/app/src/screen.tsx": 1 });
});

test("a baseline is written a line per file, sorted, and read back merged", () => {
  const text = baselineText({ "b.tsx": 2, "a.tsx": 1 });
  assert.equal(text, '{\n  "a.tsx": 1,\n  "b.tsx": 2\n}\n');
  assert.equal(baselineText({}), "{}\n");
  const dir = repo({ "x/app.json": text, "x/shop.json": '{\n  "c.tsx": 3\n}\n' });
  assert.deepEqual(readBaselines(join(dir, "x")), { "a.tsx": 1, "b.tsx": 2, "c.tsx": 3 });
});

test("the repository passes against its baselines", () => {
  assert.deepEqual(
    problems(survey(root), readBaselines(join(root, "scripts/inline-text-baseline"))),
    [],
  );
});
