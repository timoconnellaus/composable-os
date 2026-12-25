import assert from "node:assert/strict";
import { test } from "node:test";
import { wordsIn } from "./words.mjs";

const SCREEN = "apps/app/src/routes/x.tsx";
const says = (source, file = SCREEN) => wordsIn(file, source).map((f) => f.say);

test("refuses each phrase where a person reads it", () => {
  for (const text of [
    "Something went wrong",
    "An error occurred.",
    "Are you sure?",
    "Guest (untitled)",
    "Payments are coming soon",
    "Ring them first",
    "Ring",
    "Rang",
    "Ring 000",
    "Ask Claude to write it",
    "Stale \u2014 refresh it",
  ]) {
    assert.equal(says(`const a = <p>${text}</p>;`).length, 1, text);
    assert.equal(says(`const a = { title: ${JSON.stringify(text)} };`).length, 1, text);
  }
});

test("lets the right words, an empty value's dash, comments and class names through", () => {
  assert.deepEqual(
    says(`// Something went wrong \u2014 a comment
      const a = <p className="ring-2 ring-offset-1">This class is full. Add them to the waitlist?</p>;
      const b = value ?? "\u2014";
      const c = "Rings and bars";
      const e = "If something went wrong, tell the business.";
      const d = "Call them first";`),
    [],
  );
});

test("reads the apps a client starts from", () => {
  const file = "templates/client/apps/web/src/routes/account.tsx";
  assert.equal(says("const a = <p>Something went wrong</p>;", file).length, 1);
});

test("a screen's own phrases are not refused in core, whose words a model reads", () => {
  assert.deepEqual(says('const d = "Claude \u2014 the model";', "packages/core/src/x.ts"), []);
  assert.equal(says('const d = "Something went wrong";', "packages/core/src/x.ts").length, 1);
});
