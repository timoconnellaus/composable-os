import assert from "node:assert/strict";
import { test } from "node:test";
import { coloursIn } from "./theme-colours.mjs";

test("refuses a palette colour, with its variants", () => {
  assert.equal(coloursIn('<p className="text-red-700 dark:bg-amber-100/50">').length, 1);
  assert.match(coloursIn('cn("hover:border-l-emerald-500")')[0]?.say ?? "", /emerald/);
});

test("lets the theme's roles, sizes and comments through", () => {
  assert.deepEqual(
    coloursIn('<p className="text-destructive bg-muted border-2 text-sm">\n// was text-red-700'),
    [],
  );
});
