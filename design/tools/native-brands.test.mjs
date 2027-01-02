import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { productThemesOf, resolve, rulesOf } from "./native-brands.mjs";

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

/** A colour's red, green and blue as light, 0 to 1. */
const light = (hex) =>
  [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
const contrast = (a, b) => {
  const [x, y] = [a, b]
    .map((hex) => light(hex).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0))
    .sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** How far apart two colours look (OKLab, times 100). */
const apart = (a, b) => {
  const lab = (hex) => {
    const [r, g, bl] = light(hex);
    const [l, m, s] = [
      0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl,
      0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl,
      0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl,
    ].map(Math.cbrt);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const [p, q] = [lab(a), lab(b)];
  return 100 * Math.hypot(...p.map((v, i) => v - q[i]));
};

// What a brand's colours must do wherever a part draws them (design/README.md, A product's theme).
const WORDS = [
  ["foreground", "background"],
  ["muted-foreground", "background"],
  ["muted-foreground", "muted"],
  ["primary-foreground", "primary"],
  ["primary-ink", "background"],
  ["hero-foreground", "hero"],
  ["hero-mark", "hero"],
  ["destructive", "background"],
  ["topbar-foreground", "topbar"],
  ["topbar-muted-foreground", "topbar"],
  ["side-count-foreground", "side-count"],
  ["native-chromecurrenttext", "native-chrome"],
  ["native-primarytext", "native-background"],
  ["attention-ink", "background"],
];
const MARKS = [
  ["ring", "background"],
  ["topbar-ring", "topbar"],
  ["slice-current", "topbar"],
  ["sidebar-current", "sidebar"],
  ["attention", "topbar"],
  ...["mark", "mark-ink", "tab-current", "native-markink"].flatMap((mark) => [
    [mark, "background"],
    [mark, "muted"],
  ]),
];

test("the Gym theme's words and marks are seen, and no words sit on its orange", () => {
  const rules = rulesOf(readFileSync(new URL("../tokens/tokens.css", import.meta.url), "utf8"));
  for (const dark of [false, true]) {
    const at = resolve(rules, "Gym", dark);
    const where = dark ? "dark" : "light";
    for (const [ink, ground] of WORDS) {
      assert.ok(contrast(at(ink), at(ground)) >= 4.5, `${where}: ${ink} on ${ground}`);
    }
    for (const [mark, ground] of MARKS) {
      assert.ok(contrast(at(mark), at(ground)) >= 3, `${where}: ${mark} on ${ground}`);
    }
    assert.ok(apart(at("destructive"), at("mark")) >= 9, `${where}: destructive and mark`);
    for (const chart of ["chart-1", "native-chart"]) {
      assert.ok(apart(at(chart), at("mark")) >= 9, `${where}: ${chart} and mark`);
    }
    // A bar's track and a pressed row are a step darker than the page. The bar's count or the
    // row's name is always in words beside it, so the mark has a lower floor there.
    for (const ground of ["border", "accent"]) {
      assert.ok(contrast(at("mark"), at(ground)) >= 2.5, `${where}: mark on ${ground}`);
    }
    // The owner's rule of 2027-01-02: what carries words is black, white or grey, never the orange.
    for (const fill of ["primary", "side-count", "hero", "sidebar-primary", "topbar-primary"]) {
      const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(at(fill).slice(i, i + 2), 16));
      assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 8, `${where}: ${fill} has a colour`);
    }
  }
});

test("a brand that sets no mark or lead card keeps its own fill there", () => {
  const rules = rulesOf(readFileSync(new URL("../tokens/tokens.css", import.meta.url), "utf8"));
  for (const brand of ["Composable OS", "Tradies", "Ghetto Movement"]) {
    for (const dark of [false, true]) {
      const at = resolve(rules, brand, dark);
      for (const [role, was] of [
        ["mark", "primary"],
        ["mark-ink", "primary-ink"],
        ["hero", "primary"],
        ["hero-foreground", "primary-foreground"],
        ["hero-mark", "primary-foreground"],
        ["native-markink", "native-primarytext"],
        ["native-chart", "native-primary"],
        ["attention-ink", "attention"],
      ]) {
        assert.equal(at(role), at(was), `${brand}, ${dark ? "dark" : "light"}: ${role}`);
      }
    }
  }
});

test("a client's own website has every mark and lead card colour the shared parts use", () => {
  const css = readFileSync(
    new URL("../../templates/client/apps/web/src/styles.css", import.meta.url),
    "utf8",
  );
  for (const role of ["mark", "mark-ink", "tab-current", "hero", "hero-foreground", "hero-mark"]) {
    assert.match(css, new RegExp(`^ {2}--${role}: `, "m"), role);
    assert.ok(css.includes(`  --color-${role}: var(--${role});`), `--color-${role}`);
  }
});
