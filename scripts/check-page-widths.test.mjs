// A page's width is one of three, named once (scripts/check-page-widths.mjs): a hand-written one
// fails, the baseline only shrinks, and the repository itself passes.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ALLOW,
  baselineText,
  centredWidth,
  handWritten,
  problems,
  readBaseline,
  survey,
} from "./check-page-widths.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** A repository of the files given. */
function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "page-widths-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

test("a column centred at a width of its own is found, under any variant", () => {
  assert.equal(centredWidth("mx-auto grid w-full max-w-3xl gap-4"), true);
  assert.equal(centredWidth("mx-4 my-6 sm:mx-auto sm:max-w-xl"), true);
  assert.equal(centredWidth("mx-auto max-w-[77rem]"), true);
  // Not centred, not capped, or capped at the page's own width: none is a page width.
  assert.equal(centredWidth("grid max-w-sm gap-2"), false);
  assert.equal(centredWidth("mx-auto w-full"), false);
  assert.equal(centredWidth("mx-auto max-w-full"), false);
  assert.equal(centredWidth("mx-auto w-full max-w-(--page-max)"), false);
  assert.equal(centredWidth("mx-auto w-full max-w-[calc(var(--page-max)-3rem)]"), false);
});

test("each hand-written page width is found, by what it is", () => {
  const found = handWritten(`
    export function Screen({ wide }) {
      const page = { "--page-max": "100%" };
      return (
        <PageLayout title="Orders" width="narrow">
          <div style={page} className="mx-auto max-w-3xl">
            <p className={\`mx-auto max-w-5xl \${wide}\`}>Words</p>
            <PageLayout title="Inside">ok</PageLayout>
          </div>
        </PageLayout>
      );
    }`);
  assert.deepEqual(
    found.map((f) => f.kind),
    ["page max", "width prop", "centred width", "centred width"],
  );
  assert.deepEqual(
    found.map((f) => f.line),
    [3, 5, 6, 7],
  );
});

test("a route in the shell that draws a page says its width", () => {
  const route = (options) => `
    export const Route = createFileRoute("/_app/orders/")({ ${options} });
    function Orders() { return <PageLayout title="Orders">…</PageLayout>; }`;
  const kinds = (source, route) => handWritten(source, "orders.tsx", { route }).map((f) => f.kind);
  assert.deepEqual(kinds(route("component: Orders"), true), ["no route width"]);
  assert.deepEqual(kinds(route('staticData: { pageWidth: "wide" }, component: Orders'), true), []);
  // A route that draws nothing (it only sends the person on) needs none.
  assert.deepEqual(kinds(route("beforeLoad: () => { throw redirect({ to: '/' }); }"), true), []);
  // Outside the shell (the sign-in page, a public page) the rule is not the route's.
  assert.deepEqual(kinds(route("component: Orders"), false), []);
});

test("the survey reads the web blocks and the app, not the base layer or a native block", () => {
  const block = (skin) => JSON.stringify({ name: "x", skin });
  const page = 'export const X = () => <main className="mx-auto max-w-3xl" />;\n';
  const dir = repo({
    "blocks/web-thing/block.json": block("web"),
    "blocks/web-thing/thing.tsx": page,
    "blocks/ui-page-layout/block.json": block("web"),
    "blocks/ui-page-layout/page-layout.tsx": page,
    "blocks/native-thing/block.json": block("native"),
    "blocks/native-thing/thing.tsx": page,
    "packs/desk/blocks/desk-front/block.json": block("web"),
    "packs/desk/blocks/desk-front/front.tsx": page,
    "apps/app/src/routes/_app/orders.tsx":
      'export const Route = createFileRoute("/_app/orders")({ component: X });\n',
    "apps/app/src/routes/sign-in.tsx":
      'export const Route = createFileRoute("/sign-in")({ component: X });\n',
  });
  assert.deepEqual(survey(dir, []), {
    "apps/app/src/routes/_app/orders.tsx": { "no route width": [1] },
    "blocks/web-thing/thing.tsx": { "centred width": [1] },
    "packs/desk/blocks/desk-front/front.tsx": { "centred width": [1] },
  });
  // An allowance leaves its file's kind out, and only that.
  const allow = [{ file: "blocks/web-thing/thing.tsx", kind: "centred width", why: "a test" }];
  assert.deepEqual(Object.keys(survey(dir, allow)), [
    "apps/app/src/routes/_app/orders.tsx",
    "packs/desk/blocks/desk-front/front.tsx",
  ]);
});

test("more than the baseline fails, fewer asks for --update, and an idle allowance fails", () => {
  const found = { "a.tsx": { "centred width": [3, 9] }, "b.tsx": { "page max": [4] } };
  assert.deepEqual(
    problems(found, { "a.tsx": { "centred width": 2 }, "b.tsx": { "page max": 1 } }, { allow: [] }),
    [],
  );
  const more = problems(found, { "a.tsx": { "centred width": 1 } }, { allow: [] });
  assert.equal(more.length, 2);
  assert.match(
    more[0],
    /^a\.tsx:3,9: 2 hand-written page width \(centred width\) \(1 when the check began\)/,
  );
  assert.match(more[1], /^b\.tsx:4: 1 hand-written page width \(page max\)/);
  const fewer = problems({}, { "a.tsx": { "centred width": 1 } }, { allow: [] });
  assert.match(
    fewer[0],
    /where the baseline records 1: run node scripts\/check-page-widths\.mjs --update/,
  );
  const idle = problems(
    {},
    {},
    {
      allow: [{ file: "c.tsx", kind: "width prop", why: "none" }],
      allowed: () => false,
    },
  );
  assert.match(idle[0], /ALLOW names c\.tsx for "width prop", which it does not have/);
});

test("the baseline is one sorted line for each file and kind, and reads back", () => {
  const baseline = { "b.tsx": { "page max": 1 }, "a.tsx": { "width prop": 2, "centred width": 1 } };
  const text = baselineText(baseline);
  assert.equal(
    text,
    '{\n  "a.tsx centred width": 1,\n  "a.tsx width prop": 2,\n  "b.tsx page max": 1\n}\n',
  );
  assert.deepEqual(readBaseline(text), {
    "a.tsx": { "centred width": 1, "width prop": 2 },
    "b.tsx": { "page max": 1 },
  });
  assert.equal(baselineText({}), "{}\n");
});

test("the repository passes: nothing new, the baseline exact, every allowance used", () => {
  const baseline = readBaseline(
    readFileSync(join(root, "scripts/page-widths-baseline.json"), "utf8"),
  );
  const everything = survey(root, []);
  const out = problems(survey(root), baseline, {
    allowed: (entry) => Boolean(everything[entry.file]?.[entry.kind]),
  });
  assert.deepEqual(out, []);
  for (const entry of ALLOW) assert.ok(entry.why.length > 20, `${entry.file}: say why`);
});
