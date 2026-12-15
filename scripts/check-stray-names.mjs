#!/usr/bin/env node
// The lint for stray names (stage 20, ADR 0400).
//
// A name that depends on a host is written once, in that host's definition under hosts/. This check, run by `pnpm lint`, fails when a tracked file anywhere else contains a
// name from RULES: a retired brand, a retired prefix, or a part of the extension contract that was
// renamed. ALLOW lists the files that keep such names on purpose.
//
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PRODUCT = "a host's name comes from its definition (hosts/<id>/host.ts)";

/** This check and its tests: the only files that may name what the rules forbid everywhere. */
const SELF = /^scripts\/check-stray-names(?:\.test)?\.mjs$/;

/** What a rule about a client's supplier says to write instead. */
const SUPPLIER =
  "the repository does not name a client's suppliers (the owner's decision of 2026-11-22, kept " +
  "on 2026-11-24 with no named connector, ADR 0921)";

/**
 * Where the names stage 81 step 1 retired may stay (ADR 1002: what is deployed is the host): the
 * records of what was decided (ADRs, stage specs, the roadmap and the handoff), the generated docs
 * that copy them, and the few places that still read an old flag or variable for one release.
 */
export const HOST_RENAME_ALLOW = [
  /^docs\/adr\//,
  /^docs\/stages\//,
  /^docs\/roadmap\.md$/,
  /^docs\/handoff\.md$/,
  /^apps\/docs\/src\/content\//,
  /^apps\/docs\/public\/llms\.txt$/,
  // The old flag and variable, read for one release with a warning, and their tests.
  /^packages\/create-composable-os\/src\/main\.ts$/,
  /^packages\/create-composable-os\/test\/cli\.test\.ts$/,
  /^packages\/client-gen\/src\/node\/cli\.ts$/,
  /^packages\/product\/src\/node\.ts$/,
  /^packages\/product\/test\/product\.test\.ts$/,
  /^scripts\/release\/build-release\.ts$/,
  /^scripts\/release\/test\/hosted-product\.test\.ts$/,
];

const HOST = "what is deployed is the host (stage 81 step 1, ADR 1002)";

/**
 * Where the Cloudflare AI, search and mail services stage 71 deleted may still be named in source
 * (steps 2 to 4): the deploy engine (deleted in stage 97) and the web search gatekeeper, which
 * still calls Cloudflare's search until stage 73 step 9 deletes it, with the env names the engine
 * sets. Google's and Microsoft's went with their Workers in stage 73 step 8.
 */
export const CLOUDFLARE_AI_ALLOW = [
  /^packages\/release\//,
  /^packages\/create-composable-os\//,
  /^packages\/product\/src\/index\.ts$/,
  /^packages\/gatekeeper-websearch\//,
  /^packages\/db\/src\/client-env-names\.ts$/,
];

const STAGE_71 =
  "the host runs on AWS (stage 71): models are Amazon Bedrock's (a `bedrock` role), vectors are " +
  "core_vectors (pgvector) and mail goes through sesTransport";

/**
 * A rule with its own `allow` uses it in place of ALLOW: a client's suppliers are kept out of
 * every file, old ADRs and specs included.
 * A rule with `only` reads only the files it names.
 * @type {{ name: string, pattern: RegExp, instead: string, allow?: RegExp[], only?: RegExp[] }[]}
 */
