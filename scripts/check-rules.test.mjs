import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { judge, ruleNames } from "./check-rules.mjs";

const find = (file, line = 1) => ({ file, line, say: "is wrong" });

test("a file fails with more than it had left, and with fewer until the count comes down", () => {
  assert.deepEqual(judge("words", [find("a.ts")], { "a.ts": 1 }), []);
  assert.deepEqual(judge("words", [find("a.ts", 7)], {}), ["a.ts:7: is wrong"]);
  assert.equal(judge("words", [find("a.ts"), find("a.ts", 2)], { "a.ts": 1 }).length, 2);
  assert.match(judge("words", [], { "a.ts": 1 })[0], /take it down/);
});

test("every rule says what to do instead, and has a test beside it", async () => {
  for (const name of ruleNames()) {
    const rule = await import(`./rules/${name}.mjs`);
    assert.ok(rule.why.length > 20, name);
    assert.equal(typeof rule.find, "function", name);
    const own = fileURLToPath(new URL(`./rules/${name}.test.mjs`, import.meta.url));
    assert.ok(existsSync(own), `${name} has no test`);
  }
});
