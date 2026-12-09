// create-composable-os / cos: install, upgrade, roll back and inspect a deployment of a Composable OS product in your own
// Cloudflare account, from a verified release bundle, with the Cloudflare REST API only
// (ADR 0163). Every command is safe to re-run.
//
//   npx @composable-os/cli install                      install (interactive)
//   npx @composable-os/cli install --yes --token … …    install (non-interactive, e.g. CI)
//   cos upgrade [--version X.Y.Z]       same steps as Settings → Updates
//   cos rollback                        undo the last update (redeploy + restore the bookmark)
//   cos status                          what is installed and what is available

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
// Pure data and functions (no Worker imports), bundled into the CLI by esbuild.
import {
  modelRolesVar,
  PROVIDER_INFO,
  ROLE_PRESETS,
  RoleLayerError,
} from "@composable-os/core/ai-roles";
import { DEFAULT_HOST, hosts } from "@composable-os/hosts";
import {
  CLIENT_NAME_VAR,
  defineHost,
  type HostDefinition,
  RENAMED_CLIENT_NAME_VAR,
} from "@composable-os/product";
import {
  apiKillSwitchStore,
  appliedMigrationsOfRun,
  appliedMigrationsViaApi,
  applyBundleMigrations,
  BACKUP_NEEDED,
  CHANNELS,
  type Channel,
  CloudflareClient,
  compareVersions,
  DATABASE_URL_ENV,
  type DeploymentDatabase,
  type DeploymentState,
  d1ApiMigrations,
  databaseIdOf,
  deployWorkers,
  type ExtraVerifier,
  fetchReleaseManifest,
  fetchVerifiedRelease,
  GATEWAY_TOKEN_SECRET,
  type GitHubOptions,
  gatewayProviderSlug,
  getRelease,
  type HyperdriveOrigin,
  hasPostgresFiles,
  healthSmoke,
  installedExtensionsViaApi,
  isLocationHint,
  JUDGE_BYOK_VAR,
  JUDGE_GATEWAY_PROVIDER,
  killSwitchControl,
  LOCATION_HINTS,
  type LocationHint,
  listReleases,
  MODEL_ROLES_VAR,
  mergeSecrets,
  newRunId,
  openBundle,
  type PreflightResult,
  placementFor,
  preflight,
  provisionAiGateway,
  provisionDeployment,
  provisionHyperdrive,
  type ReleaseBundle,
  type RunRecord,
  releaseAssetNames,
  retireGatewayToken,
  rollbackTarget,
  runRollback,
  runsViaApi,
  runUpdate,
  SINGLE_CLIENT_SCHEMA,
  sameRepository,
  saveRunViaApi,
  toHex,
  varWorkers,
  verifyBundleBytes,
  withByokProvider,
  withDeploymentVar,
  workersDevHostname,
  writeDeploymentState,
} from "@composable-os/release";
import { choose, type Io, type Redactor } from "./io.ts";
import {
  BACKUP_QUESTION,
  closeDatabases,
  databaseUrl,
  FLEET_DATABASE_URL_ENV,
  findDeployment,
  openDeploymentDatabase,
  originOf,
  postgresMigrationPlan,
  postgresWanted,
  RESTORED_QUESTION,
  refuseConnectionStringArgs,
  STAGING_DATABASE_URL_ENV,
  untouchedDatabaseNote,
} from "./postgres-deployment.ts";

export const HELP = `cos: the Composable OS command. One command for a company's own repository and for
installing a product with no repository.

A client repo (stage 24)
  cos create <dir> [--label <name>] [--with-mobile] [--with-tv] [--version x.y.z]
                                         a new client repo from the release's template (also
                                         \`npm create composable-os <dir>\`)
  cos init [--web <dir>] [--mobile <dir>] [--id <id>] [--label <name>] [--packs <list>]
           [--envs staging,live] [--yes]
                                         adopt the repo you are in: adds product.ts, skills/, each
                                         app's typed client and host module and the rules in
                                         AGENTS.md; shows a diff of every change to a file that
                                         exists and applies it with --yes. The id and label default
                                         to the folder's name; an adopted web app keeps its Worker
                                         and deploys itself (web.deploy "own"); --envs declares
                                         environments and binds HOST under the site's own ones
  cos deploy [--env <name>]              the host from the release in product.ts, with its packs and
                                         the org's own extensions (checked first), then the web app;
                                         with environments in product.ts, the one --env names
                                         (--rotate-customer-auth-secret: a new customer secret,
                                         which signs every customer out)
  cos upgrade [--version X.Y.Z]          in a client repo: move product.ts to a newer platform
                                         version, regenerate the client, replace skills/, report type
                                         errors; deploys nothing
  cos add <block> [--replace], cos diff <block> [--accept]
                                         copy a block from the release; show its upstream changes
                                         (--replace: the release's copy in place of yours, --yes
                                         when you edited it;
                                         --accept: record them as merged by hand)
                                         (cos add with no block lists them, with their skins)
  cos product copy <product>             in a client repo: a bespoke product started from one the
                                         repo's release ships (its client kit's products.json):
                                         its menu written into product.ts, to change freely,
                                         and its packs listed;
                                         cos deploy checks the menu and pins it by hash
  cos client generate                    in a client repo: each app's typed client, again (and
                                         the mobile app's brand.ts and the TV app's tv.properties
                                         from product.ts)
  cos app check                          the mobile app before a store build: ids, icon, listing,
                                         nothing bought in the app, "Delete my account", no key
                                         file in the repo (stage 63, docs/app-publishing.md); the
                                         TV app before a build: its id, its desk, tv.properties
  cos app credentials [--check --for ios|android|record]
                                         the app workflow's secrets and how a person sets each;
                                         never a value (--check: fail on any one missing)
  cos app build-info [--env <name>] [--json]
                                         the next build number (the host's records) and the API
                                         version of the app's generated client
  cos app record [--env <name>] --platform ios,android --build <n> [--commit <sha>]
                                         record the builds a run sent to the testing tracks
  cos app upload --platform android [--env <name>] --file <app.aab> [--listing] [--draft]
                                         the Android build to the store's internal testing track;
                                         nothing is released to the public
  cos content import <folder> --host <url> [--email <you>] [--dry-run] [--publish] [--yes]
                                         load posts and their pictures into the host as you,
                                         signed in for the run (by code with --email, else in the
                                         browser); checks everything first and writes nothing on a
                                         problem; a re-run creates nothing twice; --publish
                                         publishes (or schedules) them with their own dates
                                         (docs/importing.md)
  cos courses import <folder> --host <url> [--email <you>] [--dry-run] [--publish] [--yes]
                     [--wait <minutes>]
                                         load courses, bundles, their videos (to Stream) and the
                                         students' access, completions and lesson progress from an
                                         old course platform, as you; checks first, uploads nothing
                                         twice on a re-run, keeps a student's own progress
                                         (docs/importing.md)
  cos subscriptions offers import <offers.csv> --host <url> --plan <object>[:<id>]
                     [--email <you>] [--dry-run] [--invite] [--reissue]
                                         continuation offers for people subscribed on another
                                         platform (email, paid-up date): each signs in and
                                         subscribes again, free until that date; people come
                                         first, none is created; --invite lets them sign in under
                                         any sign-up setting; --reissue gives an address staff
                                         withdrew a fresh offer (docs/importing.md)
  cos subscriptions offers report --host <url> [--status taken] [--out <file.csv>]
                                         who has taken their offer and when they are charged from,
                                         so you end exactly those old subscriptions
  cos programs import <folder> --host <url> [--email <you>] [--dry-run]
                                         load exercises, class types, programs in the pack's
                                         shorthand and past training (sessions and their sets), as
                                         you; checks everything first, a re-run makes nothing
                                         twice, an edit since is kept; what it brings in starts no
                                         automation and sends no message (docs/importing.md)
  cos rostering import <roster.csv> --host <url> [--email <you>] [--apply]
                                         duties and who works them (weekly patterns, one-off
                                         shifts); the host checks every date for someone on two
                                         shifts at once and names it; a dry run unless --apply;
                                         staff are invited first, never made (docs/importing.md)

Installing a product with no client repo
  cos install [options]                  install, or repair an existing install (idempotent);
                                         on Postgres with --postgres or ${DATABASE_URL_ENV}
  cos upgrade [--version X.Y.Z]          update to a newer release (preflight, bookmark, migrate,
                                         switch all Workers, smoke check; rolls back on failure);
                                         on Postgres, after the provider's backup (--backup-taken)
  cos rollback                           redeploy the previous release and restore its bookmark;
                                         on Postgres the Workers only (--database-restored)
  cos status                             installed version, channel, URL and available releases
  cos uninstall                          delete the Workers, database, bucket and namespace (asks);
                                         on Postgres the Hyperdrive configuration, never the
                                         database itself
  cos ext check <dir> | test <dir> [--postgres]
                                         in a checkout of the repository: check an extension with
                                         the checks the host runs, and run its tests; --postgres
                                         installs it in Postgres (PGlite, in memory) first
  cos client generate --out <dir>        in a checkout: write a product's typed client (customer.ts
                                         and staff.ts) from its registry; see cos client --help

A product repository (stage 92; a group of products deployed together, built like a client repo)
  cos product check [--bundle-dir <dir> [--unverified]]
                                         each product in products/catalogue.ts against the
                                         catalog.json of the platform version platform.json pins
                                         (what a product may name), products/released.json, its
                                         demo's setup keys and its scenarios; no build
  cos product test [--platform-source <dir>] [--host <id>]
                                         the platform's source at the commit that version's
                                         manifest names (checked against SHA256SUMS and its
                                         attestation, cached by commit), and every product's
                                         product test and scenarios run on its runner, in workerd
  cos release build --version <x.y.z> [--out release-out] [--platform-source <dir>]
                    [--repository <owner/repo>] [--commit <sha>]
                                         the repository's host, with its products, built from that
                                         source twice and the hashes compared; the manifest names
                                         the platform version and commit (--platform-source: an
                                         unreleased platform's checkout, as the platform's CI runs)

A host of many clients (stage 66; docs/deploying.md "A host of many clients")
  cos fleet keys --env <live|staging> --out <file>
                                         the deployment's keys, written only to <file> (mode
                                         0600, refused inside a git working tree), never printed
  cos fleet install --env <e> --keys-file <f> --callback-hostname <h> --domain <d>
                    [--location <hint>] [--ai on|off] [--zone z] [--attach custom-domains|wildcard]
                                         the host, its registry, cos-client-db, the operator's
                                         Worker and cos-front, with every binding a fleet needs
                                         (--location and --ai at the first install only); learns
                                         the domain's zone and attaches the callback hostname
                                         and the CNAME target of clients' own domains
  cos fleet upgrade --env <e> --keys-file <f> [--version x.y.z] [--dry-run] [--yes]
                    [--backup-taken]
                                         every client paused, bookmarked and migrated, the Workers
                                         uploaded once, smoke checked, resumed; a client whose
                                         migration fails is restored and nothing is uploaded; live
                                         only after staging (--skip-staging, deliberately). On
                                         Postgres: after the provider's backup (--backup-taken),
                                         each client migrated in one transaction (a failed one
                                         left as it was, paused); staging's state is read with
                                         ${STAGING_DATABASE_URL_ENV}
  Both fleet commands and cos client go on Postgres with --postgres or ${FLEET_DATABASE_URL_ENV}
  (the fleet's connection string; one client's is ${DATABASE_URL_ENV}).
  cos client add <id> --product <id> [--add <pack>]… [--name n] [--env e] [--tier t]
                    [--location oc] [--setting NAME=VALUE]… [--dry-run]
                                         a client running a product, with what it adds: its
                                         registry rows, its database made and
                                         migrated, its staff and builder preview hostnames
                                         attached (a desk one with --desk; a web one, on its own
                                         domain and unverified, with --web-hostname); no upload.
                                         --staff-hostname on its own domain: unverified, with
                                         <id>-admin.<domain> its address until verified (and
                                         --desk then beside it); no first admin until then
  cos client preview <id>                a client added before stage 87 gets its builder's
                                         preview hostname, <id>-preview.<domain>
  cos client hostname add|verify|remove <id> <hostname> [--surface web|staff|desk],
  cos client hostname list <id>
                                         a hostname on a client's own domain: its web hostname
                                         (cos-front), or a staff or desk one (cos-app, its
                                         address once verified): added unverified with the DNS
                                         records it needs, verified once Cloudflare reports it
                                         active and its TXT names the client
  cos client pause|resume <id>, cos client list
  cos client secret set|remove <id> <NAME> [--value-file f]
                                         a client's given secret, sealed (this command cannot
                                         read one back)
  cos client export <id> [--out <dir>] [--leaving]
                                         its database, files and extension workspace (and with
                                         --out its secrets) for a move or a leaving client; kept
                                         90 days in the host
  cos client import <id> --from <dir>    an export brought in as a new, imported client, its
                                         extension workspace with it
  cos client remove <id>                 exported (kept 90 days), then erased; its id is never
                                         used again
  cos client sender add|verify|unverify|remove <id> <domain>
                                         a client's sender domains (added unverified; verify is
                                         your confirmation it is onboarded to Email Sending)
  cos client setting list|set|unset <id> [NAME] [value]
                                         a running client's settings: COS_ADDITIONS (only
                                         wider), API_ALLOWED_ORIGINS, NATIVE_REDIRECT_URIS,
                                         APPROVAL_EXPIRY_DAYS, COS_CLIENT_NAME,
                                         COS_BUILD_MONTHLY_USD (the builder's
                                         monthly allowance, US dollars)
  cos client first-admin-token --staff-hostname <host>
                                         on your own machine, never in CI (refused there): a first
                                         admin's setup token, its link to send and its SHA-256
  cos client first-admin <id> --email <address> --token-sha256 <sha256>
                                         who may make its first account: only the token's hash is
                                         kept, and nothing of it or the address is printed (add
                                         takes --admin <email> --admin-token-sha256 <sha256> and
                                         --label <name>); --print-link makes a token and prints
                                         the link instead, at a terminal only (refused in CI)
  Each asks for the client's id before removing or overwriting (or --yes); a re-run after a
  failure carries on where it stopped.

Options
  --token <t>            Cloudflare API token (or CLOUDFLARE_API_TOKEN). Needs, on the account:
                         Workers Scripts Edit, D1 Edit, Workers R2 Storage Edit, Workers KV
                         Storage Edit, Queues Edit, Vectorize Edit, Account Settings Read; with AI
                         on, AI Gateway Edit, Account API Tokens Edit (to generate the gateway's
                         token) and Secrets Store Edit (for --provider-key); and for a custom
                         hostname, Zone Read + Workers Routes Edit on that zone.
  --account <id>         account id (or CLOUDFLARE_ACCOUNT_ID); asked when the token sees several
  --version <x.y.z>      release to install or upgrade to (default: newest on the channel)
  --channel <c>          stable (default) or beta
  --hostname <h>         "workers.dev" (default) or a hostname on one of your zones
  --zone <name>          the zone of a custom hostname (default: inferred from it)
  --identity <i>         better-auth (default) or cloudflare-access
  --location <hint>      a location hint for the D1 database and R2 buckets a first install
                         creates: none (default), or ${Object.keys(LOCATION_HINTS).join(", ")}
                         (oc is Oceania). A preference Cloudflare follows where it can, not a
                         guarantee; KV, queues and Vectorize take none. An existing install is
                         never moved (docs/deploying.md "Where data is stored")
  --gatekeepers <list>   optional gatekeeper Workers to install, e.g. google,email-send
  --ai <on|off>          in-app AI: Workers AI and the demo-records Vectorize index (default on,
                         or COS_AI). Off: AI features say "AI is not configured". Upgrades keep
                         the choice; re-run install with --ai to change it
  --ai-gateway <id|off>  AI Gateway every model call goes through (default: one named after the
                         install, e.g. crm, created with logging and authentication on and its
                         token, with AI Gateway Run and Workers AI Read, stored as
                         AI_GATEWAY_TOKEN). Workers AI then goes through it over REST with
                         prompt and response logging off. off: call Workers AI directly over
                         the binding
  --provider-key P=KEY   store a provider key in the gateway as BYOK (repeatable), e.g.
                         deepseek=… or openai=… (a custom provider by its slug; typesafe=… is
                         the judge's key, Jev, and sets JUDGE_BYOK). Never logged.
                         Keys can also be added later in Settings → AI
  --model-roles <m>      this deployment's model roles (the AI_MODEL_ROLES layer): a preset
                         (${Object.keys(ROLE_PRESETS).join(", ")}), a JSON file, inline JSON, or
                         default (the shipped Workers AI roles). Kept by upgrades; Settings → AI
                         overrides still win
  --ai-admin-token <t>   Settings → AI's token (or COS_AI_ADMIN_TOKEN), stored on demo-app as
                         CLOUDFLARE_API_TOKEN; permissions in docs/deploying.md "In-app AI"
  --secret NAME=VALUE    a secret to set (repeatable); WORKER:NAME=VALUE for a gatekeeper's
  --update-token <t>     store a scoped token so Settings → Updates can update in place
  --store-update-token   store --token itself for one-click updates
  --host <id>         the product to install (default ${DEFAULT_HOST}; one of ${Object.keys(hosts).join(", ")})
  --host-file <f>     instead, the staging check's throwaway product, defined in a JSON file
                         (id cosstg-…, every name starting with it), for a release built for it
  --repo <owner/repo>    where releases come from (default: the product's own repository)
  --no-gh                skip \`gh attestation verify\` even if gh is installed
  --require-gh           fail unless \`gh attestation verify\` passes (full Sigstore check)
  --checksums-only       a release of a private repository (a fleet's, stage 92): every file checked
                         against SHA256SUMS, no build attestation; only inside that repository's
                         own GitHub Actions run (GITHUB_REPOSITORY), with its token in GITHUB_TOKEN
  --wait                 after install, wait until /api/health answers
  --postgres             a new install on Postgres (stage 67): a Hyperdrive configuration for it,
                         no D1 database; also chosen when ${DATABASE_URL_ENV} is set. An install
                         that exists stays on what it is on
  ${DATABASE_URL_ENV}       the Postgres connection string (postgres://user:password@host/db),
                         an environment variable or asked hidden, never a flag (a flag is kept in
                         shell history and process lists; --database-url is refused). Hyperdrive
                         keeps the password; cos never prints, logs or stores it
  --backup-taken         cos upgrade on Postgres: you took a backup of the database with its
                         provider (a Neon branch or snapshot) just before; refused without it
  --database-restored    cos rollback on Postgres, when the update applied migrations: you
                         restored the database from that backup first
  --import <dir>         a client's export (cos client export --out) installed as this new
                         deployment: its database, files and secrets; staff and customers stay
                         signed in, and its search index is rebuilt (stage 66)
  --bundle-dir <dir>     use composable-os-<product>-<version>.tar.gz and SHA256SUMS from <dir> instead of downloading
                         (still verified against its build attestation)
  --yes                  don't ask; fail on anything that would need an answer
  -h, --help

Nothing is sent anywhere except the Cloudflare API and GitHub Releases. No telemetry.
`;

