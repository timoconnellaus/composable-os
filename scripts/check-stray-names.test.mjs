import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ALLOW,
  CLOUDFLARE_AI_ALLOW,
  checkStrayNames,
  HOST_RENAME_ALLOW,
  RULES,
} from "./check-stray-names.mjs";

/** The host rename's rules share one list (stage 81 step 1): its first entry marks them. */
const SELF_FOR_HOST = HOST_RENAME_ALLOW[0];

const rules = [{ name: "old brand", pattern: /Old Brand/, instead: "say New Brand" }];
const allow = [/^docs\/history\//];

test("reports a stray name with its file, line and what to write instead", () => {
  const problems = checkStrayNames(
    [["packages/a/src/index.ts", "const a = 1;\nconst b = 'Old Brand';\n"]],
    rules,
    allow,
  );
  assert.deepEqual(problems, ['packages/a/src/index.ts:2: "Old Brand" (old brand): say New Brand']);
});

test("leaves allowed files and host definitions alone", () => {
  const problems = checkStrayNames(
    [
      ["docs/history/0001.md", "Old Brand"],
      ["hosts/x/host.ts", "Old Brand"],
      ["pnpm-lock.yaml", "Old Brand"],
    ],
    rules,
    allow,
  );
  assert.deepEqual(problems, []);
});

test("a rule with its own allow list reaches files the shared list allows", () => {
  const own = [{ name: "supplier", pattern: /Acme/, instead: "say a supplier", allow: [] }];
  const problems = checkStrayNames([["docs/history/0001.md", "Acme"]], own, allow);
  assert.deepEqual(problems, ['docs/history/0001.md:1: "Acme" (supplier): say a supplier']);
});

test("a file with no stray name passes", () => {
  assert.deepEqual(checkStrayNames([["README.md", "New Brand"]], rules, allow), []);
});

test("the repository's rules are well formed", () => {
  for (const rule of RULES) {
    assert.ok(rule.name && rule.instead && rule.pattern instanceof RegExp);
    for (const pattern of rule.allow ?? []) assert.ok(pattern instanceof RegExp);
  }
  for (const pattern of ALLOW) assert.ok(pattern instanceof RegExp);
});

// The booking system's name, put together so that no tracked file spells it (ADR 0921).
const booking = (space = "") => `Mind${space}body`;

test("the booking system's name is allowed in no file but this check, stage 65's spec included", () => {
  const files = [
    [
      "docs/stages/65-booking-system-connection.md",
      `The first source is ${booking().toUpperCase()}.`,
    ],
    ["docs/adr/0921-no-named-connector-and-a-file-source.md", booking(" ").toLowerCase()],
    ["packages/gatekeeper-booking-system/src/file.ts", booking()],
    ["scripts/check-stray-names.test.mjs", booking()],
  ];
  const problems = checkStrayNames(files);
  assert.equal(problems.length, 3);
  assert.ok(problems[0].startsWith("docs/stages/65-booking-system-connection.md:1:"));
  assert.ok(problems[1].startsWith("docs/adr/0921-no-named-connector-and-a-file-source.md:1:"));
  assert.ok(problems[2].startsWith("packages/gatekeeper-booking-system/src/file.ts:1:"));
});

test("the supplier rules are allowed only in this check and its tests", () => {
  const shared = [SELF_FOR_HOST, CLOUDFLARE_AI_ALLOW[0]];
  for (const rule of RULES.filter((r) => r.allow && !shared.some((s) => r.allow.includes(s)))) {
    assert.equal(rule.allow.length, 1, rule.name);
    assert.ok(rule.allow[0].test("scripts/check-stray-names.mjs"), rule.name);
    assert.ok(rule.allow[0].test("scripts/check-stray-names.test.mjs"), rule.name);
  }
});

test("the host's old names are refused outside the records and the one-release aliases (stage 81 step 1)", () => {
  const old = [
    "import type { ProductDefinition } from '@composable-os/product';",
    'import { host } from "@composable-os/products/active";',
    "the host is products/composable/product.ts",
    "its control plane is products/crm/apps/control",
    "const id = DEFAULT_PRODUCT;",
    "cos fleet install --product-file host.json",
    "node build-release.ts --products all",
  ];
  for (const line of old) {
    const problems = checkStrayNames([["docs/deploying.md", line]], RULES, ALLOW);
    assert.ok(problems.length >= 1, line);
  }
  // Kept: a client repository's definition, the label setting, the wire field, the new names.
  for (const line of [
    "defineClientProduct({ id }) satisfies ClientProductDefinition",
    "COS_CLIENT_NAME=Gym",
    // A client's product since stage 81 step 3.
    "cos client add gym-a --product gym --setting COS_PRODUCT=gym",
    "manifest.product === state.product",
    "cos fleet install --host composable --host-file h.json",
    "import { host } from '@composable-os/hosts/active';",
    // A product since stage 81 step 2.
    "export const gym = defineProduct({ id: 'gym' }) in products/gym/product.ts",
    "import { productById } from '@composable-os/products';",
  ]) {
    assert.deepEqual(checkStrayNames([["docs/deploying.md", line]], RULES, ALLOW), [], line);
  }
  // The records of what was decided keep them.
  assert.deepEqual(
    checkStrayNames([["docs/adr/0400-x.md", "products/crm/product.ts --product"]], RULES, ALLOW),
    [],
  );
});

test("the Cloudflare AI, search and mail services are refused in host source, not in tests or docs (stage 71)", () => {
  const lines = [
    'const ref = { provider: "workers-ai", model: "@cf/x" };',
    "// through AI Gateway",
    "env.VECTORIZE.query(values)",
    "a send_email binding",
    'headers: { "cf-aig-authorization": token }',
  ];
  for (const line of lines) {
    const problems = checkStrayNames([["packages/core/src/ai/client.ts", line]], RULES, ALLOW);
    assert.equal(problems.length, 1, line);
    // Tests, docs and the deploy engine keep them until stage 97.
    for (const path of [
      "packages/core/test/ai-bedrock.test.ts",
      "apps/app/src/server/ai.test.ts",
      "docs/architecture.md",
      "packages/release/src/fleet.ts",
      "packages/gatekeeper-websearch/src/search.ts",
    ]) {
      assert.deepEqual(checkStrayNames([[path, line]], RULES, ALLOW), [], `${path}: ${line}`);
    }
  }
  assert.deepEqual(
    checkStrayNames([["apps/app/src/server/ai.ts", 'provider: "bedrock"']], RULES, ALLOW),
    [],
  );
});

test("Cloudflare Access and Cloudflare Images are refused in host source, not in tests or docs (stage 71)", () => {
  for (const line of [
    'IDENTITY_PROVIDER: "cloudflare-access"',
    "env.CF_ACCESS_AUD",
    'request.headers.get("cf-access-jwt-assertion")',
    "// Cloudflare Images resizes it",
  ]) {
    const problems = checkStrayNames([["packages/auth/src/index.ts", line]], RULES, ALLOW);
    assert.equal(problems.length, 1, line);
    for (const path of [
      "packages/auth/test/better-auth.test.ts",
      "docs/deploying.md",
      "packages/create-composable-os/src/main.ts",
    ]) {
      assert.deepEqual(checkStrayNames([[path, line]], RULES, ALLOW), [], `${path}: ${line}`);
    }
  }
});
