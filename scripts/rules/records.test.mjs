import assert from "node:assert/strict";
import { test } from "node:test";
import { correction, decisionRecords, NEVER, packName, uiRules } from "./records.mjs";

const adr = (n, title = n) => [`docs/adr/${n}-x.md`, `# ADR ${title}: X\n\nStatus: accepted`];

test("a decision record has a number of its own, its title says it, and it has a status", () => {
  assert.deepEqual(decisionRecords([adr("0001"), adr("0002")]), []);
  assert.equal(decisionRecords([adr("0001"), ["docs/adr/0001-y.md", adr("0001")[1]]]).length, 1);
  assert.equal(decisionRecords([adr("0001", "0009")]).length, 1);
  assert.equal(decisionRecords([["docs/adr/0003-z.md", "# ADR 0003: Z\n"]]).length, 1);
});

const rule = (n, parts = ["Rule", "Why", "Check", "Source"]) =>
  `### U${n}. X\n\n${parts.map((p) => `**${p}:** x`).join("\n\n")}\n`;

test("the UI rules are numbered in order, each with its parts", () => {
  assert.deepEqual(uiRules("u.md", rule(1) + rule(2)), []);
  assert.deepEqual(uiRules("u.md", rule(1) + rule(3)), []);
  assert.equal(uiRules("u.md", rule(2) + rule(2)).length, 1);
  assert.equal(uiRules("u.md", rule(2) + rule(1)).length, 1);
  assert.equal(uiRules("u.md", rule(1, ["Rule", "Why", "Source"])).length, 1);
});

test("a correction has its six parts and a known status", () => {
  const good = { given: "a", product: "b", wrong: "c", lesson: "d", status: "open", where: "e" };
  assert.deepEqual(correction("c.json", JSON.stringify(good)), []);
  assert.equal(correction("c.json", JSON.stringify({ ...good, lesson: "" })).length, 1);
  assert.equal(correction("c.json", JSON.stringify({ ...good, status: "fixed" })).length, 1);
  assert.equal(correction("c.json", "{").length, 1);
});

test("a pack's folder, package and id are one name", () => {
  const json = '{ "name": "@composable-os/pack-shop" }';
  assert.deepEqual(packName("shop", json, 'defineExtension({\n  id: "shop",'), []);
  assert.equal(packName("store", json, 'defineExtension({\n  id: "shop",').length, 2);
});

test("a signing file, secrets, infrastructure code and a second linter are refused", () => {
  const refused = (file) => NEVER.some(([shape]) => shape.test(file));
  for (const file of [
    "a/release.keystore",
    "apps/app/.dev.vars",
    "infra/main.tf",
    ".eslintrc.json",
  ])
    assert.ok(refused(file), file);
  for (const file of ["apps/app/.dev.vars.example", "a/index.ts", "biome.json"])
    assert.ok(!refused(file), file);
});
