import assert from "node:assert/strict";
import { test } from "node:test";
import { productThemesOf } from "./native-brands.mjs";

const css = (of) => `:root { --a: 1px; }
[data-brand="Clinic"] { --brand-of: "product"; --a: 2px; }
[data-brand="One Company"] { ${of} --a: 3px; }`;

test("a product may name the brands that are a product's, never a client's", () => {
  assert.deepEqual(productThemesOf(css('--brand-of: "client";')), ["Clinic"]);
});

test("a comment or a second rule that names a brand adds none", () => {
  const more = `/* see [data-brand="Old"] */ [data-brand="Clinic"] .x { --a: 4px; }`;
  assert.deepEqual(productThemesOf(`${css('--brand-of: "client";')} ${more}`), ["Clinic"]);
});

test("a brand that does not say whose it is, is refused", () => {
  assert.throws(() => productThemesOf(css("")), /One Company .* does not say whose it is/);
});