export interface Flags {
  [key: string]: string | boolean | string[] | undefined;
  secret?: string[];
}

/**
 * Flags renamed by stage 81 step 1 (ADR 1002: what is deployed is the host), still read for one
 * release under their old names, with a warning (`warnRenamedFlags`).
 */
export const RENAMED_FLAGS: Readonly<Record<string, string>> = Object.freeze({
  product: "host",
  "product-file": "host-file",
});

/** The old flag names a parse met, by its flags, for `warnRenamedFlags`. */
const renamedSeen = new WeakMap<Flags, string[]>();

/** Says once, on stderr, which old flag names were used and what they are now. */
export function warnRenamedFlags(flags: Flags, io: Io): void {
  const seen = renamedSeen.get(flags);
  if (!seen?.length) return;
  for (const old of seen) {
    io.err(
      `--${old} is now --${RENAMED_FLAGS[old]}: --${old} is still read for this release only.`,
    );
  }
  renamedSeen.delete(flags);
}

export function parseArgs(argv: string[]): { command: string; flags: Flags } {
  const flags: Flags = {};
  let command = "";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === "-h") {
      flags.help = true;
      continue;
    }
    if (!arg.startsWith("--")) {
      if (!command) command = arg;
      else throw new Error(`unexpected argument ${arg}`);
      continue;
    }
    const [given, inline] = arg.slice(2).split(/=(.*)/s, 2) as [string, string | undefined];
    // `cos client` names a client's product with --product (stage 81 step 3): not the host there.
    const renamed =
      command !== "client" && Object.hasOwn(RENAMED_FLAGS, given)
        ? RENAMED_FLAGS[given]
        : undefined;
    if (renamed) renamedSeen.set(flags, [...(renamedSeen.get(flags) ?? []), given]);
    const key = renamed ?? given;
    const takesValue = ![
      "yes",
      "help",
      "no-gh",
      "require-gh",
      "checksums-only",
      "wait",
      "store-update-token",
      "json",
      "unverified",
      "skip-build",
      "no-typecheck",
      "rotate-customer-auth-secret",
      "accept",
      "replace",
      "with-mobile",
      "with-tv",
      "dry-run",
      "publish",
      "invite",
      "reissue",
      "apply",
      "check",
      "listing",
      "draft",
      "leaving",
      "print-link",
      "show-email",
      "without-secrets",
      "skip-staging",
      "images-pushed",
      "take-over",
      "backup-taken",
      "desk",
      "adopt",
      "no-wait",
      "postgres",
      "backup-taken",
      "database-restored",
    ].includes(key);
    let value: string | boolean = true;
    if (takesValue) {
      value = inline ?? (argv[++i] as string);
      if (value === undefined) throw new Error(`--${key} needs a value`);
    }
    if (key === "secret") flags.secret = [...(flags.secret ?? []), String(value)];
    else if (key === "provider-key")
      flags["provider-key"] = [...((flags["provider-key"] as string[]) ?? []), String(value)];
    else flags[key] = value;
  }
  return { command, flags };
}

export interface Env {
  /** Cloudflare API base (tests: the fake). */
  COS_CLOUDFLARE_API?: string;
  /** GitHub API base and download origin (tests: the fake). */
  COS_GITHUB_API?: string;
  /** Origin that answers /api/health instead of https://<hostname> (tests). */
  COS_HEALTH_ORIGIN?: string;
  CLOUDFLARE_API_TOKEN?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  GITHUB_TOKEN?: string;
  /** The GitHub CLI's name for the same (`gh auth token`). */
  GH_TOKEN?: string;
  /** "off" installs without Workers AI and Vectorize (same as scripts/deploy.mjs). */
  COS_AI?: string;
  /** Settings → AI's token, stored as demo-app's CLOUDFLARE_API_TOKEN secret. */
  COS_AI_ADMIN_TOKEN?: string;
  /** Where the operator's Worker answers instead of its workers.dev address (tests). */
  COS_OPERATOR_ORIGIN?: string;
  /** A fleet on Postgres (stage 67 steps 11, 12): the fleet database's connection string. */
  COS_FLEET_DATABASE_URL?: string;
  /** The staging check's forced failure of `cos fleet upgrade` (fleet/forced-failure.ts). */
  COS_FLEET_FORCE_FAILURE?: string;
  /** Set by GitHub Actions: the forced failure is refused outside the staging check's run. */
  GITHUB_ACTIONS?: string;
  GITHUB_WORKFLOW_REF?: string;
  /** A deployment's Postgres connection string (stage 67 step 12): a secret, never a flag. */
  COS_DATABASE_URL?: string;
  /** A fleet's staging database's, for `cos fleet upgrade --env live`'s staging check. */
  COS_FLEET_STAGING_DATABASE_URL?: string;
  /** Set by GitHub Actions: the repository the run is in (`--checksums-only`, stage 92 Part C). */
  GITHUB_REPOSITORY?: string;
}

export interface Deps {
  /** The hosts `--host` may name, and the default one. Tests pass a fixture product. */
  products?: { all: Record<string, HostDefinition>; default: string };
  io: Io;
  redactor: Redactor;
  env: Env;
  fetch?: typeof fetch;
  ghVerifier?: ExtraVerifier | null;
  smokeDelayMs?: number;
  /**
   * Opens a deployment's database on Postgres (tests: `memoryDeployment`); by default
   * `openPostgresDeployment`, loaded only when a deployment is on Postgres.
   */
  openPostgres?: (
    url: string,
    options: { fleet: boolean },
  ) => DeploymentDatabase | Promise<DeploymentDatabase>;
}

export class CliError extends Error {}

/** The runner's vars a client repo's deploy sets (apps/runner/src/extensions/shipped-list.ts). */
export const PACKS_VAR = "COS_PACKS";
/** The customer sessions' signing secret (ADR 0421): generated once per deployment by cos deploy. */
export const CUSTOMER_SECRET = "CUSTOMER_AUTH_SECRET";
/** The desk origin's own secret (stage 44 step 6, ADR 0649), made once on a custom domain. */
export const DESK_SECRET = "DESK_SECRET";
export const ORG_EXTENSIONS_VAR = "COS_ORG_EXTENSIONS";
/** A client repository's bespoke product, pinned by hash in BLOBS (stage 81 step 6, ADR 1002). */
export const PRODUCT_DEFINITION_VAR = "COS_PRODUCT_DEFINITION";

export function str(flags: Flags, key: string): string | undefined {
  const value = flags[key];
  return typeof value === "string" ? value : undefined;
}