export const RULES = [
  {
    name: "the retired brand",
    pattern: /Relationship OS/i,
    instead: `say "Composable OS" for the platform; ${PRODUCT}`,
  },
  {
    name: "the retired package scope and repository name",
    pattern: /relationship[-_]?os(?!crm)/i,
    instead: "the scope is @composable-os/*, the repository composable-os",
  },
  {
    name: "the retired domain",
    pattern: /relationshiposcrm/i,
    instead: `the platform's site is composableos.dev; ${PRODUCT}`,
  },
  {
    name: "the retired Worker and resource prefix",
    pattern: /(?<![A-Za-z0-9])ros-(?=[a-z0-9<$*])/,
    instead: "packages name Workers cos-*; a deployment's names come from the product definition",
  },
  {
    name: "the retired variable prefix",
    pattern: /(?<![A-Za-z0-9_])ROS_(?=[A-Z])/,
    instead: "variables are COS_*",
  },
  {
    name: "the old host module",
    pattern: /codemode:crm\b/,
    instead: "the module is codemode:ops",
  },
  {
    name: "the old context module",
    pattern: /\bctx\.crm\b/,
    instead: "it is ctx.ops",
  },
  {
    name: "an old view name",
    pattern:
      /\bcrm_(?:people|organisations|affiliations|activities|activity_links|tasks|task_links|record_tags|users|stage_history|x_[a-z]|\*)/,
    instead: "the views are rec_<object> (packages/sdk/src/renamed.ts has the mapping)",
  },
  {
    name: "the host definition's old type",
    pattern: /(?<!Client)ProductDefinition\b/,
    instead: `${HOST}: it is HostDefinition (a client repository's is still ClientProductDefinition)`,
    allow: [...HOST_RENAME_ALLOW, SELF],
  },
  {
    name: "the hosts' old folder",
    // products/<id>/product.ts is a product since stage 81 step 2: only the host's old paths.
    pattern: /(?<![\w-])products\/(?:active\b|index\.ts|composable\b|crm\/apps\b)/,
    instead: `${HOST}: hosts/<id>/host.ts, hosts/index.ts, hosts/active.ts`,
    allow: [...HOST_RENAME_ALLOW, SELF],
  },
  {
    name: "the hosts' old constants",
    pattern: /\b(?:DEFAULT|HOSTED)_PRODUCT\b/,
    instead: `${HOST}: DEFAULT_HOST and FLEET_HOST`,
    allow: [...HOST_RENAME_ALLOW, SELF],
  },
  {
    name: "the installer's old flag",
    // `--product` names a client's product on `cos client` since stage 81 step 3.
    pattern: /(?<![\w-])--(?:products|product-file)(?![\w-])/,
    instead: `${HOST}: --host-file and build-release.ts --hosts`,
    allow: [...HOST_RENAME_ALLOW, SELF],
  },
  {
    name: "a Cloudflare AI, search or mail service stage 71 deleted",
    pattern:
      /Workers AI|workers-ai|Platform AI|AI Gateway|Vectorize|VECTORIZE|send_email|cf-aig-|gateway\.ai\.cloudflare\.com/,
    instead: STAGE_71,
    // Source only, not its tests: docs, ADRs and specs keep the history.
    only: [/^(?:apps|packages)\/[^/]+\/src\/(?!.*\.test\.[jt]sx?$).*\.(?:[cm]?[jt]sx?|astro)$/],
    allow: [...CLOUDFLARE_AI_ALLOW, SELF],
  },
  {
    name: "a Cloudflare sign-in or picture service stage 71 deleted",
    // The adapter's names and headers, not prose: a comment may still say what was deleted.
    pattern:
      /cloudflare-access|CF_ACCESS_|cloudflareaccess\.com|[Cc]f-[Aa]ccess-[Jj]wt|Cloudflare Images/,
    instead:
      "the host runs on AWS (stage 71): staff sign in with the host's own sign-in (better-auth), " +
      "and a picture is served as its original",
    // Source only, not its tests: docs, ADRs and specs keep the history.
    only: [/^(?:apps|packages)\/[^/]+\/src\/(?!.*\.test\.[jt]sx?$).*\.(?:[cm]?[jt]sx?|astro)$/],
    allow: [...CLOUDFLARE_AI_ALLOW, SELF],
  },
  {
    name: "a client's booking system",
    pattern: /mind\s?body/i,
    instead: `${SUPPLIER}: say "its current booking system"`,
    allow: [SELF],
  },
  {
    name: "a client's course platform",
    pattern: /learn\s?worlds/i,
    instead: `${SUPPLIER}: say "the hosted course platform"`,
    allow: [SELF],
  },
  {
    name: "a client's website CMS",
    pattern: /\bEmDash\b/,
    instead: `${SUPPLIER}: say "its current CMS"`,
    allow: [SELF],
  },
];

/**
 * Files that keep the old names: patterns over repository-relative paths. These are records of
 * what was decided or run at the time, and are left as written (docs/adr/README.md).
 */
export const ALLOW = [
  // ADRs 0001 to 0352 and stage specs 00 to 17: before the move to Composable OS.
  /^docs\/adr\/0[0-3]\d\d-/,
  /^docs\/stages\/(?:0\d|1[0-7])[a-z]?-/,
  /^docs\/stages\/assets\//,
  // The decision and the spec that retire the names have to say what they were.
  /^docs\/adr\/0400-/,
  /^docs\/adr\/README\.md$/,
  /^docs\/stages\/20-/,
  // Applied migrations are immutable: the views had their old names until migration 0380.
  /^packages\/db\/migrations\/0[0-3][0-7]\d_/,
  /^packages\/db\/migrations\/0380_/,
  // Output of eval runs made before the rename.
  /^evals\/[a-z-]+\/reports\//,
  // This check and its tests.
  SELF,
];

/** Never read: a host's own definition and apps, and files that are not ours to rename. */
const SKIP = [/^hosts\//, /^pnpm-lock\.yaml$/, /(^|\/)worker-configuration\.d\.ts$/];

const BINARY =
  /\.(png|jpe?g|gif|webp|avif|ico|icns|woff2?|ttf|otf|pdf|zip|gz|tgz|wasm|bin|mp3|mp4|wav|webm)$/i;

/**
 * Problems in `files` (path → text), as "path:line: message" strings. `rules` and `allow` default
 * to the repository's.
 */
export function checkStrayNames(files, rules = RULES, allow = ALLOW) {
  const problems = [];
  for (const [path, text] of files) {
    if (SKIP.some((re) => re.test(path))) continue;
    const lines = text.split("\n");
    for (const rule of rules) {
      if (rule.only && !rule.only.some((re) => re.test(path))) continue;
      if ((rule.allow ?? allow).some((re) => re.test(path))) continue;
      const pattern = new RegExp(rule.pattern.source, rule.pattern.flags.replace("g", ""));
      lines.forEach((line, index) => {
        const match = pattern.exec(line);
        if (match) {
          problems.push(`${path}:${index + 1}: "${match[0]}" (${rule.name}): ${rule.instead}`);
        }
      });
    }
  }
  return problems;
}

/** Every tracked text file under `root`, as [path, text] pairs. */
export function* trackedFiles(root) {
  const listed = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" });
  for (const path of listed.split("\0")) {
    if (!path || BINARY.test(path)) continue;
    let text;
    try {
      text = readFileSync(join(root, path), "utf8");
    } catch {
      continue; // deleted in the working tree, or a submodule
    }
    if (text.includes("\0")) continue;
    yield [path, text];
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const problems = RULES.length ? checkStrayNames(trackedFiles(root)) : [];
  if (problems.length) {
    console.error(problems.join("\n"));
    console.error(
      `\n${problems.length} stray name(s). Host names come from hosts/<id>/host.ts; ` +
        "see scripts/check-stray-names.mjs for the rules and the files allowed to keep old names.",
    );
    process.exitCode = 1;
  } else {
    console.log(`stray names: ok (${RULES.length} rule${RULES.length === 1 ? "" : "s"})`);
  }
}
