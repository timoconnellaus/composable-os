import assert from "node:assert/strict";
import { test } from "node:test";
import { pageFaults } from "./pages.mjs";

const page = (options, before = "") =>
  `${before}export const Route = createFileRoute("/_app/things")({ ${options}, component: Things });`;
const says = (source) => pageFaults(source).map((one) => one.say);

test("lets through a page that says its shape and what it reads", () => {
  for (const loader of [
    'loader: (page) => opensWith(page, [read("thing.list", {})])',
    "loader: ({ context }) => { return opensWith(context, []); }",
    'loader: readsNothing("a form that asks for nothing until it is sent")',
    'loader: { staleReloadMode: "blocking", handler: async () => { await prepareScreen(); } }',
  ])
    assert.deepEqual(
      says(page(`staticData: { pageWidth: "wide", skeleton: "table" }, ${loader}`)),
      [],
    );
  // A redirect draws no page.
  assert.deepEqual(
    says('export const Route = createFileRoute("/_app/old")({ beforeLoad: go });'),
    [],
  );
});

test("refuses a page with no skeleton", () => {
  const found = says(page('staticData: { pageWidth: "wide" }, loader: (p) => opensWith(p, [])'));
  assert.equal(found.length, 1);
  assert.match(found[0], /skeleton/);
});

test("refuses a page that does not say what it reads", () => {
  const found = says(page('staticData: { skeleton: "table" }'));
  assert.equal(found.length, 1);
  assert.match(found[0], /no loader/);
});

test("refuses a loader that reads past opensWith", () => {
  for (const loader of [
    "loader: () => getSystemHealth()",
    "loader: ({ context }) => void context.queryClient.ensureQueryData(thingQuery())",
    // Named in a comment only.
    "loader: () => { /* opensWith(page, []) */ return get(); }",
  ])
    assert.match(
      says(page(`staticData: { skeleton: "table" }, ${loader}`))[0],
      /opensWith/,
      loader,
    );
});

test("refuses readsNothing without its reason, or on a page that reads", () => {
  const nothing = 'staticData: { skeleton: "form" }, loader: readsNothing';
  assert.match(says(page(`${nothing}()`))[0], /why/);
  assert.match(says(page(`${nothing}("  ")`))[0], /why/);
  const reads = says(
    page(`${nothing}("a form")`, 'function Things() { return useOp("thing.list", {}); }\n'),
  );
  assert.match(reads[0], /reads thing\.list/);
});

test("a page whose shape is its screen's says so by getting the screen ready", () => {
  assert.deepEqual(says(page("loader: async (page) => { await prepareScreen(page); }")), []);
});