/** Where a product's releases come from, and how they are verified: no Cloudflare needed. */
export interface ReleaseSource {
  /** The product being installed or operated on (`--host`): its names and its repository. */
  product: HostDefinition;
  github: GitHubOptions;
  repository: string;
  extra: ExtraVerifier | undefined;
  /** Use bundles from this directory (composable-os-<product>-<version>.tar.gz + SHA256SUMS) instead of downloading. */
  bundleDir?: string;
  /** With bundleDir: skip the attestation check (local test builds only). */
  unverified: boolean;
  /**
   * Every file checked against SHA256SUMS, no build attestation (stage 92 Part C, decision 10):
   * a release of the private repository the run is in, downloaded with its token.
   */
  checksumsOnly?: boolean;
}

export interface Session extends ReleaseSource {
  api: CloudflareClient;
  accountId: string;
}

/** The staging check's throwaway products' ids start with this (scripts/fleet-staging-check.mjs). */
export const THROWAWAY_PRODUCT_PREFIX = "cosstg-";

/**
 * Why a product is not one of the staging check's throwaway ones, or null when it is: its id
 * starts with `cosstg-`, and every name is its id or starts with its id and a hyphen.
 */
export function throwawayProblem(product: HostDefinition): string | null {
  const id = product.id;
  if (!id.startsWith(THROWAWAY_PRODUCT_PREFIX)) {
    return `only a throwaway product is taken from a file: its id starts with ${THROWAWAY_PRODUCT_PREFIX}`;
  }
  const own = (name: string) => name === id || name.startsWith(`${id}-`);
  const strays = Object.entries(product.names).filter(([, name]) => !own(name));
  return strays.length
    ? `every name of a throwaway product starts with its id (${id}-): ${strays.map(([key, name]) => `names.${key} is ${name}`).join(", ")}`
    : null;
}

/** `--host`, or the default product. */
export function productOf(flags: Flags, deps: Deps): HostDefinition {
  warnRenamedFlags(flags, deps.io);
  // A host this cos does not carry, by its names in a file: the staging check's throwaway one
  // (.github/workflows/fleet-staging-check.yml), whose release is built for it. Names only.
  const file = str(flags, "host-file");
  if (file) {
    if (str(flags, "host")) throw new CliError("--host and --host-file: give one");
    let definition: HostDefinition;
    try {
      definition = defineHost(JSON.parse(readFileSync(file, "utf8")) as HostDefinition);
    } catch (error) {
      throw new CliError(`--host-file ${file}: ${(error as Error).message}`);
    }
    // Only a throwaway product, every name its own: a file can never name a real deployment's
    // Workers or database and so take it over under another label (review of #541, F4).
    const problem = throwawayProblem(definition);
    if (problem) throw new CliError(`--host-file ${file}: ${problem}`);
    return definition;
  }
  const known = deps.products ?? { all: hosts, default: DEFAULT_HOST };
  const id = str(flags, "host") ?? known.default;
  const product = known.all[id];
  if (!product) {
    throw new CliError(`Unknown product ${id}. Known: ${Object.keys(known.all).join(", ")}.`);
  }
  return product;
}

export async function session(flags: Flags, deps: Deps): Promise<Session> {
  const { io, env } = deps;
  const product = productOf(flags, deps);
  let token = str(flags, "token") ?? env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    if (!io.interactive || flags.yes)
      throw new CliError("A Cloudflare API token is needed: --token or CLOUDFLARE_API_TOKEN.");
    io.out(
      "Create a token at https://dash.cloudflare.com/profile/api-tokens with the permissions in `--help`.",
    );
    token = await io.ask("Cloudflare API token", { secret: true });
  }
  deps.redactor.add(token);
  const api = new CloudflareClient({
    token,
    ...(env.COS_CLOUDFLARE_API ? { apiBase: env.COS_CLOUDFLARE_API } : {}),
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
  });
  let accountId = str(flags, "account") ?? env.CLOUDFLARE_ACCOUNT_ID;
  await api.verifyToken(accountId);
  if (!accountId) {
    const accounts = await api.listAccounts();
    if (accounts.length === 0) throw new CliError("The token cannot see any account.");
    if (accounts.length > 1 && (flags.yes || !io.interactive)) {
      throw new CliError("The token sees several accounts; pass --account <id>.");
    }
    const label = await choose(
      io,
      "Which account?",
      accounts.map((a) => `${a.name} (${a.id})`),
    );
    accountId = accounts.find((a) => label.endsWith(`(${a.id})`))?.id as string;
  }
  const source = releaseSource(flags, deps, product);
  return { ...source, api, accountId };
}

/**
 * A GitHub token from the environment (GITHUB_TOKEN, else GH_TOKEN), only to raise GitHub's rate
 * limit. Given to the redactor first, so nothing cos prints can show it.
 */
function githubToken(deps: Deps): string | undefined {
  const token = deps.env.GITHUB_TOKEN || deps.env.GH_TOKEN || undefined;
  if (token) deps.redactor.add(token);
  return token;
}

/** Where `product`'s releases come from (`--repo`, `--bundle-dir`, gh), without Cloudflare. */
export function releaseSource(flags: Flags, deps: Deps, product: HostDefinition): ReleaseSource {
  const { env } = deps;
  const repository = str(flags, "repo") ?? product.updateRepository;
  const github: GitHubOptions = {
    repository,
    product: product.id,
    ...(env.COS_GITHUB_API ? { apiBase: env.COS_GITHUB_API } : {}),
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
    ...(githubToken(deps) ? { token: githubToken(deps) as string } : {}),
  };
  const bundleDir = str(flags, "bundle-dir");
  if (flags.unverified && !bundleDir)
    throw new CliError("--unverified only applies to --bundle-dir");
  let extra: ExtraVerifier | undefined;
  if (!flags["no-gh"] && deps.ghVerifier) extra = deps.ghVerifier;
  const checksumsOnly = Boolean(flags["checksums-only"]);
  if (checksumsOnly) checksumsOnlyAllowed(flags, env, repository);
  if (flags["require-gh"] && !deps.ghVerifier) {
    throw new CliError("--require-gh: the GitHub CLI (gh) is not installed.");
  }
  return {
    product,
    github,
    repository,
    extra: checksumsOnly ? undefined : extra,
    ...(bundleDir ? { bundleDir } : {}),
    unverified: Boolean(flags.unverified),
    ...(checksumsOnly ? { checksumsOnly } : {}),
  };
}

/**
 * `--checksums-only` (stage 92 Part C, decision 10): a release with no build attestation, checked
 * by its SHA256SUMS alone, is taken only inside the repository that published it, where who can
 * push and release is the whole defence: GitHub Actions' GITHUB_REPOSITORY must be the release's.
 */
function checksumsOnlyAllowed(flags: Flags, env: Env, repository: string): void {
  if (flags["require-gh"]) throw new CliError("--checksums-only and --require-gh: give one");
  if (flags.unverified) throw new CliError("--checksums-only and --unverified: give one");
  if (!env.GITHUB_REPOSITORY || !sameRepository(env.GITHUB_REPOSITORY, repository)) {
    throw new CliError(
      `--checksums-only takes a release only from the repository this run is in: the release is ${repository}'s, and this run is ${env.GITHUB_REPOSITORY ? `in ${env.GITHUB_REPOSITORY}` : "not in a GitHub Actions run (no GITHUB_REPOSITORY)"}. A release of another repository is checked by its build attestation.`,
    );
  }
}

export async function verified(s: ReleaseSource, version: string, deps: Deps) {
  const local = s.bundleDir
    ? join(s.bundleDir, releaseAssetNames(s.product.id, version).bundle)
    : null;
  if (local && existsSync(local)) {
    // A release built locally or in the release workflow before publishing (--bundle-dir).
    deps.io.out(`Verifying the local bundle ${local}…`);
    const bytes = new Uint8Array(readFileSync(local));
    const sums = readFileSync(join(s.bundleDir as string, "SHA256SUMS"), "utf8");
    if (s.unverified) deps.io.err("  WARNING: --unverified: skipping the build attestation check.");
    const skipProvenance = s.unverified || Boolean(s.checksumsOnly);
    const { digest } = await verifyBundleBytes({
      bytes,
      product: s.product.id,
      version,
      sums,
      repository: s.repository,
      github: s.github,
      skipProvenance,
      ...(s.extra && !skipProvenance ? { extra: s.extra } : {}),
    });
    const bundle = await openBundle(bytes);
    if (bundle.manifest.version !== version) {
      throw new CliError(`${local} holds ${bundle.manifest.version}, not ${version}`);
    }
    if (bundle.manifest.product !== s.product.id) {
      throw new CliError(
        `${local} is a release of ${bundle.manifest.product}, not ${s.product.id}`,
      );
    }
    return { bundle, digest };
  }
  deps.io.out(`Downloading ${s.product.label} ${version} and verifying it…`);
  const release = await fetchVerifiedRelease(version, {
    ...s.github,
    ...(s.extra ? { extra: s.extra } : {}),
    ...(s.checksumsOnly ? { checksumsOnly: true } : {}),
  });
  deps.io.out(
    s.checksumsOnly
      ? `  sha256 ${release.digest} matches SHA256SUMS (${s.repository}, v${version}); --checksums-only: no build attestation is checked, as this run is in ${s.repository}`
      : `  sha256 ${release.digest} matches SHA256SUMS and its build attestation (${s.repository}, release workflow, v${version})${s.extra ? "; gh attestation verify passed" : ""}`,
  );
  return release;
}

function parseSecrets(
  flags: Flags,
  redactor: Redactor,
  appWorker: string,
): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const entry of flags.secret ?? []) {
    const match = /^(?:([\w-]+):)?([A-Z][A-Z0-9_]*)=(.*)$/s.exec(entry);
    if (!match) throw new CliError(`--secret expects NAME=VALUE or WORKER:NAME=VALUE`);
    const worker = match[1] ?? appWorker;
    out[worker] ??= {};
    (out[worker] as Record<string, string>)[match[2] as string] = match[3] as string;
    redactor.add(match[3]);
  }
  return out;
}

/** `--provider-key PROVIDER=KEY` entries. Keys go to the redactor before anything can print them. */
function parseProviderKeys(flags: Flags, redactor: Redactor): { provider: string; key: string }[] {
  const out: { provider: string; key: string }[] = [];
  for (const entry of (flags["provider-key"] as string[] | undefined) ?? []) {
    const match = /^([a-z0-9][a-z0-9-]*)=(.+)$/is.exec(entry);
    if (match?.[2]) redactor.add(match[2]);
    if (!match) throw new CliError("--provider-key expects PROVIDER=KEY, e.g. deepseek=…");
    out.push({ provider: (match[1] as string).toLowerCase(), key: match[2] as string });
  }
  return out;
}

/**
 * `--model-roles`: the AI_MODEL_ROLES value ("" for the shipped defaults), or undefined when not
 * given. A preset name, `default`, inline JSON, or a path to a JSON file. Checked against the
 * model registry here, so a typo fails the install instead of being ignored at run time.
 */
