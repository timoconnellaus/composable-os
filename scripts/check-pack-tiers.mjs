#!/usr/bin/env node
// Every shipped pack declares its tier (ADR 0980, ADR 1130 decision 3, stage 78 step 4).
//
// A pack in packs/<id>/ is general or domain: `tier: "general"` or `tier: "domain"` in the
// `defineExtension({...})` of its index.ts. This check, run by `pnpm lint`, refuses a pack that
// declares none, or another word, and a general pack whose `requires` names a domain pack, unless
// the SDK's dated `TIER_EXCEPTIONS` (packages/sdk/src/tier.ts) allows it. The whole rule, with a
// domain pack's objects named outside a part, is `cos ext check`'s and the install's (`tierIssues`),
// and the release's test of its packs (packages/core/test/pack-tiers.test.ts) runs it over every
// pack.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TIER_RE = /^\s*tier:\s*["']([^"']*)["']/gm;
const REQUIRES_RE = /^ {2}requires:\s*\[([^\]]*)\]/m;
const EXCEPTION_RE = /^ {2}([a-z][a-z0-9]*):\s*\{\s*domain:\s*\[([^\]]*)\]/gm;
const ids = (list) => [...list.matchAll(/["']([a-z][a-z0-9]*)["']/g)].map((m) => m[1]);

/** The general packs' allowed domain requirements, read from the SDK's `TIER_EXCEPTIONS`. */
export function readExceptions(tierSource) {
  const block = /export const TIER_EXCEPTIONS[\s\S]*?\n\}\);/.exec(tierSource)?.[0] ?? "";
  return new Map([...block.matchAll(EXCEPTION_RE)].map((m) => [m[1], ids(m[2])]));
}

/**
 * @param {[id: string, source: string][]} packs each pack's id and its index.ts
 * @param {Map<string, string[]>} [exceptions] general pack -> domain packs it may still require
 * @returns {string[]} problems; empty when every pack declares one tier, general or domain, and no
 *   general pack requires a domain pack
 */
export function checkPackTiers(packs, exceptions = new Map()) {
  const problems = [];
  const tierOf = new Map(
    packs.map(([id, source]) => [id, [...source.matchAll(TIER_RE)].map((m) => m[1])[0]]),
  );
  for (const [id, source] of packs) {
    const tiers = [...source.matchAll(TIER_RE)].map((m) => m[1]);
    if (!tiers.length) {
      problems.push(
        `packs/${id}/index.ts declares no tier: add \`tier: "general"\` (a business of a different kind would install it unchanged) or \`tier: "domain"\` (ADR 0980)`,
      );
    } else if (tiers.length > 1) {
      problems.push(`packs/${id}/index.ts declares a tier ${tiers.length} times`);
    } else if (tiers[0] !== "general" && tiers[0] !== "domain") {
      problems.push(
        `packs/${id}/index.ts declares tier "${tiers[0]}": it is "general" or "domain"`,
      );
    } else if (tiers[0] === "general") {
      const allowed = exceptions.get(id) ?? [];
      for (const required of ids(REQUIRES_RE.exec(source)?.[1] ?? "")) {
        if (tierOf.get(required) === "domain" && !allowed.includes(required)) {
          problems.push(
            `packs/${id}/index.ts: ${id} is a general pack and may not require ${required}, a domain pack (ADR 0980)`,
          );
        }
      }
    }
  }
  return problems;
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(root, "packs");
  const packs = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(dir, entry.name, "index.ts")))
    .map((entry) => [entry.name, readFileSync(join(dir, entry.name, "index.ts"), "utf8")]);
  const tierSource = readFileSync(join(root, "packages", "sdk", "src", "tier.ts"), "utf8");
  if (!/export const TIER_EXCEPTIONS[\s\S]*?\n\}\);/.test(tierSource)) {
    console.error("packages/sdk/src/tier.ts: TIER_EXCEPTIONS could not be read");
    process.exit(1);
  }
  const exceptions = readExceptions(tierSource);
  const problems = checkPackTiers(packs, exceptions);
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    process.exit(1);
  }
  console.log(`pack tiers: ok (${packs.length} packs)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
