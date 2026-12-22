import assert from "node:assert/strict";
import { test } from "node:test";
import { codeLinkRef, linkOf, variantValues } from "./parts-lib.mjs";
import { checkAxes } from "./parts-links.mjs";
import { hasPreview, propsFor } from "./parts-render.mjs";

test("a variant's name is its values", () => {
  assert.deepEqual(variantValues("variant=default, size=sm, state=free text"), {
    variant: "default",
    size: "sm",
    state: "free text",
  });
  assert.deepEqual(variantValues("Button"), {});
});

test("a code link is its source and export, a package's export, or nothing", () => {
  assert.equal(
    codeLinkRef({ source: "blocks/native-base/row.tsx", name: "Row" }),
    "blocks/native-base/row.tsx#Row",
  );
  assert.equal(
    codeLinkRef({ import_path: "@composable-os/ui/components/badge", name: "Badge" }),
    "packages/ui/src/components/badge.tsx#Badge",
  );
  assert.equal(
    codeLinkRef({ import_path: "lucide-react", name: "PlusIcon" }),
    "npm:lucide-react#PlusIcon",
  );
  assert.equal(codeLinkRef({ language: "raw", name: "toast" }), null);
});

test("a library link and a repository link that disagree are a conflict; the library's comes first", () => {
  const part = {
    id: 7,
    name: "A",
    codeLinks: [{ language: "react", source: "packages/ui/src/components/a.tsx", name: "A" }],
  };
  const repo = {
    connect: { A: { component: "A", source: "packages/ui/src/components/b.tsx", name: "B" } },
  };
  const link = linkOf(part, repo);
  assert.equal(link.ref, "packages/ui/src/components/a.tsx#A");
  assert.match(
    link.conflict,
    /library's code link says .*a\.tsx#A, figcraft\.connect\.json says .*b\.tsx#B/,
  );
  const notBuilt = linkOf({ ...part, codeLinks: [] }, repo);
  assert.equal(notBuilt.ref, "packages/ui/src/components/b.tsx#B");
  assert.equal(notBuilt.conflict, null);
  assert.equal(
    linkOf({ ...part, codeLinks: [] }, { designOnly: { A: "the system draws it" } }).ref,
    "design-only",
  );
});

test("a variant that is other data is drawn by the part's own preview, and not without one", () => {
  const links = { parts: {}, axes: {}, props: {} };
  const draw = (name) => {
    const part = { name, axes: { axes: ["types"] }, props: {} };
    const link = { entry: { axes: { axes: { as: "data" } } }, codeLink: null };
    const variant = { values: { axes: "types" }, node: { width: 520 }, texts: {} };
    return propsFor(part, link, links, variant, { props: {} });
  };
  // apps/screens/parts/RadarChart.tsx is there; no part is named "No such part".
  assert.equal(hasPreview("RadarChart"), true);
  assert.equal(draw("RadarChart").why, null);
  assert.equal(hasPreview("No such part"), false);
  assert.match(draw("No such part").why, /axes=types needs a preview of the part's own \(data\)/);
});

test("a part named like another export of its file says when it is drawn alone", () => {
  const part = { name: "BarCell", axes: {}, props: {} };
  const variant = { values: {}, node: { width: 112 }, texts: {} };
  const plan = (entry) =>
    propsFor(part, { entry, codeLink: null }, { parts: {} }, variant, { props: {} });
  assert.equal(plan({ alone: true }).alone, true);
  assert.equal(plan({}).alone, false);
});

test("a width prop (breakpoint) is not a design variant; a real variant prop is still checked", () => {
  const part = { name: "Row", axes: { size: ["sm", "lg"] } };
  const link = { entry: {}, codeLink: {} };
  const c = {
    name: "Row",
    props: {
      // The generator's pin for a part drawn at both widths (gen: pinnable).
      breakpoint: { own: true, optional: true, values: ["desktop", "phone"] },
      size: { own: true, values: ["sm", "lg", "xl"] },
    },
  };
  const code = { component: () => ({ ok: false, why: "is not there" }) };
  const problems = (links) => {
    const said = [];
    checkAxes(part, link, links, c, code, (_part, line) => said.push(line));
    return said;
  };
  // The breakpoint axis draws by the window's width (as=width): its prop is skipped.
  assert.deepEqual(problems({ axes: { breakpoint: { as: "width" } } }), [
    "code size=xl has no variant in the design",
  ]);
  // Without that rule it is a prop like any other, and is reported.
  assert.deepEqual(problems({}), [
    "code breakpoint (desktop|phone) has no variant property in the design",
    "code size=xl has no variant in the design",
  ]);
});