export function modelRolesChoice(flags: Flags): string | undefined {
  const raw = str(flags, "model-roles")?.trim();
  if (raw === undefined) return undefined;
  const isFile = raw !== "default" && !ROLE_PRESETS[raw] && !/^[[{]/.test(raw);
  if (isFile && !existsSync(raw)) {
    throw new CliError(
      `--model-roles: no preset or file "${raw}" (presets: ${Object.keys(ROLE_PRESETS).join(", ")}, or default)`,
    );
  }
  try {
    return modelRolesVar(isFile ? readFileSync(raw, "utf8") : raw);
  } catch (error) {
    if (error instanceof RoleLayerError) throw new CliError(`--model-roles: ${error.message}`);
    throw error;
  }
}

/** The registry provider a gateway provider slug stores a key for (`deepseek` → deepseek). */
function registryProvider(slug: string): string | undefined {
  return Object.values(PROVIDER_INFO).find((p) => p.gatewaySlug === slug && p.needsKey)?.id;
}

/** `--ai` / COS_AI: true, false, or undefined when neither says. */
export function aiChoice(flags: Flags, env: Env): boolean | undefined {
  const value = (str(flags, "ai") ?? env.COS_AI)?.trim().toLowerCase();
  if (value === undefined || value === "") return undefined;
  if (value === "on" || value === "true") return true;
  if (value === "off" || value === "false") return false;
  throw new CliError("--ai is on or off");
}

/**
 * `--location`: a location hint for the stores a first install creates (ADR 0580), `none` for no
 * hint, or undefined when not given.
 */
export function locationChoice(flags: Flags): LocationHint | "none" | undefined {
  const value = str(flags, "location")?.trim().toLowerCase();
  if (value === undefined || value === "") return undefined;
  if (value === "none" || isLocationHint(value)) return value;
  throw new CliError(
    `--location is none or a location hint: ${Object.keys(LOCATION_HINTS).join(", ")}`,
  );
}

/** What a hint is, in a line: "oc (Oceania)", or "none". */
export function describeLocation(hint: LocationHint | undefined): string {
  return hint ? `${hint} (${LOCATION_HINTS[hint]})` : "none";
}

function randomSecret(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

/** The fake payment provider's switch and its signing secret (issue #217, ADR 0485). */
const FAKE_PROVIDER_VAR = "PAYMENTS_FAKE_PROVIDER";
const FAKE_SECRET = "FAKE_WEBHOOK_SECRET";

/** Whether a gatekeeper's vars turn on its fake provider: payments' switch, or texts' (ADR 0672). */
function fakeProviderOn(vars: Record<string, string> | undefined): boolean {
  return vars?.[FAKE_PROVIDER_VAR] === "true" || vars?.TEXT_PROVIDER === "fake";
}

/**
 * Gives a gatekeeper that turns a fake provider on (payments', or texts', ADR 0672) its own
 * signing secret: generated once, when none is stored on the Worker and none is supplied (`--secret`), never printed (the
 * redactor hides it) and never written anywhere but the Worker. Later deploys keep the stored one
 * (`keep_bindings`). The default secret is public, so without this the fake runs on localhost
 * only. Which environments may turn the fake on is cos deploy's check (a live one may not).
 * Also drops a plain var of the same name an older deployment state carried: it is a secret now.
 */
export function generateFakePaymentsSecrets(
  manifest: { workers: { name: string; secrets?: { name: string }[] }[] },
  gatekeepers: string[],
  vars: Record<string, Record<string, string>>,
  secrets: Record<string, Record<string, string>>,
  stored: Map<string, string[]>,
  redactor: { add(value: string): void },
): void {
  for (const name of gatekeepers) {
    const worker = manifest.workers.find((w) => w.name === name);
    if (!worker?.secrets?.some((s) => s.name === FAKE_SECRET)) continue;
    if (vars[name] && FAKE_SECRET in vars[name]) {
      const { [FAKE_SECRET]: _plain, ...rest } = vars[name];
      vars[name] = rest;
    }
    if (!fakeProviderOn(vars[name])) continue;
    if (stored.get(name)?.includes(FAKE_SECRET) || secrets[name]?.[FAKE_SECRET]) continue;
    const secret = randomSecret();
    redactor.add(secret);
    secrets[name] = { ...secrets[name], [FAKE_SECRET]: secret };
  }
}

export async function latestVersion(s: ReleaseSource, channel: Channel): Promise<string> {
  const releases = await listReleases(channel, s.github);
  const latest = releases[0];
  if (!latest) throw new CliError(`No ${channel} release is published in ${s.repository} yet.`);
  return latest.version;
}

// ---- install ------------------------------------------------------------------------------------

/**
 * The database a deployment's state is in: the release product's, or a client product's (`cos
 * deploy` passes `--database`, issue #155).
 */
function deploymentDatabase(flags: Flags, s: Session): string {
  return str(flags, "database") ?? s.product.names.database;
}

/**
 * The names a first install deploys with, when they are not the release's (`--names`, a JSON
 * `{ workers, resources }` of release name → deployed name, which `cos deploy` passes for a
 * client product, issue #155). They go into the deployment state's maps (ADR 0193), so the
 * verified release is deployed unchanged, and upgrades keep them. Ignored for a deployment that
 * exists: nothing deployed is renamed.
 */
function firstInstallNames(flags: Flags): {
  workers: Record<string, string>;
  resources: Record<string, string>;
} {
  const text = str(flags, "names");
  if (!text) return { workers: {}, resources: {} };
  const parsed = JSON.parse(text) as {
    workers?: Record<string, string>;
    resources?: Record<string, string>;
  };
  const ok = (map: unknown) =>
    map === undefined ||
    (typeof map === "object" &&
      map !== null &&
      Object.values(map).every((v) => typeof v === "string" && /^[a-z0-9-]+$/.test(v)));
  if (!ok(parsed.workers) || !ok(parsed.resources))
    throw new CliError("--names is { workers, resources } of names");
  return { workers: parsed.workers ?? {}, resources: parsed.resources ?? {} };
}

/**
 * Refuses a single-client command on a host of many clients' deployment (review of #544): it
 * would write the state again without `fleet`, and the next upload would drop the registry, the
 * client databases' bindings and the per-client email sending. Before anything is written.
 */
function refuseFleet(
  state: DeploymentState | null,
  command: "install" | "upgrade" | "uninstall" | "rollback",
): void {
  if (!state?.fleet) return;
  const instead: Record<typeof command, string> = {
    install: `Use cos fleet install --env ${state.fleet.environment}.`,
    upgrade: `Use cos fleet upgrade --env ${state.fleet.environment}.`,
    // Deleting the registry and every resource the clients share is no command's (review of #544).
    uninstall:
      "It would delete the registry and every resource the clients share: nothing was deleted. Remove clients with cos client remove.",
    rollback: `A failed fleet update is undone by cos fleet upgrade --env ${state.fleet.environment} itself: nothing was restored.`,
  };
  throw new CliError(
    `This deployment is a host of many clients (${state.fleet.environment}): cos ${command} is for a single-client one. ${instead[command]}`,
  );
}

/**
 * The product whose deployment database this is, by its name: the product's `names.database`,
 * or that with `-staging` (a fleet's staging). The product asked for first, then every known one;
 * the default product when none matches (a client product's own names, `cos deploy`'s
 * `--database`, run the default product's release).
 */
export function productOfDatabase(
  database: string,
  asked: HostDefinition,
  deps: Pick<Deps, "products">,
): string {
  const known = deps.products ?? { all: hosts, default: DEFAULT_HOST };
  const named = (p: HostDefinition) =>
    database === p.names.database || database === `${p.names.database}-staging`;
  if (named(asked)) return asked.id;
  return Object.values(known.all).find(named)?.id ?? known.default;
}

/**
 * Refuses a command for another product than the one the deployment runs (review of #553):
 * `--database` can point any product's command at any deployment, and an upgrade of it from
 * another product's release made a second set of Workers and stores beside it. A state written
 * before the product was recorded is the product whose database it was found in (`database`:
 * its own name, or with `-staging`), else the default product's (re-review of #553); it gains the
 * field at its next install re-run or upgrade. Before anything is written or made.
 */
export function refuseOtherProduct(
  state: DeploymentState | null | undefined,
  product: HostDefinition,
  deps: Pick<Deps, "products">,
  database: string,
): void {
  if (!state) return;
  const recorded = state.product ?? productOfDatabase(database, product, deps);
  if (recorded === product.id) return;
  throw new CliError(
    `This deployment runs ${recorded}, not ${product.id}: nothing was changed. Run the command with --host ${recorded}.`,
  );
}

export async function install(flags: Flags, deps: Deps): Promise<number> {
  const { io } = deps;
  const s = await session(flags, deps);
  // On D1 or on Postgres (stage 67 step 12): found by the same name either way.
  const existing = await findDeployment(
    s.api,
    s.accountId,
    deploymentDatabase(flags, s),
    deps,
    flags,
    { fleet: false },
  );
  const found = existing?.state ?? null;
  refuseFleet(found, "install");
  refuseOtherProduct(found, s.product, deps, deploymentDatabase(flags, s));
  // A deployment's kind is what it is; a new one goes on Postgres when asked (--postgres or
  // COS_DATABASE_URL), else on D1 until the switch.
  const onPostgres = existing ? existing.kind === "postgres" : postgresWanted(flags, deps);
  if (existing?.kind === "d1" && flags.postgres) {
    throw new CliError(
      "This deployment is on D1, and a deployment is never moved to Postgres (its data is not carried over, stage 67 decision 11): nothing was changed. Install a new one on Postgres under another name (--database), or run without --postgres.",
    );
  }
  if (existing?.kind === "d1" && deps.env.COS_DATABASE_URL?.trim()) {
    io.out(`This deployment is on D1: ${DATABASE_URL_ENV} is not used.`);
  }
  const names = found ? null : firstInstallNames(flags);
  const channelFlag = str(flags, "channel");
  if (channelFlag && !CHANNELS.includes(channelFlag as Channel))
    throw new CliError("--channel is stable or beta");
  const channel = (channelFlag as Channel | undefined) ?? found?.channel ?? "stable";
  const version = str(flags, "version") ?? found?.version ?? (await latestVersion(s, channel));
  if (found && compareVersions(version, found.version) > 0) {
    throw new CliError(
      `${s.product.label} ${found.version} is already installed here. Run \`cos upgrade --version ${version}\` to update it.`,
    );
  }
  if (found)
    io.out(
      `Found an existing install (${found.version}); re-running it to repair anything missing.`,
    );
  // A client's export from a host of many clients, installed here (stage 66 step 7, criterion
  // 13): checked whole before anything is made, and only into a new install.
  const importDir = str(flags, "import");
  if (importDir && found) {
    throw new CliError("--import makes a new install: this account has one already");
  }
  const folder = importDir
    ? (await import("./fleet/clients.ts")).readExportFolder(importDir)
    : null;
  // On Postgres: the connection string (a secret input: COS_DATABASE_URL or asked hidden, never a
  // flag), parsed for Hyperdrive, and the database the state, the schema and the migrations are in.
  let postgres: { origin: HyperdriveOrigin; database: DeploymentDatabase; name: string } | null =
    null;
  if (onPostgres) {
    if (folder) {
      throw new CliError("--import brings an export into a D1 install: not one on Postgres yet");
    }
    const url =
      existing?.kind === "postgres"
        ? existing.url
        : await databaseUrl(deps, flags, "An install on Postgres");
    const origin = originOf(url);
    postgres = {
      origin,
      database:
        existing?.kind === "postgres"
          ? existing.database
          : await openDeploymentDatabase(url, { fleet: false }, deps),
      name: existing?.kind === "postgres" ? existing.hyperdrive.name : deploymentDatabase(flags, s),
    };
  }
  const { bundle, digest } = await verified(s, version, deps);
  const manifest = bundle.manifest;
  if (postgres && !hasPostgresFiles(manifest)) {
    throw new CliError(
      `${manifest.productLabel} ${version} carries no Postgres baseline: it cannot be installed on Postgres. Nothing was changed.`,
    );
  }
  const previous = found;
  const app = manifest.workers.find((w) => w.role === "app");
  if (!app) throw new CliError("The release has no app Worker.");

  // Hostname.
  let hostnameMode: DeploymentState["hostnameMode"] = previous?.hostnameMode ?? "workers.dev";
  let hostname = previous?.hostname;
  let zoneId = previous?.zoneId;
  if (!previous) {
    let choice = str(flags, "hostname");
    if (!choice && io.interactive && !flags.yes) {
      choice = await io.ask(
        "Hostname (workers.dev, or e.g. crm.example.com on one of your zones)",
        {
          default: "workers.dev",
        },
      );
    }
    if (!choice || choice === "workers.dev") {
      hostname = await workersDevHostname(
        s.api,
        s.accountId,
        names?.workers[app.name] ?? app.name,
        deploymentDatabase(flags, s),
      );
    } else {
      hostnameMode = "custom";
      hostname = choice.toLowerCase();
      const zones = await s.api.listZones(s.accountId);
      const zoneName = str(flags, "zone");
      const zone = zoneName
        ? zones.find((z) => z.name === zoneName)
        : zones
            .filter((z) => hostname === z.name || hostname?.endsWith(`.${z.name}`))
            .sort((a, b) => b.name.length - a.name.length)[0];
      if (!zone) throw new CliError(`No active zone in this account covers ${hostname}.`);
      zoneId = zone.id;
    }
  }
  if (!hostname) throw new CliError("No hostname.");

  // Identity adapter.
  let identity =
    previous?.identityProvider ?? (str(flags, "identity") as DeploymentState["identityProvider"]);
  if (!identity) {
    identity =
      io.interactive && !flags.yes
        ? ((await choose(
            io,
            "Sign-in:",
            ["better-auth", "cloudflare-access"],
            "better-auth",
          )) as DeploymentState["identityProvider"])
        : "better-auth";
  }
  if (identity !== "better-auth" && identity !== "cloudflare-access") {
    throw new CliError("--identity is better-auth or cloudflare-access");
  }

  // Where new stores are made (ADR 0580): a location hint sent when the D1 database and the R2
  // buckets are created, chosen at the first install. An install that exists keeps what it was
  // made with: a database or a bucket cannot be moved by a setting, so nothing is sent to one.
  const locationFlag = locationChoice(flags);
  let locationHint: LocationHint | undefined = previous?.locationHint;
  if (!previous) {
    let choice = locationFlag;
    if (choice === undefined && io.interactive && !flags.yes) {
      choice = (await choose(
        io,
        "Data location hint for the new database and file bucket (a preference Cloudflare follows where it can, not a guarantee; oc is Oceania):",
        ["none", ...Object.keys(LOCATION_HINTS)],
        "none",
      )) as LocationHint | "none";
    }
    locationHint = choice === undefined || choice === "none" ? undefined : choice;
  } else if (
    locationFlag !== undefined &&
    (locationFlag === "none" ? undefined : locationFlag) !== previous.locationHint
  ) {
    io.out(
      `Location: this host exists, made with location hint ${describeLocation(previous.locationHint)}. Its database and file buckets stay where Cloudflare put them: a setting cannot move them (moving one is an export into a new install). --location ${locationFlag} changes nothing here.`,
    );
  }

  // Gatekeepers.
  const optional = manifest.workers.filter((w) => w.optional);
  const requested = (str(flags, "gatekeepers") ?? "")
    .split(",")
    .map((g) => g.trim())
    .filter(Boolean)
    .map((g) =>
      g.startsWith(s.product.names.gatekeeperPrefix)
        ? g
        : `${s.product.names.gatekeeperPrefix}${g}`,
    );
  for (const name of requested) {
    if (!optional.some((w) => w.name === name)) throw new CliError(`Unknown gatekeeper ${name}.`);
  }
  const gatekeepers = [...new Set([...(previous?.gatekeepers ?? []), ...requested])].sort();

  // In-app AI (Workers AI + Vectorize): on unless turned off, now or by an earlier install.
  const ai = aiChoice(flags, deps.env) ?? previous?.ai ?? true;
  // AI Gateway: the one chosen now or before; by default one named after the install.
  const gatewayFlag = str(flags, "ai-gateway")?.trim();
  if (
    gatewayFlag !== undefined &&
    gatewayFlag !== "off" &&
    !/^[a-z0-9][a-z0-9-_]{0,63}$/i.test(gatewayFlag)
  ) {
    throw new CliError("--ai-gateway is a gateway id (letters, digits, - and _) or off");
  }
  const aiGateway: DeploymentState["aiGateway"] =
    gatewayFlag === "off" ? false : (gatewayFlag ?? previous?.aiGateway);
  const providerKeys = parseProviderKeys(flags, deps.redactor);
  if (providerKeys.length && (!ai || aiGateway === false)) {
    throw new CliError("--provider-key stores keys in AI Gateway: it needs AI and a gateway on");
  }
  const modelRoles = modelRolesChoice(flags);
  if (modelRoles && !ai) throw new CliError("--model-roles needs in-app AI on (--ai on)");

  // Secrets: values only for what this run sets; stored ones are kept.
  const secrets = parseSecrets(flags, deps.redactor, app.name);
  secrets[app.name] ??= {};
  const appSecrets = secrets[app.name] as Record<string, string>;
  if (folder) {
    // The client's own secrets, so its staff and customers stay signed in (never printed).
    const { exportedAppSecrets } = await import("./fleet/install-import.ts");
    const exported = exportedAppSecrets(folder);
    for (const [name, value] of Object.entries(exported.secrets)) {
      deps.redactor.add(value);
      appSecrets[name] ??= value;
    }
    if (exported.leftOut.length) {
      io.out(
        `  not set from the export (not a single-client Worker secret): ${exported.leftOut.join(", ")}`,
      );
    }
  }
  const scripts = new Set((await s.api.listScripts(s.accountId)).map((sc) => sc.id));
  // Secrets are on the Worker as deployed, which a client product names (issue #155): looking
  // under the release's name would find none and make a new staff secret on every deploy.
  const deployedAs = (name: string) => (previous?.workerNames ?? names?.workers)?.[name] ?? name;
  const appSet = scripts.has(deployedAs(app.name))
    ? await s.api.listSecrets(s.accountId, deployedAs(app.name))
    : [];
  if (!appSet.includes("BETTER_AUTH_SECRET") && !appSecrets.BETTER_AUTH_SECRET) {
    appSecrets.BETTER_AUTH_SECRET = randomSecret();
    deps.redactor.add(appSecrets.BETTER_AUTH_SECRET);
  }
  appSecrets.BETTER_AUTH_URL ??= `https://${hostname}`;
  // Signing at the desk (stage 44 step 6, ADR 0649): the desk origin is `desk.` before a custom
  // domain (deploy.ts adds it and sets DESK_HOSTNAME); its codes, device credentials and session
  // tokens are kept under their own secret, made once per deployment, never another's.
  if (hostnameMode === "custom" && !appSet.includes(DESK_SECRET) && !appSecrets[DESK_SECRET]) {
    let secret = randomSecret();
    while (secret === appSecrets.BETTER_AUTH_SECRET) secret = randomSecret();
    appSecrets[DESK_SECRET] = secret;
    deps.redactor.add(secret);
  }
  // Customer sign-in on the company's web app (ADR 0421), set by `cos deploy` for a product with
  // a web app (ADR 0450): CUSTOMER_AUTH_URL is the web app's origin; CUSTOMER_AUTH_SECRET is
  // generated once per deployment, never printed or written anywhere but the Worker, and never
  // changed by a later deploy unless --rotate-customer-auth-secret says so.
  const customerAuthUrl = str(flags, "customer-auth-url");
  if (customerAuthUrl !== undefined) {
    if (!/^https?:\/\/[^/]+$/.test(customerAuthUrl)) {
      throw new CliError("--customer-auth-url is the web app's origin, https://host");
    }
    if (
      flags["rotate-customer-auth-secret"] ||
      (!appSet.includes(CUSTOMER_SECRET) && !appSecrets[CUSTOMER_SECRET])
    ) {
      let secret = randomSecret();
      while (secret === appSecrets.BETTER_AUTH_SECRET) secret = randomSecret();
      appSecrets[CUSTOMER_SECRET] = secret;
      deps.redactor.add(secret);
    }
  }
  const updateToken =
    str(flags, "update-token") ??
    (flags["store-update-token"]
      ? (str(flags, "token") ?? deps.env.CLOUDFLARE_API_TOKEN)
      : undefined);
  if (updateToken) {
    deps.redactor.add(updateToken);
    appSecrets.COS_UPDATE_TOKEN = updateToken;
  }
  const aiAdminToken = str(flags, "ai-admin-token") ?? deps.env.COS_AI_ADMIN_TOKEN;
  if (aiAdminToken) {
    deps.redactor.add(aiAdminToken);
    appSecrets.CLOUDFLARE_API_TOKEN = aiAdminToken;
  }
  if (identity === "cloudflare-access") {
    for (const name of ["CF_ACCESS_TEAM_DOMAIN", "CF_ACCESS_AUD"]) {
      if (appSecrets[name] || appSet.includes(name)) continue;
      if (flags.yes || !io.interactive)
        throw new CliError(`Cloudflare Access needs --secret ${name}=…`);
      appSecrets[name] = await io.ask(
        name === "CF_ACCESS_AUD" ? "Access application AUD tag" : "Access team domain",
      );
    }
  }
  // The secrets already stored on each chosen gatekeeper, as deployed.
  const gatekeeperSet = new Map<string, string[]>();
  for (const name of gatekeepers) {
    const worker = manifest.workers.find((w) => w.name === name);
    const set = scripts.has(deployedAs(name))
      ? await s.api.listSecrets(s.accountId, deployedAs(name))
      : [];
    gatekeeperSet.set(name, set);
    for (const secret of worker?.secrets ?? []) {
      if (!secret.required || set.includes(secret.name) || secrets[name]?.[secret.name]) continue;
      if (flags.yes || !io.interactive) {
        throw new CliError(`${name} needs --secret ${name}:${secret.name}=…`);
      }
      const value = await io.ask(
        `${name} ${secret.name}${secret.description ? ` (${secret.description})` : ""}`,
        {
          secret: true,
        },
      );
      deps.redactor.add(value);
      secrets[name] = { ...secrets[name], [secret.name]: value };
    }
  }

  let vars: DeploymentState["vars"] = { ...(previous?.vars ?? {}) };
  if (identity !== "better-auth")
    vars[app.name] = { ...vars[app.name], IDENTITY_PROVIDER: identity };
  if (modelRoles !== undefined) {
    // Per deployment, in the deployment state: upgrades keep it (ADR 0192).
    vars = withDeploymentVar(vars, manifest, MODEL_ROLES_VAR, modelRoles);
  }
  // A client repo's deploy (stage 24, ADR 0422): the packs its product lists, the org's own
  // extensions pinned by hash and its bespoke product's menu pinned by hash (stage 81 step 6). Set
  // as given, "" included (no packs, none pinned); kept by upgrades.
  for (const [flag, name] of [
    ["packs", PACKS_VAR],
    ["org-extensions", ORG_EXTENSIONS_VAR],
    ["product-definition", PRODUCT_DEFINITION_VAR],
  ] as const) {
    const value = str(flags, flag);
    if (value === undefined) continue;
    for (const worker of varWorkers(manifest, name))
      vars[worker] = { ...vars[worker], [name]: value };
  }
  if (customerAuthUrl !== undefined) {
    vars[app.name] = { ...vars[app.name], CUSTOMER_AUTH_URL: customerAuthUrl };
  }
  // The mobile app staff sign in to through the system browser (ADR 0451, ADR 0455): the
  // redirects a sign-in may be sent back to, set by cos deploy from product.ts.
  const nativeRedirects = str(flags, "native-redirect-uris");
  if (nativeRedirects !== undefined) {
    vars[app.name] = { ...vars[app.name], NATIVE_REDIRECT_URIS: nativeRedirects };
  } else if (vars[app.name]?.NATIVE_REDIRECT_URIS === undefined) {
    // A plain install (the CRM's own installer): the platform's command-line door, `cos content
    // import`'s browser sign-in on this computer (ADR 0457). One set by hand is kept.
    vars[app.name] = { ...vars[app.name], NATIVE_REDIRECT_URIS: "http://127.0.0.1/cos-sign-in" };
  }
  // A client product's gatekeeper settings (ADR 0452): plain vars the gatekeeper declares, by
  // the release's Worker name, checked by cos deploy against the manifest. Kept by upgrades.
  const gatekeeperVars = str(flags, "gatekeeper-vars");
  if (gatekeeperVars !== undefined) {
    const parsed = JSON.parse(gatekeeperVars) as Record<string, Record<string, string>>;
    for (const [worker, values] of Object.entries(parsed)) {
      if (!manifest.workers.some((w) => w.name === worker && w.role === "gatekeeper")) {
        throw new CliError(`--gatekeeper-vars names ${worker}, not a gatekeeper of this release`);
      }
      vars[worker] = { ...vars[worker], ...values };
    }
  }
  generateFakePaymentsSecrets(manifest, gatekeepers, vars, secrets, gatekeeperSet, deps.redactor);
  const sendEmailFlag = str(flags, "send-email");
  const sendEmail: DeploymentState["sendEmail"] = {
    ...(previous?.sendEmail ?? {}),
    ...(sendEmailFlag ? (JSON.parse(sendEmailFlag) as DeploymentState["sendEmail"]) : {}),
  };
  // A client product's label (issue #155): every surface that shows the product's name reads it.
  const label = str(flags, "label");
  if (label !== undefined) {
    // Under both names for one release (stage 81 step 3): a release before the rename reads only
    // the old one, and a client repository may pin one.
    for (const name of [CLIENT_NAME_VAR, RENAMED_CLIENT_NAME_VAR]) {
      for (const worker of varWorkers(manifest, name)) {
        vars[worker] = { ...vars[worker], [name]: label };
      }
    }
  }
  if (aiGateway === false) {
    // Turned off: clear a gateway an earlier install set.
    for (const [worker, values] of Object.entries(vars)) {
      if (values.AI_GATEWAY_ID === undefined && values.AI_GATEWAY_REST === undefined) continue;
      // Workers AI goes back to the binding, unchanged (ADR 0330).
      const { AI_GATEWAY_ID: _gone, AI_GATEWAY_REST: _rest, ...rest } = values;
      vars[worker] = rest;
    }
  }

  io.out(
    `\nInstalling ${s.product.label} ${version} into account ${s.accountId} at https://${hostname}`,
  );
  if (!ai) io.out("In-app AI is off (--ai off): no Workers AI or Vectorize bindings.");
  if (!previous && locationHint) {
    io.out(
      `Location hint: ${describeLocation(locationHint)}, sent when the D1 database and R2 buckets are created. Cloudflare follows it where it can; it is not a guarantee of where data is kept, and KV, queues, Vectorize and logs take no hint.`,
    );
  }
  io.out("Resources:");
  // On Postgres, first the Hyperdrive configuration (made or adopted by the deployment's database
  // name, pointed at the origin): with it in the state no D1 database is made or bound.
  let postgresState: DeploymentState["postgres"];
  if (postgres) {
    const hyperdrive = await provisionHyperdrive(
      s.api,
      s.accountId,
      postgres.name,
      postgres.origin,
      (l) => io.out(l),
    );
    const placement = placementFor(postgres.origin);
    postgresState = {
      hyperdrive: { id: hyperdrive.id, name: hyperdrive.name },
      schema: previous?.postgres?.schema ?? SINGLE_CLIENT_SCHEMA,
      ...(placement ? { placement } : {}),
    };
  }
  // The same function an upgrade runs: a re-run makes what a newer release added, named as the
  // host's other resources are.
  const provisioned = await provisionDeployment(
    s.api,
    manifest,
    {
      accountId: s.accountId,
      gatekeepers,
      ai,
      resources: previous?.resources ?? {},
      resourceNames: previous?.resourceNames ?? names?.resources,
      locationHint,
      ...(postgresState ? { postgres: postgresState } : {}),
    },
    { log: (l) => io.out(l) },
  );
  const resources = provisioned.resources;
  const base: DeploymentState = {
    product: manifest.product,
    version,
    accountId: s.accountId,
    hostname,
    hostnameMode,
    ...(zoneId ? { zoneId } : {}),
    identityProvider: identity,
    channel,
    gatekeepers,
    ai,
    ...(aiGateway !== undefined ? { aiGateway } : {}),
    ...(previous?.aiGatewayCreated ? { aiGatewayCreated: true } : {}),
    ...(previous?.aiGatewayTokenId ? { aiGatewayTokenId: previous.aiGatewayTokenId } : {}),
    ...(previous?.aiGatewayTokenWorkersAi ? { aiGatewayTokenWorkersAi: true } : {}),
    workerNames: previous?.workerNames ?? names?.workers ?? {},
    ...(provisioned.resourceNames && Object.keys(provisioned.resourceNames).length
      ? { resourceNames: provisioned.resourceNames }
      : {}),
    vars,
    ...(sendEmail && Object.keys(sendEmail).length ? { sendEmail } : {}),
    ...(locationHint ? { locationHint } : {}),
    ...(postgresState ? { postgres: postgresState } : {}),
    resources,
    bundleDigest: digest,
    installedAt: previous?.installedAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (ai && aiGateway !== false) io.out("AI Gateway:");
  const suppliedToken = Object.values(secrets).find((v) => v[GATEWAY_TOKEN_SECRET])?.[
    GATEWAY_TOKEN_SECRET
  ];
  const gateway = await provisionAiGateway({
    api: s.api,
    manifest,
    state: base,
    ...(suppliedToken ? { token: suppliedToken } : {}),
    log: (l) => io.out(l),
  });
  for (const values of Object.values(gateway.secrets)) {
    for (const value of Object.values(values)) deps.redactor.add(value);
  }
  Object.assign(secrets, mergeSecrets(secrets, gateway.secrets));
  const state: DeploymentState = { ...base, vars: gateway.vars, ...gateway.state };
  if (providerKeys.length) {
    if (!gateway.gatewayId) {
      throw new CliError("--provider-key: no AI Gateway could be set up (see the warning above).");
    }
    for (const { provider, key } of providerKeys) {
      const slug = gatewayProviderSlug(manifest, provider);
      await s.api.setGatewayProviderKey(s.accountId, gateway.gatewayId, slug, key);
      io.out(`  provider key ${slug}: stored in AI Gateway ${gateway.gatewayId} (BYOK)`);
      // Tell the model registry the gateway holds this provider's key (AI_GATEWAY_BYOK).
      const registry = registryProvider(slug);
      if (registry) state.vars = withByokProvider(state.vars, manifest, registry);
      // TypeSafe's key is the judge's, not a model role's (ADR 0230): JUDGE_BYOK turns it on.
      if (slug === JUDGE_GATEWAY_PROVIDER) {
        state.vars = withDeploymentVar(state.vars, manifest, JUDGE_BYOK_VAR, "true");
      }
    }
  }
  if (modelRoles !== undefined) {
    const name = str(flags, "model-roles")?.trim() ?? "";
    const what = !modelRoles ? "the shipped defaults" : ROLE_PRESETS[name] ? name : "custom JSON";
    const on = varWorkers(manifest, MODEL_ROLES_VAR).join(" and ");
    io.out(`Model roles (${MODEL_ROLES_VAR} on ${on}): ${what}`);
  }
  const databaseId = postgres ? "" : databaseIdOf(manifest, resources);
  if (folder) {
    const imports = await import("./fleet/install-import.ts");
    io.out(`Importing ${folder.manifest.client}'s export:`);
    await imports.importIntoD1({
      api: s.api,
      accountId: s.accountId,
      databaseId,
      bundle,
      folder,
      log: (l) => io.out(l),
    });
    await imports.importFiles({
      api: s.api,
      accountId: s.accountId,
      bucket: imports.filesBucketOf(manifest, resources),
      folder,
      log: (l) => io.out(l),
    });
  }
  io.out("Core migrations:");
  let applied: string[];
  if (postgres) {
    // Ready before any Worker takes traffic: the schema from the baseline (or found), then the
    // migrations after it in one transaction, then the state, all in the database itself.
    await postgres.database.prepare(bundle, (l) => io.out(l));
    applied = await postgres.database.migrate(bundle, (l) => io.out(l));
  } else {
    applied = await applyBundleMigrations(
      bundle,
      d1ApiMigrations(s.api, s.accountId, databaseId),
      (l) => io.out(l),
    );
  }
  if (!applied.length) io.out("  up to date");
  if (postgres) await postgres.database.writeState(state);
  else await writeDeploymentState(s.api, databaseId, state);
  io.out("Workers:");
  for (const [worker, values] of Object.entries(secrets)) {
    if (Object.keys(values).length)
      io.out(`  setting secrets on ${worker}: ${Object.keys(values).sort().join(", ")}`);
  }
  const result = await deployWorkers({ api: s.api, bundle, state, secrets, log: (l) => io.out(l) });
  // A gateway token this run replaced (ADR 0330) is deleted only now that the new one is deployed.
  await retireGatewayToken(s.api, s.accountId, gateway.retiredTokenId, (l) => io.out(l));
  if (flags.wait) {
    io.out("Waiting for /api/health…");
    await healthSmoke(hostname, version, {
      // A new workers.dev address is not served everywhere at once: wait until it answers
      // steadily (about half a minute of good answers), for up to three minutes.
      settle: INSTALL_HEALTH_SETTLE,
      attempts: INSTALL_HEALTH_ATTEMPTS,
      ...(deps.fetch ? { fetch: deps.fetch } : {}),
      ...(deps.env.COS_HEALTH_ORIGIN ? { origin: deps.env.COS_HEALTH_ORIGIN } : {}),
      ...(deps.smokeDelayMs !== undefined ? { delayMs: deps.smokeDelayMs } : {}),
    });
  }
  io.out(`\nDone. ${s.product.label} ${version} is at ${result.url}`);
  io.out(`Open ${result.url}/setup to create the first admin and finish setting up.`);
  if (!updateToken) {
    io.out(
      "Updates: run `npx @composable-os/cli upgrade` (or store a token with --update-token for Settings → Updates).",
    );
  }
  return 0;
}

/** Good /api/health answers in a row an install waits for (`healthSmoke`'s settle). */
const INSTALL_HEALTH_SETTLE = 10;
const INSTALL_HEALTH_ATTEMPTS = 60;

// ---- upgrade ------------------------------------------------------------------------------------

/**
 * The installed deployment, on D1 or on Postgres. On Postgres `database` is where its state, runs
 * and migrations are (the connection string asked for to reach it); on D1 it is absent and the
 * REST API is used as before.
 */
async function locate(s: Session, flags: Flags, deps: Deps) {
  const located = await findDeployment(
    s.api,
    s.accountId,
    deploymentDatabase(flags, s),
    deps,
    flags,
    { fleet: false },
  );
  if (!located?.state) {
    throw new CliError(
      `No ${s.product.label} installed from a release was found in this account. Run \`npx @composable-os/cli install\` first.`,
    );
  }
  refuseOtherProduct(located.state, s.product, deps, deploymentDatabase(flags, s));
  return {
    databaseId: located.databaseId,
    state: located.state,
    database: located.kind === "postgres" ? located.database : undefined,
  };
}

/** The migrations the update in a run record applied (on Postgres, kept in its preflight). */
function printPreflight(io: Io, result: PreflightResult) {
  io.out(`Preflight ${result.from ?? "?"} → ${result.to}: ${result.ok ? "OK" : "BLOCKED"}`);
  io.out(`  migrations: ${result.migrations.length ? result.migrations.join(", ") : "none"}`);
  const gk = result.gatekeepers;
  if (gk.added.length || gk.changed.length || gk.removed.length) {
    io.out(
      `  gatekeepers: +${gk.added.join(",") || "-"} ~${gk.changed.join(",") || "-"} -${gk.removed.join(",") || "-"}`,
    );
  }
  for (const secret of result.secrets) {
    io.out(
      `  secret ${secret.worker} ${secret.name}${secret.required ? " (required)" : ""}: ${secret.set === null ? "?" : secret.set ? "set" : "not set"}`,
    );
  }
  for (const extension of result.extensions) {
    io.out(
      `  extension ${extension.id}: contract ${extension.contractVersion} ${extension.compatible ? "ok" : "INCOMPATIBLE"}`,
    );
  }
  for (const w of result.warnings) io.out(`  note: ${w.message}`);
  for (const b of result.blockers) io.err(`  blocked: ${b.message}`);
}

async function currentManifest(s: Session, version: string) {
  try {
    return await fetchReleaseManifest(await getRelease(version, s.github), s.github);
  } catch {
    return null;
  }
}

export async function upgrade(flags: Flags, deps: Deps): Promise<number> {
  const { io } = deps;
  const s = await session(flags, deps);
  const { databaseId, state: found, database } = await locate(s, flags, deps);
  refuseFleet(found, "upgrade");
  const locationFlag = locationChoice(flags);
  if (locationFlag !== undefined) {
    io.out(
      `Location: an upgrade never changes where data is stored. This host was made with location hint ${describeLocation(found.locationHint)}; its database and file buckets stay where they are (moving one is an export into a new install). --location changes nothing.`,
    );
  }
  const channel = found.channel;
  const target = str(flags, "version") ?? (await latestVersion(s, channel));
  if (compareVersions(target, found.version) <= 0) {
    io.out(
      `${s.product.label} ${found.version} is installed; nothing newer on the ${channel} channel.`,
    );
    return 0;
  }
  // On Postgres (stage 67 step 12) there is no bookmark: the provider's backup comes first, and
  // without the confirmation nothing is read further or changed.
  let backupTaken = Boolean(flags["backup-taken"]);
  if (database && !backupTaken && (flags.yes || !io.interactive)) {
    throw new CliError(
      `${BACKUP_NEEDED} Run again with --backup-taken once it is. Nothing was changed.`,
    );
  }
  const release = await verified(s, target, deps);
  const state = found;
  const secretsSet: Record<string, string[]> = {};
  const scripts = new Set((await s.api.listScripts(s.accountId)).map((x) => x.id));
  for (const worker of release.bundle.manifest.workers) {
    const deployed = state.workerNames[worker.name] ?? worker.name;
    if (scripts.has(deployed))
      secretsSet[worker.name] = await s.api.listSecrets(s.accountId, deployed);
  }
  let result = preflight({
    currentVersion: state.version,
    current: await currentManifest(s, state.version),
    target: release.bundle.manifest,
    // On Postgres the release's SQLite migrations are not this database's: its own are compared
    // below.
    appliedMigrations: database
      ? release.bundle.manifest.migrations.map((m) => m.name)
      : await appliedMigrationsViaApi(s.api, s.accountId, databaseId),
    extensions: database
      ? await database.installedExtensions()
      : await installedExtensionsViaApi(s.api, s.accountId, databaseId),
    installedGatekeepers: state.gatekeepers,
    secretsSet,
  });
  if (database) {
    const plan = postgresMigrationPlan(release.bundle, await database.appliedMigrations());
    const blockers = plan.unknown.length
      ? [
          ...result.blockers,
          {
            code: "database_newer" as const,
            message: `The database has migrations ${target} does not know (${plan.unknown.join(", ")}); it is newer than this release.`,
          },
        ]
      : result.blockers;
    result = { ...result, migrations: plan.pending, blockers, ok: blockers.length === 0 };
  }
  printPreflight(io, result);
  if (!result.ok) return 1;
  if (!flags.yes && io.interactive) {
    const answer = await io.ask(`Update ${state.version} → ${target}? (yes/no)`, { default: "no" });
    if (answer.toLowerCase() !== "yes") return 1;
  }
  if (database && !backupTaken) {
    const answer = await io.ask(BACKUP_QUESTION, { default: "no" });
    if (answer.toLowerCase() !== "yes") {
      io.err(`${BACKUP_NEEDED} Nothing was changed.`);
      return 1;
    }
    backupTaken = true;
  }
  const saveRun = (record: RunRecord) =>
    database ? database.saveRun(record) : saveRunViaApi(s.api, s.accountId, databaseId, record);
  const run: RunRecord = {
    id: newRunId(),
    kind: "update",
    from_version: state.version,
    to_version: target,
    status: "running",
    step: null,
    bookmark: null,
    bundle_digest: release.digest,
    preflight: JSON.stringify(result),
    error: null,
    started_by: null,
    surface: "cli",
    started_at: new Date().toISOString(),
    finished_at: null,
  };
  await saveRun(run);
  let previousBundle: ReleaseBundle | null = null;
  const outcome = await runUpdate({
    api: s.api,
    state,
    databaseId,
    target: release.bundle,
    targetDigest: release.digest,
    previous: async () => {
      previousBundle ??= (await verified(s, state.version, deps)).bundle;
      return previousBundle;
    },
    migrations: d1ApiMigrations(s.api, s.accountId, databaseId),
    // On Postgres: the database, and the confirmation that the provider's backup was taken.
    ...(database ? { database, backupTaken } : {}),
    // Stage 5's kill switch, reversibly: on before migrating, off after the smoke check or rollback.
    automations: killSwitchControl(
      database ? database.killSwitch() : apiKillSwitchStore(s.api, s.accountId, databaseId),
    ),
    smoke: (hostname, version) =>
      healthSmoke(hostname, version, {
        ...(deps.fetch ? { fetch: deps.fetch } : {}),
        ...(deps.env.COS_HEALTH_ORIGIN ? { origin: deps.env.COS_HEALTH_ORIGIN } : {}),
        ...(deps.smokeDelayMs !== undefined ? { delayMs: deps.smokeDelayMs } : {}),
      }),
    onStep: async (step, o) => {
      run.step = step;
      run.bookmark = o?.bookmark ?? run.bookmark;
      if (step === "done") {
        run.status = o?.status ?? "failed";
        run.error = o?.rollbackError
          ? `${o.error}; rollback failed: ${o.rollbackError}`
          : (o?.error ?? null);
        run.finished_at = new Date().toISOString();
        // On Postgres a rollback needs to know whether this update changed the schema.
        if (database) run.preflight = JSON.stringify({ ...result, applied: o?.migrations ?? [] });
      }
      if (step === "pause" || step === "bookmark" || step === "restored" || step === "done") {
        await saveRun(run);
      }
    },
    log: (l) => io.out(l),
  });
  if (outcome.status === "succeeded") {
    io.out(
      `\nUpdated to ${s.product.label} ${target}. Migrations applied: ${outcome.migrations.join(", ") || "none"}.`,
    );
    return 0;
  }
  io.err(`\nUpdate failed: ${outcome.error}`);
  if (database) {
    io.err(
      outcome.status === "rolled_back"
        ? `Rolled back to ${state.version}: its Workers are deployed again. ${outcome.databaseNote ?? ""}`.trim()
        : `Rollback did not complete (${outcome.rollbackError ?? "see above"}). Run \`cos rollback\`, or see docs/deploying.md.`,
    );
    return 1;
  }
  io.err(
    outcome.status === "rolled_back"
      ? `Rolled back to ${state.version} and restored the database to bookmark ${outcome.bookmark}.`
      : `Rollback did not complete (${outcome.rollbackError ?? "no bookmark"}). Run \`cos rollback\`, or see docs/deploying.md.`,
  );
  return 1;
}

// ---- rollback -----------------------------------------------------------------------------------

async function rollback(flags: Flags, deps: Deps): Promise<number> {
  const { io } = deps;
  const s = await session(flags, deps);
  const { databaseId, state, database } = await locate(s, flags, deps);
  // A fleet's update is undone by cos fleet upgrade itself; this would restore one database.
  refuseFleet(state, "rollback");
  const runs = database
    ? await database.runs(20)
    : await runsViaApi(s.api, s.accountId, databaseId, 20);
  const last = rollbackTarget(runs);
  if (!last?.from_version) {
    io.err("There is no completed update to roll back.");
    return 1;
  }
  // On Postgres (stage 67 step 12) a rollback redeploys the previous release's Workers and
  // restores no data. When the update changed the schema, the database is restored first, with
  // its provider, from the backup taken before the update, and that is confirmed here.
  const updateMigrations = database ? appliedMigrationsOfRun(last) : [];
  let databaseRestored = Boolean(flags["database-restored"]);
  if (database) {
    io.out(
      `This deployment is on Postgres: a rollback redeploys ${last.from_version}'s Workers and restores no data.`,
    );
  }
  if (!flags.yes && io.interactive) {
    const answer = await io.ask(
      database
        ? `Roll back ${state.version} → ${last.from_version}? (yes/no)`
        : `Roll back ${state.version} → ${last.from_version} and restore the database to before the update (changes since then are lost)? (yes/no)`,
      { default: "no" },
    );
    if (answer.toLowerCase() !== "yes") return 1;
    if (database && updateMigrations.length && !databaseRestored) {
      io.out(`The update applied migrations: ${updateMigrations.join(", ")}.`);
      databaseRestored =
        (await io.ask(RESTORED_QUESTION, { default: "no" })).toLowerCase() === "yes";
    }
  }
  if (database && updateMigrations.length && !databaseRestored) {
    throw new CliError(
      `The update applied migrations (${updateMigrations.join(", ")}). Restore the database from the backup taken before it with its provider, then run again with --database-restored: the previous release's Workers would otherwise run on a newer schema. Nothing was changed.`,
    );
  }
  const previous = await verified(s, last.from_version, deps);
  const record: RunRecord = {
    id: newRunId(),
    kind: "rollback",
    from_version: state.version,
    to_version: last.from_version,
    status: "running",
    step: null,
    bookmark: last.bookmark,
    bundle_digest: previous.digest,
    preflight: null,
    error: null,
    started_by: null,
    surface: "cli",
    started_at: new Date().toISOString(),
    finished_at: null,
  };
  await runRollback({
    api: s.api,
    state,
    databaseId,
    previous: previous.bundle,
    previousDigest: previous.digest,
    bookmark: last.bookmark,
    ...(database ? { database, databaseRestored, updateMigrations } : {}),
    automations: killSwitchControl(
      database ? database.killSwitch() : apiKillSwitchStore(s.api, s.accountId, databaseId),
    ),
    log: (l) => io.out(l),
  });
  const saveRun = (run: RunRecord) =>
    database ? database.saveRun(run) : saveRunViaApi(s.api, s.accountId, databaseId, run);
  // The restore rewound core_update_runs too: record both runs again.
  await saveRun({ ...last, status: "rolled_back" });
  await saveRun({
    ...record,
    status: "succeeded",
    finished_at: new Date().toISOString(),
  });
  io.out(
    database
      ? `Rolled back to ${s.product.label} ${last.from_version} (its Workers; the database as it is).`
      : `Rolled back to ${s.product.label} ${last.from_version}.`,
  );
  return 0;
}

// ---- status -------------------------------------------------------------------------------------

async function status(flags: Flags, deps: Deps): Promise<number> {
  const { io } = deps;
  const s = await session(flags, deps);
  const { state, databaseId, database } = await locate(s, flags, deps);
  const releases = await listReleases(state.channel, s.github).catch(() => []);
  const newer = releases.filter((r) => compareVersions(r.version, state.version) > 0);
  const runs = database
    ? await database.runs(5)
    : await runsViaApi(s.api, s.accountId, databaseId, 5);
  if (flags.json) {
    io.out(
      JSON.stringify(
        { state: { ...state, resources: undefined }, available: newer.map((r) => r.version), runs },
        null,
        2,
      ),
    );
    return 0;
  }
  io.out(
    `${s.product.label} ${state.version} (${state.channel} channel) at https://${state.hostname}`,
  );
  io.out(
    `  sign-in: ${state.identityProvider}; gatekeepers: ${state.gatekeepers.join(", ") || "none"}; AI: ${state.ai === false ? "off" : "on"}`,
  );
  io.out(
    `  location hint at install: ${describeLocation(state.locationHint)} (a preference, not a guarantee)`,
  );
  if (state.postgres) {
    io.out(
      `  database: Postgres through Hyperdrive ${state.postgres.hyperdrive.name}, schema ${state.postgres.schema ?? SINGLE_CLIENT_SCHEMA}${state.postgres.placement && "region" in state.postgres.placement ? `; Workers placed in ${state.postgres.placement.region}` : ""}`,
    );
  }
  io.out(
    newer.length
      ? `  available: ${newer.map((r) => r.version).join(", ")} (run \`cos upgrade\`)`
      : "  up to date",
  );
  for (const run of runs) {
    io.out(
      `  ${run.started_at} ${run.kind} ${run.from_version ?? "?"} → ${run.to_version}: ${run.status} (${run.surface})`,
    );
  }
  return 0;
}

// ---- uninstall ----------------------------------------------------------------------------------

async function uninstall(flags: Flags, deps: Deps): Promise<number> {
  const { io } = deps;
  const s = await session(flags, deps);
  const { state } = await locate(s, flags, deps);
  // A fleet's deployment holds the registry and what every client shares: never this command's.
  refuseFleet(state, "uninstall");
  if (!flags.yes) {
    if (!io.interactive) throw new CliError("uninstall deletes everything; pass --yes");
    const answer = await io.ask(
      state.postgres
        ? `This deletes the Workers, the Hyperdrive configuration and the files of https://${state.hostname} (the Postgres database itself is left as it is). Type the hostname to confirm`
        : `This deletes the Workers, the database and every record of https://${state.hostname}. Type the hostname to confirm`,
    );
    if (answer !== state.hostname) return 1;
  }
  const names = [
    ...new Set(
      [s.product.names.app, ...state.gatekeepers, s.product.names.runner].map(
        (n) => state.workerNames[n] ?? n,
      ),
    ),
  ];
  const failures: string[] = [];
  const attempt = async (label: string, action: () => Promise<unknown>) => {
    try {
      await action();
      io.out(`  deleted ${label}`);
    } catch (error) {
      failures.push(`${label}: ${(error as Error).message}`);
    }
  };
  // Cloudflare deletes neither a Worker that consumes a queue (10064) nor a queue that is a
  // consumer's dead-letter queue or that a Worker binds (11005): the deployment's queues lose
  // their consumers first, then the Workers go, then the queues (the staging check's first run).
  const queues = Object.entries(state.resources)
    .filter(([key]) => key.startsWith("QUEUE_NAME("))
    .map(([, value]) => value);
  await attempt(`the consumers of ${queues.length} queues`, () =>
    s.api.unconsumeQueues(s.accountId, queues),
  );
  for (const name of names)
    await attempt(`Worker ${name}`, () => s.api.deleteScript(s.accountId, name));
  const seen = new Set<string>();
  for (const [key, value] of Object.entries(state.resources)) {
    const kind = key.slice(0, key.indexOf("("));
    if (seen.has(`${kind}:${value}`)) continue;
    seen.add(`${kind}:${value}`);
    if (kind === "D1_ID") await attempt(`D1 ${key}`, () => s.api.deleteD1(s.accountId, value));
    if (kind === "KV_ID") await attempt(`KV ${key}`, () => s.api.deleteKv(s.accountId, value));
    if (kind === "R2_NAME") await attempt(`R2 ${value}`, () => s.api.deleteR2(s.accountId, value));
    if (kind === "VECTORIZE_NAME") {
      await attempt(`Vectorize ${value}`, () => s.api.deleteVectorize(s.accountId, value));
    }
    if (kind === "QUEUE_NAME") {
      const queue = (await s.api.listQueues(s.accountId)).find((q) => q.queue_name === value);
      if (queue)
        await attempt(`Queue ${value}`, () => s.api.deleteQueue(s.accountId, queue.queue_id));
    }
  }
  if (typeof state.aiGateway === "string" && state.aiGatewayCreated) {
    const gatewayId = state.aiGateway;
    await attempt(`AI Gateway ${gatewayId}`, () => s.api.deleteAiGateway(s.accountId, gatewayId));
  }
  if (state.aiGatewayTokenId) {
    const tokenId = state.aiGatewayTokenId;
    await attempt("the AI Gateway token", () => s.api.deleteAccountToken(s.accountId, tokenId));
  }
  // On Postgres: the Hyperdrive configuration (once no Worker binds it), never the database.
  if (state.postgres) {
    const hyperdrive = state.postgres.hyperdrive;
    await attempt(`Hyperdrive ${hyperdrive.name}`, () =>
      s.api.deleteHyperdrive(s.accountId, hyperdrive.id),
    );
    io.out(untouchedDatabaseNote(state.postgres.schema ?? SINGLE_CLIENT_SCHEMA));
  }
  for (const failure of failures) io.err(`  could not delete ${failure}`);
  return failures.length ? 1 : 0;
}

/**
 * `cos ext check|test <dir>` (ADR 0405). Its code is loaded only when asked for: it needs the
 * TypeScript compiler and esbuild, which a Composable OS checkout has and `npx
 * create-composable-os` does not install.
 */
async function ext(argv: string[], deps: Deps): Promise<number> {
  let runExt: typeof import("@composable-os/extension-check/cli").runExt;
  try {
    ({ runExt } = await import("@composable-os/extension-check/cli"));
    return await runExt(argv, deps.io);
  } catch (error) {
    if ((error as { code?: string }).code === "ERR_MODULE_NOT_FOUND") {
      deps.io.err(
        "cos ext runs in a checkout of the Composable OS repository, after pnpm install: " +
          "pnpm cos ext check <dir>",
      );
      return 2;
    }
    throw error;
  }
}

/**
 * `cos client generate` (ADR 0418): a product's typed client. Loaded only when asked for, like
 * `cos ext`: it reads extension source with esbuild, which a checkout has.
 */
async function client(argv: string[], deps: Deps): Promise<number> {
  // In a client repo (stage 24): each app's client, from the release product.ts names.
  if (argv[0] === "generate" && !argv.includes("--out")) {
    const repo = await import("./client-repo.ts");
    const parsed = parseArgs(["client", ...argv.slice(1)]);
    const dir = str(parsed.flags, "dir") ?? process.cwd();
    if (repo.isClientRepo(dir)) {
      try {
        return await repo.regenerate(parsed.flags, deps);
      } catch (error) {
        if (!(error instanceof CliError)) throw error;
        deps.io.err(error.message);
        return 1;
      }
    }
  }
  try {
    const { runClient } = await import("@composable-os/client-gen/cli");
    return await runClient(argv, deps.io);
  } catch (error) {
    if ((error as { code?: string }).code === "ERR_MODULE_NOT_FOUND") {
      deps.io.err(
        "cos client runs in a checkout of the Composable OS repository, after pnpm install: " +
          "pnpm cos client generate --out <dir>",
      );
      return 2;
    }
    throw error;
  }
}

/** `cos content import <folder>` (ADR 0470): the import door, as the person running it. */
async function content(argv: string[], deps: Deps): Promise<number> {
  if (argv[0] !== "import") {
    deps.io.err(
      "Usage: cos content import <folder> --host <url> [--email <you>] [--dry-run] [--publish] [--yes]",
    );
    return 2;
  }
  const rest = argv.slice(1);
  const positional = rest[0] && !rest[0].startsWith("-") ? [rest[0]] : [];
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs(["import", ...rest.slice(positional.length)]);
  } catch (error) {
    deps.io.err((error as Error).message);
    return 2;
  }
  const { contentImport } = await import("./content-import/run.ts");
  try {
    return await contentImport(
      positional,
      {
        ...(str(parsed.flags, "host") ? { host: str(parsed.flags, "host") } : {}),
        ...(str(parsed.flags, "email") ? { email: str(parsed.flags, "email") } : {}),
        dryRun: Boolean(parsed.flags["dry-run"]),
        publish: Boolean(parsed.flags.publish),
        yes: Boolean(parsed.flags.yes),
      },
      deps.io,
    );
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
}

/** `cos courses import <folder>` (stage 42, ADR 0495): the import door for a course platform. */
async function courses(argv: string[], deps: Deps): Promise<number> {
  const usage =
    "Usage: cos courses import <folder> --host <url> [--email <you>] [--dry-run] [--publish] [--yes] [--wait <minutes>]";
  if (argv[0] !== "import") {
    deps.io.err(usage);
    return 2;
  }
  const rest = argv.slice(1);
  const positional = rest[0] && !rest[0].startsWith("-") ? [rest[0]] : [];
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs(["import", ...rest.slice(positional.length)]);
  } catch (error) {
    deps.io.err((error as Error).message);
    return 2;
  }
  const wait = str(parsed.flags, "wait");
  if (wait !== undefined && !/^\d{1,4}$/.test(wait)) {
    deps.io.err("--wait is minutes, a whole number");
    return 2;
  }
  const { coursesImport } = await import("./courses-import/run.ts");
  try {
    return await coursesImport(
      positional,
      {
        ...(str(parsed.flags, "host") ? { host: str(parsed.flags, "host") } : {}),
        ...(str(parsed.flags, "email") ? { email: str(parsed.flags, "email") } : {}),
        dryRun: Boolean(parsed.flags["dry-run"]),
        publish: Boolean(parsed.flags.publish),
        yes: Boolean(parsed.flags.yes),
        ...(wait !== undefined ? { wait: Number(wait) } : {}),
      },
      deps.io,
    );
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
}

/** `cos programs import <folder>` (stage 41): exercises, class types, programs, past training. */
async function programsCommand(argv: string[], deps: Deps): Promise<number> {
  const { PROGRAMS_USAGE, programsImport } = await import("./programs-import/run.ts");
  if (argv[0] !== "import") {
    deps.io.err(PROGRAMS_USAGE);
    return 2;
  }
  const rest = argv.slice(1);
  const positional = rest[0] && !rest[0].startsWith("-") ? [rest[0]] : [];
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs(["import", ...rest.slice(positional.length)]);
  } catch (error) {
    deps.io.err((error as Error).message);
    return 2;
  }
  try {
    return await programsImport(
      positional,
      {
        ...(str(parsed.flags, "host") ? { host: str(parsed.flags, "host") } : {}),
        ...(str(parsed.flags, "email") ? { email: str(parsed.flags, "email") } : {}),
        dryRun: Boolean(parsed.flags["dry-run"]),
      },
      deps.io,
    );
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
}

/**
 * `cos rostering import <roster.csv>` (stage 45 step 7): duties and who works them, as weekly
 * patterns and one-off shifts, checked by the host's own dry run; a dry run unless --apply.
 */
async function rostering(argv: string[], deps: Deps): Promise<number> {
  const { ROSTER_USAGE, rosteringImport } = await import("./rostering-import/run.ts");
  if (argv[0] !== "import") {
    deps.io.err(ROSTER_USAGE);
    return 2;
  }
  const rest = argv.slice(1);
  const positional = rest[0] && !rest[0].startsWith("-") ? [rest[0]] : [];
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs(["import", ...rest.slice(positional.length)]);
  } catch (error) {
    deps.io.err((error as Error).message);
    return 2;
  }
  try {
    return await rosteringImport(
      positional,
      {
        ...(str(parsed.flags, "host") ? { host: str(parsed.flags, "host") } : {}),
        ...(str(parsed.flags, "email") ? { email: str(parsed.flags, "email") } : {}),
        apply: Boolean(parsed.flags.apply),
      },
      deps.io,
    );
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
}

/**
 * `cos subscriptions offers import <offers.csv>` and `cos subscriptions offers report` (stage 32a,
 * ADRs 0491 and 0492): continuation offers for subscribers moving from another platform.
 */
async function subscriptions(argv: string[], deps: Deps): Promise<number> {
  const { OFFERS_USAGE, offersImport, offersReport } = await import("./offers-import/run.ts");
  if (argv[0] !== "offers" || (argv[1] !== "import" && argv[1] !== "report")) {
    deps.io.err(OFFERS_USAGE);
    return 2;
  }
  const rest = argv.slice(2);
  const positional = argv[1] === "import" && rest[0] && !rest[0].startsWith("-") ? [rest[0]] : [];
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs([argv[1] as string, ...rest.slice(positional.length)]);
  } catch (error) {
    deps.io.err((error as Error).message);
    return 2;
  }
  const flag = (name: string) => {
    const value = str(parsed.flags, name);
    return value !== undefined ? { [name]: value } : {};
  };
  try {
    if (argv[1] === "report") {
      return await offersReport(
        { ...flag("host"), ...flag("email"), ...flag("status"), ...flag("out") },
        deps.io,
      );
    }
    return await offersImport(
      positional,
      {
        ...flag("host"),
        ...flag("email"),
        ...flag("plan"),
        dryRun: Boolean(parsed.flags["dry-run"]),
        invite: Boolean(parsed.flags.invite),
        reissue: Boolean(parsed.flags.reissue),
      },
      deps.io,
    );
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
}

/**
 * `cos product copy <product>` in a client repo (stage 81 step 6): a bespoke product's menu.
 * `cos product check` and `cos product test` in a product repository (stage 92 Part C).
 */
async function productCommand(argv: string[], deps: Deps): Promise<number> {
  const usage =
    "Usage: cos product copy <product> [--dir <repo>]\n       cos product check [--dir <repo>] [--bundle-dir <dir> [--unverified]]\n       cos product test [--dir <repo>] [--platform-source <dir>] [--host <id>]";
  if (argv[0] === "check" || argv[0] === "test") {
    let parsed: ReturnType<typeof parseArgs>;
    try {
      parsed = parseArgs(argv);
    } catch (error) {
      deps.io.err(`${(error as Error).message}\n${usage}`);
      return 2;
    }
    const repo = await import("./product-repo.ts");
    try {
      return argv[0] === "check"
        ? await repo.productCheck(parsed.flags, deps)
        : await repo.productTest(parsed.flags, deps);
    } catch (error) {
      deps.io.err(`Error: ${(error as Error).message}`);
      return 1;
    }
  }
  if (argv[0] !== "copy") {
    deps.io.err(usage);
    return 2;
  }
  const rest = argv.slice(1);
  const positional = rest[0] && !rest[0].startsWith("-") ? [rest[0]] : [];
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs(["copy", ...rest.slice(positional.length)]);
  } catch (error) {
    deps.io.err(`${(error as Error).message}\n${usage}`);
    return 2;
  }
  const repo = await import("./client-repo.ts");
  try {
    return await repo.productCopy(positional, parsed.flags, deps);
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
}

/** `cos release build --version <v>` in a product repository (stage 92 Part C). */
async function releaseCommand(argv: string[], deps: Deps): Promise<number> {
  const usage =
    "Usage: cos release build --version <x.y.z> [--dir <repo>] [--out <dir>] [--host <id>]\n       [--platform-source <dir>] [--repository <owner/repo>] [--commit <sha>] [--images-pushed]";
  if (argv[0] !== "build") {
    deps.io.err(usage);
    return 2;
  }
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    deps.io.err(`${(error as Error).message}\n${usage}`);
    return 2;
  }
  const repo = await import("./product-repo.ts");
  try {
    return await repo.releaseBuild(parsed.flags, deps);
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
}

export async function runCli(argv: string[], input: Deps): Promise<number> {
  const deps = input;
  try {
    return await runCommand(argv, deps);
  } finally {
    // Every database a command opened on Postgres (stage 67 step 12), ended with the run.
    await closeDatabases(deps);
  }
}

async function runCommand(argv: string[], deps: Deps): Promise<number> {
  // A connection string on the command line is refused before anything is read (it would be kept
  // in shell history and shown in the process list): COS_DATABASE_URL or the hidden prompt.
  try {
    refuseConnectionStringArgs(argv);
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
  if (argv[0] === "content") return content(argv.slice(1), deps);
  if (argv[0] === "courses") return courses(argv.slice(1), deps);
  if (argv[0] === "subscriptions") return subscriptions(argv.slice(1), deps);
  if (argv[0] === "rostering") return rostering(argv.slice(1), deps);
  if (argv[0] === "programs") return programsCommand(argv.slice(1), deps);
  if (argv[0] === "ext") return ext(argv.slice(1), deps);
  if (argv[0] === "fleet")
    return (await import("./fleet/run.ts")).runFleetCommand(argv.slice(1), deps);
  if (argv[0] === "client") {
    const fleet = await import("./fleet/run.ts");
    if ((fleet.CLIENT_COMMANDS as readonly string[]).includes(argv[1] ?? "")) {
      return fleet.runClientCommand(argv.slice(1), deps);
    }
    return client(argv.slice(1), deps);
  }
  if (argv[0] === "app") return (await import("./app.ts")).runApp(argv.slice(1), deps);
  if (argv[0] === "product") return productCommand(argv.slice(1), deps);
  if (argv[0] === "release") return releaseCommand(argv.slice(1), deps);
  // Commands that take one argument before their flags (stage 24).
  const positional =
    ["create", "add", "diff"].includes(argv[0] ?? "") && argv[1] && !argv[1].startsWith("-")
      ? [argv[1]]
      : [];
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs(positional.length ? [argv[0] as string, ...argv.slice(2)] : argv);
  } catch (error) {
    deps.io.err((error as Error).message);
    return 2;
  }
  if (parsed.flags.help || !argv.length) {
    deps.io.out(HELP);
    return argv.length ? 0 : 2;
  }
  const repo = await import("./client-repo.ts");
  const blocks = await import("./blocks.ts");
  const commands: Record<string, (flags: Flags, deps: Deps) => Promise<number>> = {
    install,
    // In a client repo (its product.ts is a client product), `cos upgrade` moves the repo to a
    // newer platform version; anywhere else it updates an installed deployment, as before.
    upgrade: (flags, d) =>
      repo.isClientRepo(str(flags, "dir") ?? process.cwd())
        ? repo.upgradeRepo(flags, d)
        : upgrade(flags, d),
    rollback,
    status,
    uninstall,
    create: (flags, d) => repo.create(positional, flags, d),
    init: repo.init,
    deploy: repo.deploy,
    add: (flags, d) => blocks.add(positional, flags, d),
    diff: (flags, d) => blocks.diff(positional, flags, d),
  };
  const command = commands[parsed.command];
  if (!command) {
    deps.io.err(`Unknown command ${parsed.command}.\n\n${HELP}`);
    return 2;
  }
  try {
    return await command(parsed.flags, deps);
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
}
