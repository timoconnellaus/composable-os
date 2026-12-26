import assert from "node:assert/strict";
import { test } from "node:test";
import { utcDaysIn } from "./business-day.mjs";

const count = (source) => utcDaysIn("packs/x/tools.ts", source).length;

test("refuses the UTC day taken as today", () => {
  assert.equal(count("const today = ctx.now.slice(0, 10);"), 1);
  assert.equal(count("const today = new Date().toISOString().slice(0, 10);"), 1);
  assert.equal(count('const today = ctx.now.split("T")[0];'), 1);
  assert.equal(count("const today = (ctx.now).substr(0, 10);"), 1);
  // A query's parameter, and a day compared inside a sentence.
  // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test
  assert.equal(count("sql`SELECT 1 WHERE due <= ${ctx.now.slice(0, 10)}`;"), 1);
  // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test
  assert.equal(count("const s = `${late(now.slice(0, 10))} due`;"), 1);
  assert.equal(
    count("const a = now.slice(0, 10); // utc-day: a key\nconst b = now.slice(0, 10);"),
    1,
  );
});

test("lets another instant's date, a key and a marked line through", () => {
  assert.equal(count("const day = record.startsOn.slice(0, 10);"), 0);
  // biome-ignore lint/suspicious/noTemplateCurlyInString: the source under test
  assert.equal(count("const key = `digest:${now.slice(0, 10)}`;"), 0);
  assert.equal(count("// utc-day: a counter's key\nconst day = now.slice(0, 10);"), 0);
  assert.equal(count("const today = businessDay(ctx);"), 0);
  assert.equal(count('const time = now.split("T")[1];'), 0);
});
