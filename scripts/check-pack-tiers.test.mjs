import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkPackTiers, readExceptions } from "./check-pack-tiers.mjs";

const pack = (tier, requires = "") =>
  `export default defineExtension({\n  id: "x",\n  version: "1.0.0",\n  contractVersion: 1,\n${tier}  label: "X",\n${requires}});\n`;

test("a pack that declares general or domain passes", () => {
  assert.deepEqual(
    checkPackTiers([
      ["bookings", pack('  tier: "general",\n')],
      ["programs", pack('  tier: "domain",\n')],
    ]),
    [],
  );
});

test("a shipped pack without a tier is refused, naming the pack and the two tiers", () => {
  const problems = checkPackTiers([["shop", pack("")]]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /packs\/shop\/index\.ts declares no tier/);
  assert.match(problems[0], /tier: "general"/);
  assert.match(problems[0], /tier: "domain"/);
});

test("another word, or two tiers, is refused", () => {
  assert.match(
    checkPackTiers([["jobs", pack('  tier: "trades",\n')]])[0],
    /declares tier "trades"/,
  );
  assert.match(
    checkPackTiers([["jobs", pack('  tier: "general",\n  tier: "domain",\n')]])[0],
    /declares a tier 2 times/,
  );
});

test("a general pack that requires a domain pack is refused, naming both; a domain one may", () => {
  const packs = [
    ["programs", pack('  tier: "domain",\n', '  requires: ["bookings"],\n')],
    ["bookings", pack('  tier: "general",\n')],
    ["shop", pack('  tier: "general",\n', '  requires: ["bookings", "programs"],\n')],
  ];
  assert.deepEqual(checkPackTiers(packs), [
    "packs/shop/index.ts: shop is a general pack and may not require programs, a domain pack (ADR 0980)",
  ]);
  assert.deepEqual(checkPackTiers(packs, new Map([["shop", ["programs"]]])), []);
});

test("reads the SDK's dated exceptions: Courses on Programs, until stage 78 step 6", () => {
  const source = readFileSync(new URL("../packages/sdk/src/tier.ts", import.meta.url), "utf8");
  assert.deepEqual([...readExceptions(source)], [["courses", ["programs"]]]);
});
