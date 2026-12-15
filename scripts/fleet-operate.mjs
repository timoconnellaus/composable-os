#!/usr/bin/env node
// The operator's commands against a REAL host of many clients, from GitHub Actions only
// (.github/workflows/fleet-operate.yml; docs/deploying.md, "Operating a host of many clients from
// GitHub"): nobody holds the fleet's Cloudflare token or its keys file on a laptop.
//
//   node scripts/fleet-operate.mjs validate    the dispatch's inputs, checked; no secret is read
//   node scripts/fleet-operate.mjs run         the one command they name, through the built cos
//
// Every input arrives as an environment variable (`OP_*`), never in a shell line, and is checked
// against a strict pattern before anything else. The command is one of a fixed list, and each maps
// to fixed `cos` arguments: no free-form command line. Where a command has a dry run it is the
// default; a command that removes, overwrites, or vouches for something (and an upgrade of live)
// gets `--yes` only when `OP_CONFIRM` is the client's id (or the version). A command with no dry
// run is only planned (printed, not run) while `OP_DRY_RUN` is true.
//
// The fleet's keys file (FLEET_KEYS, base64, an environment secret) is written only for `fleet
// install` and `fleet upgrade`, to a 0600 file in a 0700 temporary folder outside the checkout,
// and deleted when the command ends, on an error, and on SIGINT and SIGTERM. A client's secret
// value (SECRET_VALUE, from the environment secret CLIENT_<ID>_<NAME>) goes to cos the same way,
// with `--value-file`. Nothing here prints either; the job summary and the log have the token, the
// account id, its workers.dev subdomain, the keys and the value cut out.
//
// It operates the product chosen in one place (`chooseProduct`: the hosted product,
// `FLEET_HOST` in hosts/index.ts, passed to cos as `--host composable`; never the CRM,
// never `--host-file`; without it in the checkout, a run is planned only, a real one refused),
// always from a published, attested release whose tag is on main (never
// `--bundle-dir` or `--unverified`), and refuses anything that names the staging check's throwaway
// prefix (`cosstg-`): the staging check and this never meet. Before anything, it refuses a run
// whose FLEET_ENVIRONMENT secret does not name the fleet asked for: the secrets are not that
// fleet's own environment's. FLEET_KEYS, SECRET_VALUE, the Stream token and signing key, and the
// fleet's Postgres connection strings leave process.env before any import that is not Node's own.
//
// A fleet on Postgres (stage 67 step 13): the environment secret FLEET_DATABASE_URL (the fleet's
// Neon database, its direct connection string) reaches cos only, as COS_FLEET_DATABASE_URL in its
// own environment, for every command (cos reads it only for a fleet whose state is on Postgres, and
// for an install where no fleet exists yet). A live upgrade also gets staging's,
// FLEET_STAGING_DATABASE_URL, as COS_FLEET_STAGING_DATABASE_URL, to check staging runs the release.
// Each is masked (whole, its password raw and decoded, its host) and cut out of everything written.
// `backup_taken` (fleet-upgrade only) passes --backup-taken: the owner says a Neon branch or
// snapshot of the database was taken first (an upgrade on Postgres refuses without it).
//
// A client's first day (docs/deploying.md, "A client's first day"): `client-add` with its packs,
// label and first admin (the SHA-256 of a setup token the owner made on his own machine, an
// input, and the admin's address, the environment secret CLIENT_<ID>_ADMIN_EMAIL, never an input:
// a client's personal data, kept out of a public repository's run history), `client-first-admin`,
// and the settings commands. The address is masked, never in the command line shown, and only
// redacted in the summary. cos runs with CI=true, so its own refusal
// of anything that would print a setup link holds here; `--print-link`, `first-admin-token`,
// `--show-email` and `--adopt` are never mapped.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENV = process.env;

/** The staging check's throwaway prefix (scripts/fleet-staging-check.mjs): never operated here. */
export const THROWAWAY = "cosstg";

const LOCATIONS = ["oc", "apac", "wnam", "enam", "weur", "eeur"];
/**
 * What `model_roles` may be (ADR 1003): nothing given, the shipped defaults, or a preset of the
 * registry (packages/core/src/ai/roles.ts, ROLE_PRESETS) that needs no provider key, since a run
 * cannot store one. Never JSON or a file. The test checks each is a preset. Since stage 71 the
 * shipped defaults are Amazon Bedrock's, and no other preset needs no key.
 */
export const MODEL_ROLE_CHOICES = ["as-installed", "default"];
const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-beta\.\d{1,4})?$/;
const CLIENT = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const SETTING_VALUE = /^[A-Za-z0-9,._:/@+-]{0,512}$/;
/** A setup token's SHA-256, as `cos client first-admin-token` prints it: it opens nothing. */
const SHA256 = /^[0-9a-f]{64}$/;
/** An email address's shape here (the registry's own rule is checked besides): never a flag. */
const EMAIL_SHAPE = /^(?!-)[^\s@,;<>"'`$\\]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
/** Stream's ids (cos fleet install's own checks, fleet/stream.ts). */
const HEX32 = /^[0-9a-f]{32}$/;
const CUSTOMER_CODE = /^[a-z0-9]{4,64}$/;
/** A product's id (`gym`, `crm`); cos checks it is one the release carries. */
const PRODUCT = /^[a-z][a-z0-9]{0,39}$/;

// Which settings are identity or approval policy is the registry's own mark (`policy` in
// packages/db registry.ts OPERATOR_SETTINGS, `isPolicySetting`), given to `readInputs` with its
// rules. AGENTS.md: identity and policy are not AI-configurable, and loosening approval is a human
// admin's alone; this workflow, which agents may dispatch, sets one only as the owner's own
// confirmed change, never at client-add (reviews of #547, S4, and of #560, S3).

/** The environment secret that holds a client's first admin's address (review of #560, M1). */
export const adminEmailSecret = (client) => `CLIENT_${String(client).toUpperCase()}_ADMIN_EMAIL`;

/**
 * The line cos prints for each hostname it waited for that still does not answer (cos's
 * `NOT_ANSWERING_MARKER`, packages/create-composable-os/src/fleet/clients.ts): `<marker> <host>`.
 */
export const NOT_ANSWERING = "cos-status: hostname-not-answering";

/** A setting's value for client-setting-set: one argument to cos, never a flag (no leading -). */
const SETTING_ARGUMENT = /^(?!-)[\p{L}\p{N} ,._:/@+'&()!?#-]{1,512}$/u;

/**
 * Every command offered, and how it maps to cos. `dry`: `flag` (cos takes `--dry-run`), `read`
 * (changes nothing), `none` (no dry run: only planned while dry_run is on). `confirm`: what
 * `OP_CONFIRM` must be for cos to get `--yes` (null: never given `--yes` by this workflow, except
 * a staging upgrade, which needs it to run at all). `needs`: a word cos's own help must show (a
 * command that arrives with a later PR is refused, with that said, until cos has it). `optional`:
 * inputs it takes besides `fields`.
 */
export const COMMANDS = Object.freeze({
  // An install with dry_run off names the domain: a live reviewer sees what is installed where
  // (and cos refuses an existing fleet unless it is named as it is, review of #547 M1).
  "fleet-install": {
    dry: "none",
    keys: true,
    tag: true,
    fields: ["version", "domain", "callback"],
    confirm: (i) => i.domain,
    confirmWhat: "the domain",
  },
  "fleet-upgrade": {
    dry: "flag",
    keys: true,
    tag: true,
    fields: ["version"],
    confirm: upgradeConfirm,
    confirmWhat: "the version",
  },
  "client-list": { dry: "read", fields: [] },
  // Its product is required (COS_PRODUCT in `settings`, stage 81; COS_ADDITIONS for what it adds);
  // its name (`label`) and first admin are optional: a
  // token hash given names the first admin, whose address is CLIENT_<ID>_ADMIN_EMAIL. cos waits for its new staff hostname to answer (up
  // to 15 minutes): never --no-wait, so the run says whether the admin's link works yet.
  // A staff hostname on the client's own domain (stage 67 step 13, `staffHostname`): added
  // unverified, its DNS records printed; no first admin is named until hostname-verify passes.
  "client-add": {
    dry: "flag",
    fields: ["client"],
    optional: ["tokenSha256", "label", "staffHostname"],
  },
  // Names (or names again) who may make the client's first account: a new hash replaces the last.
  "client-first-admin": {
    dry: "flag",
    fields: ["client", "tokenSha256"],
    confirm: (i) => i.client,
  },
  "client-pause": {
    dry: "flag",
    fields: ["client"],
    confirm: (i) => (i.env === "live" ? i.client : null),
  },
  // Undoes a pause someone made on purpose (review of #547, S3).
  "client-resume": {
    dry: "flag",
    fields: ["client"],
    confirm: (i) => (i.env === "live" ? i.client : null),
  },
  "client-secret-set": {
    dry: "flag",
    fields: ["client", "secretName"],
    secret: true,
    confirm: (i) => i.client,
    optionalConfirm: true,
  },
  "client-secret-remove": {
    dry: "flag",
    fields: ["client", "secretName"],
    confirm: (i) => i.client,
  },
  // The client is moving, so served nowhere, while it runs (review of #547, S3).
  "client-export": { dry: "flag", fields: ["client"], confirm: (i) => i.client },
  "client-remove": { dry: "flag", fields: ["client"], confirm: (i) => i.client },
  "sender-add": { dry: "flag", fields: ["client", "senderDomain"] },
  "sender-verify": { dry: "flag", fields: ["client", "senderDomain"], confirm: (i) => i.client },
  "sender-unverify": { dry: "flag", fields: ["client", "senderDomain"], confirm: (i) => i.client },
  "sender-remove": { dry: "flag", fields: ["client", "senderDomain"], confirm: (i) => i.client },
  // `surface` (hostname_surface): web, or staff or desk on the client's own domain (stage 67 step 13).
  "hostname-add": {
    dry: "flag",
    fields: ["client", "hostname"],
    optional: ["surface"],
    needs: "cos client hostname",
  },
  // Vouches for a hostname, as sender-verify does for a domain (review of #547, S3).
  "hostname-verify": {
    dry: "flag",
    fields: ["client", "hostname"],
    confirm: (i) => i.client,
    needs: "cos client hostname",
  },
  "hostname-remove": {
    dry: "flag",
    fields: ["client", "hostname"],
    confirm: (i) => i.client,
    needs: "cos client hostname",
  },
  "hostname-list": { dry: "read", fields: ["client"], needs: "cos client hostname" },
  // A client added before stage 87 gets its builder's preview hostname (stage 87 step 2, ADR
  // 1091), on the fleet's own domain: add gives every new client one.
  "client-preview": { dry: "flag", fields: ["client"], needs: "cos client preview" },
  // A running client's settings (cos client setting, arriving with feat/stage-66-first-client-gaps).
  // An identity or approval setting is the owner's own reviewed change: confirmed by the client's
  // id and the setting's name together, its value shown in full first (the re-review of #547).
  "client-setting-list": { dry: "read", fields: ["client"], needs: "cos client setting" },
  "client-setting-set": {
    dry: "flag",
    fields: ["client", "settingName", "settingValue"],
    confirm: settingConfirm,
    confirmWhat: "the client's id, or for an identity or approval setting <client id>:<NAME>",
    needs: "cos client setting",
  },
  "client-setting-unset": {
    dry: "flag",
    fields: ["client", "settingName"],
    confirm: settingConfirm,
    confirmWhat: "the client's id, or for an identity or approval setting <client id>:<NAME>",
    needs: "cos client setting",
  },
  // A client moved onto a product (stage 81 step 5): the dry run prints its packs, menu and name
  // before and after, and cos refuses when any differs; the real run is confirmed by its id.
  "client-product-set": {
    dry: "flag",
    fields: ["client", "product"],
    confirm: (i) => i.client,
    needs: "cos client product",
  },
});

/** A setting's confirm: `<client id>:<NAME>` for an identity or approval one, else the id. */
function settingConfirm(i) {
  return i.policy ? `${i.client}:${i.settingName}` : i.client;
}

function upgradeConfirm(i) {
  return i.env === "live" ? i.version : null;
}

export class InputError extends Error {}

const words = (s) => String(s ?? "").trim();
const bool = (s, fallback) => {
  const v = words(s).toLowerCase();
  if (v === "") return fallback;
  if (v === "true" || v === "false") return v === "true";
  throw new InputError("a yes/no input is true or false");
};

/**
 * The dispatch's inputs from the environment, every one checked; throws an InputError naming each
 * problem. Pure: reads only `env`. `knownSettings` and `isSecretName` are the registry's own rules.
 */
export function readInputs(
  env,
  {
    knownSettings,
    isSecretName,
    clientIdProblem,
    isPolicySetting,
    isEmail = () => true,
    labelProblem = () => null,
  },
) {
  const problems = [];
  const fail = (m) => problems.push(m);
  const i = {
    env: words(env.OP_ENV),
    command: words(env.OP_COMMAND),
    client: words(env.OP_CLIENT),
    version: words(env.OP_VERSION),
    domain: words(env.OP_DOMAIN).toLowerCase(),
    callback: words(env.OP_CALLBACK_HOSTNAME).toLowerCase(),
    zone: words(env.OP_ZONE).toLowerCase(),
    location: words(env.OP_LOCATION),
    ai: words(env.OP_AI) || "as-installed",
    modelRoles: words(env.OP_MODEL_ROLES) || "as-installed",
    settings: [],
    hostname: words(env.OP_HOSTNAME).toLowerCase(),
    // The choice's default, web, is no flag: only staff or desk is passed (--surface).
    surface: words(env.OP_HOSTNAME_SURFACE) === "web" ? "" : words(env.OP_HOSTNAME_SURFACE),
    staffHostname: words(env.OP_STAFF_HOSTNAME).toLowerCase(),
    senderDomain: words(env.OP_SENDER_DOMAIN).toLowerCase(),
    secretName: words(env.OP_SECRET_NAME),
    settingName: words(env.OP_SETTING_NAME),
    settingValue: String(env.OP_SETTING_VALUE ?? ""),
    product: words(env.OP_PRODUCT),
    tokenSha256: words(env.OP_ADMIN_TOKEN_SHA256),
    // From the environment secret CLIENT_<ID>_ADMIN_EMAIL (ADMIN_EMAIL here), only with a hash:
    // never an input. Absent in the job that checks inputs, which holds no secret.
    adminEmail: "",
    // As given: a label with a space before or after is refused, not trimmed.
    label: String(env.OP_LABEL ?? ""),
    confirm: words(env.OP_CONFIRM),
    dryRun: true,
    takeOver: false,
    backupTaken: false,
    stream: null,
  };
  try {
    i.dryRun = bool(env.OP_DRY_RUN, true);
    i.takeOver = bool(env.OP_TAKE_OVER, false);
    i.backupTaken = bool(env.OP_BACKUP_TAKEN, false);
  } catch (error) {
    fail(error.message);
  }
  if (i.backupTaken && i.command !== "fleet-upgrade") {
    fail(`backup_taken is not taken by ${i.command} (fleet-upgrade only)`);
  }
  if (i.env !== "staging" && i.env !== "live") fail("env is staging or live");
  const command = COMMANDS[i.command];
  if (!command) fail(`command is one of ${Object.keys(COMMANDS).join(", ")}`);
  const need = new Set(command?.fields ?? []);
  const optional = new Set(command?.optional ?? []);
  const check = (field, ok, what) => {
    const value = i[field];
    if (need.has(field) && !value) fail(`${what} is needed for ${i.command}`);
    else if (value && !ok(value)) fail(`${what} is not valid`);
    else if (
      value &&
      !need.has(field) &&
      !optional.has(field) &&
      field !== "location" &&
      field !== "zone"
    ) {
      fail(`${what} is not taken by ${i.command}`);
    }
  };
  check("client", (v) => CLIENT.test(v) && !clientIdProblem(v), "client");
  check("version", (v) => VERSION.test(v), "version (x.y.z or x.y.z-beta.n)");
  check("domain", (v) => HOSTNAME.test(v), "domain");
  check("callback", (v) => HOSTNAME.test(v), "callback_hostname");
  check("hostname", (v) => HOSTNAME.test(v), "hostname");
  check("surface", (v) => v === "staff" || v === "desk", "hostname_surface (web, staff or desk)");
  check("staffHostname", (v) => HOSTNAME.test(v), "staff_hostname");
  check("senderDomain", (v) => HOSTNAME.test(v), "sender_domain");
  check("secretName", (v) => isSecretName(v), "secret_name (a given secret's name)");
  check("settingName", (v) => knownSettings.includes(v), "setting_name (a client setting's name)");
  check("settingValue", (v) => SETTING_ARGUMENT.test(v), "setting_value");
  check("product", (v) => PRODUCT.test(v), "product (a product's id: gym, crm)");
  check("tokenSha256", (v) => SHA256.test(v), "admin_token_sha256 (64 lowercase hex characters)");
  check(
    "label",
    (v) => !v.startsWith("-") && labelProblem(v) === null,
    "label (1 to 60 characters, no space before or after, no line break, < or >)",
  );
  i.policy = Boolean(i.settingName && isPolicySetting(i.settingName));
  // A first admin's address is the environment secret CLIENT_<ID>_ADMIN_EMAIL: a secret's name
  // has no hyphen, so a client id with one cannot have it (as client-secret-set refuses them).
  if (i.tokenSha256 && i.client.includes("-")) {
    fail(
      `a first admin needs a client id without a hyphen (its address is the environment secret ${adminEmailSecret("<ID>")}, and a secret's name has no hyphen)`,
    );
  }
  if (i.tokenSha256 && env.ADMIN_EMAIL) {
    const address = words(env.ADMIN_EMAIL);
    // Never echoed: an address is a client's personal data.
    if (address.length <= 254 && EMAIL_SHAPE.test(address) && isEmail(address)) {
      i.adminEmail = address;
    } else fail(`the environment secret ${adminEmailSecret(i.client)} is not an email address`);
  }
  // Additions only widen (stage 81): never unset.
  if (i.command === "client-setting-unset" && i.settingName === "COS_ADDITIONS") {
    fail("COS_ADDITIONS is never unset: additions only widen");
  }
  if (i.zone && !HOSTNAME.test(i.zone)) fail("zone is not valid");
  if (i.zone && i.command !== "fleet-install") fail(`zone is not taken by ${i.command}`);
  if (i.location && !LOCATIONS.includes(i.location))
    fail(`location is one of ${LOCATIONS.join(", ")}`);
  if (i.location && i.command !== "fleet-install" && i.command !== "client-add") {
    fail(`location is not taken by ${i.command}`);
  }
  if (!["on", "off", "as-installed"].includes(i.ai)) fail("ai is on, off or as-installed");
  // A preset's name only (ADR 1003), never JSON or a file: what every client's AI runs on is a
  // reviewed list, here and in the workflow's options.
  if (!MODEL_ROLE_CHOICES.includes(i.modelRoles)) {
    fail(`model_roles is one of ${MODEL_ROLE_CHOICES.join(", ")}`);
  }
  if (i.modelRoles !== "as-installed" && !["fleet-install", "fleet-upgrade"].includes(i.command)) {
    fail(`model_roles is not taken by ${i.command}`);
  }
  if (i.ai === "off" && !["as-installed", "default"].includes(i.modelRoles)) {
    fail("model_roles needs AI on: ai is off");
  }
  // As long as a hostname can be, or a client's id and a setting's name.
  if (i.confirm && !/^[A-Za-z0-9._:-]{1,300}$/.test(i.confirm)) fail("confirm is not valid");
  for (const pair of words(env.OP_SETTINGS).split(/\s+/).filter(Boolean)) {
    const m = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(pair);
    if (m && isPolicySetting(m[1])) {
      fail(
        `setting ${m[1]} is identity or approval policy: never set at client-add; it is the owner's own change, by client-setting-set with confirm <client id>:${m[1]} (docs/deploying.md)`,
      );
    } else if (!m || !knownSettings.includes(m[1]) || !SETTING_VALUE.test(m[2])) {
      fail(
        `setting ${pair.split("=")[0]} is not NAME=VALUE with a client setting's name (${knownSettings.join(", ")})`,
      );
    } else i.settings.push(`${m[1]}=${m[2]}`);
  }
  if (i.settings.length && i.command !== "client-add")
    fail(`settings are not taken by ${i.command}`);
  // cos client add requires the client's product (stage 81; its packs are derived from it and
  // COS_ADDITIONS): said here, before any secret.
  if (i.command === "client-add" && !i.settings.some((s) => s.startsWith("COS_PRODUCT="))) {
    fail(
      "client-add needs the client's product: settings COS_PRODUCT=<gym|crm> (and COS_ADDITIONS=<pack,pack…> for what it adds)",
    );
  }
  if (i.label && i.settings.some((s) => s.startsWith("COS_CLIENT_NAME="))) {
    fail("label and a COS_CLIENT_NAME setting are the same: give label only");
  }
  // Stream's three ids, environment variables of the fleet's environment (not secret, never
  // committed), for fleet install only; the token and the signing key are its secrets.
  if (i.command === "fleet-install") {
    const ids = {
      accountId: words(env.FLEET_STREAM_ACCOUNT_ID),
      customerCode: words(env.FLEET_STREAM_CUSTOMER_CODE),
      keyId: words(env.FLEET_STREAM_SIGNING_KEY_ID),
    };
    const given = Object.values(ids).filter(Boolean).length;
    if (given === 3) {
      if (!HEX32.test(ids.accountId)) fail("FLEET_STREAM_ACCOUNT_ID is not 32 hex characters");
      if (!HEX32.test(ids.keyId)) fail("FLEET_STREAM_SIGNING_KEY_ID is not 32 hex characters");
      if (!CUSTOMER_CODE.test(ids.customerCode)) {
        fail(
          "FLEET_STREAM_CUSTOMER_CODE is not the <code> of customer-<code>.cloudflarestream.com",
        );
      }
      i.stream = ids;
    } else if (given) {
      fail(
        "Stream's ids go together: FLEET_STREAM_ACCOUNT_ID, FLEET_STREAM_CUSTOMER_CODE and FLEET_STREAM_SIGNING_KEY_ID are all set, or none",
      );
    }
  }
  // The secret's environment secret is CLIENT_<ID>_<NAME>: a name has no hyphen.
  if (i.command === "client-secret-set" && i.client.includes("-")) {
    fail(
      "client-secret-set needs a client id without a hyphen (its value is the environment secret CLIENT_<ID>_<NAME>)",
    );
  }
  // The staging check's throwaway names are never operated here (and it never operates these).
  for (const [field, value] of Object.entries(i)) {
    if (typeof value === "string" && value.toLowerCase().includes(THROWAWAY)) {
      fail(
        `${field} names the staging check's throwaway prefix (${THROWAWAY}-): never operated here`,
      );
    }
  }
  if (problems.length) throw new InputError(problems.join("; "));
  return i;
}

/** Refuses a product that is, or names, the staging check's throwaway one. */
export function checkProduct(product) {
  // None chosen (the hosted product not in this checkout): `operate` plans only, or refuses.
  if (!product) return;
  const names = [product.id, ...Object.values(product.names ?? {})];
  if (names.some((n) => String(n).toLowerCase().startsWith(THROWAWAY))) {
    throw new InputError(
      `the product ${product.id} is the staging check's throwaway kind: never operated here`,
    );
  }
}

/**
 * What to run: cos's arguments (the keys and value files as placeholders), whether to run or only
 * plan, and why. Pure. Throws an InputError when a confirmation is missing.
 */
export function plan(i) {
  const c = COMMANDS[i.command];
  const id = i.client;
  const base = {
    "fleet-install": () => [
      "fleet",
      "install",
      "--cloudflare",
      "--keys-file",
      KEYS,
      "--callback-hostname",
      i.callback,
      "--domain",
      i.domain,
      "--version",
      i.version,
      // At a first install only: a re-run that names it is refused, so as-installed passes none.
      // On a re-run only on: AI is turned on then, never off (ADR 1003).
      ...(i.ai === "as-installed" ? [] : ["--ai", i.ai]),
      ...(i.modelRoles === "as-installed" ? [] : ["--model-roles", i.modelRoles]),
      ...(i.location ? ["--location", i.location] : []),
      ...(i.zone ? ["--zone", i.zone] : []),
      // The operator's Stream account: all five or none (the token and key by file).
      ...(i.stream
        ? [
            "--stream-account-id",
            STREAM_ACCOUNT,
            "--stream-customer-code",
            i.stream.customerCode,
            "--stream-signing-key-id",
            i.stream.keyId,
            "--stream-token-file",
            STREAM_TOKEN,
            "--stream-jwk-file",
            STREAM_JWK,
          ]
        : []),
    ],
    "fleet-upgrade": () => [
      "fleet",
      "upgrade",
      "--cloudflare",
      "--keys-file",
      KEYS,
      "--version",
      i.version,
      ...(i.modelRoles === "as-installed" ? [] : ["--model-roles", i.modelRoles]),
      // The provider's backup of the fleet's database was taken (cos refuses an upgrade without).
      ...(i.backupTaken ? ["--backup-taken"] : []),
    ],
    "client-list": () => ["client", "list"],
    "client-add": () => [
      "client",
      "add",
      id,
      ...(i.location ? ["--location", i.location] : []),
      ...(i.staffHostname ? ["--staff-hostname", i.staffHostname] : []),
      ...i.settings.flatMap((s) => ["--setting", s]),
      ...(i.label ? ["--name", i.label] : []),
      // The address is a placeholder until cos is run: never in the command line shown.
      ...(i.adminEmail ? ["--admin", EMAIL, "--admin-token-sha256", i.tokenSha256] : []),
    ],
    "client-first-admin": () => [
      "client",
      "first-admin",
      id,
      "--email",
      EMAIL,
      "--token-sha256",
      i.tokenSha256,
    ],
    "client-pause": () => ["client", "pause", id],
    "client-resume": () => ["client", "resume", id],
    "client-secret-set": () => ["client", "secret", "set", id, i.secretName, "--value-file", VALUE],
    "client-secret-remove": () => ["client", "secret", "remove", id, i.secretName],
    // Never `--out` (it writes the client's secrets in plain text) nor `--leaving`: the export
    // stays in the fleet's exports bucket, 90 days.
    "client-export": () => ["client", "export", id],
    "client-remove": () => ["client", "remove", id],
    "sender-add": () => ["client", "sender", "add", id, i.senderDomain],
    "sender-verify": () => ["client", "sender", "verify", id, i.senderDomain],
    "sender-unverify": () => ["client", "sender", "unverify", id, i.senderDomain],
    "sender-remove": () => ["client", "sender", "remove", id, i.senderDomain],
    "hostname-add": () => [
      "client",
      "hostname",
      "add",
      id,
      i.hostname,
      ...(i.surface ? ["--surface", i.surface] : []),
    ],
    "hostname-verify": () => ["client", "hostname", "verify", id, i.hostname],
    "hostname-remove": () => ["client", "hostname", "remove", id, i.hostname],
    "hostname-list": () => ["client", "hostname", "list", id],
    "client-preview": () => ["client", "preview", id],
    "client-setting-list": () => ["client", "setting", "list", id],
    "client-setting-set": () => ["client", "setting", "set", id, i.settingName, i.settingValue],
    "client-setting-unset": () => ["client", "setting", "unset", id, i.settingName],
    "client-product-set": () => ["client", "product", "set", id, i.product],
  }[i.command]();
  const argv = [...base, "--env", i.env, ...(i.takeOver ? ["--take-over"] : [])];
  if (c.dry === "read") return { argv, run: true, why: "changes nothing" };
  if (i.dryRun) {
    if (c.dry === "none") {
      return {
        argv,
        run: false,
        why: `${i.command} has no dry run: planned only; run it with dry_run false`,
      };
    }
    // The value in full, for whoever approves the real run.
    const what =
      i.command === "client-setting-set"
        ? `; it would set ${i.settingName} for ${id} to "${i.settingValue}"${i.policy ? `, an identity or approval setting: confirm ${id}:${i.settingName} to run it` : ""}`
        : "";
    return { argv: [...argv, "--dry-run"], run: true, why: `dry run: cos changes nothing${what}` };
  }
  const wanted = c.confirm ? c.confirm(i) : null;
  // Taking the session from another command is confirmed too, by the command's own confirm, or
  // the client's id, the version or the environment's name (review of #547, S3).
  if (i.takeOver) {
    const taking = wanted ?? (i.client || i.version || i.env);
    if (i.confirm !== taking) {
      throw new InputError(
        `take_over runs only with confirm set to ${taking}: it takes the operator's Worker from another command, and nothing was run`,
      );
    }
  }
  if (wanted !== null && wanted !== undefined) {
    if (i.confirm === wanted) {
      // An install takes no --yes (it asks nothing); the confirm is this workflow's own.
      const yes = i.command === "fleet-install" ? [] : ["--yes"];
      return { argv: [...argv, ...yes], run: true, why: `confirmed (${wanted})` };
    }
    if (!c.optionalConfirm) {
      throw new InputError(
        `${i.command}${i.env === "live" ? " on live" : ""} runs only with confirm set to ${c.confirmWhat ?? "the client's id"} (${wanted}): nothing was run`,
      );
    }
    // A secret set without confirm: a new value is stored, a stored one is not replaced (cos
    // asks, and with no terminal and no --yes it stops).
    return { argv, run: true, why: "not confirmed: a stored value is not replaced" };
  }
  // A staging upgrade pauses every client: cos asks, so it needs --yes to run at all.
  if (i.command === "fleet-upgrade")
    return { argv: [...argv, "--yes"], run: true, why: "staging upgrade" };
  return { argv, run: true, why: "runs" };
}

/** Placeholders `run` swaps for the real temporary files and values. */
export const KEYS = "<keys file>";
export const VALUE = "<value file>";
export const STREAM_TOKEN = "<stream token file>";
export const STREAM_JWK = "<stream jwk file>";
export const STREAM_ACCOUNT = "<stream account id>";
export const EMAIL = "<first admin's email>";

/** An address as the summary shows it: its first letters only (o***@g***). */
export function redactEmail(email) {
  const [local, domain] = String(email).split("@");
  return `${(local ?? "").slice(0, 1)}***@${(domain ?? "").slice(0, 1)}***`;
}

/** The shortest value (or line of one) worth masking or cutting out: shorter would cut words. */
export const SECRET_MIN = 4;

const LINE_BREAK = /\r\n|\r|\n/;

/** A JWK's key parts: always secret, however short. */
const JWK_KEY_PARTS = ["n", "d", "p", "q", "dp", "dq", "qi", "k"];

/**
 * A JWK's secrets, to mask and cut out: each key part and any other value long enough to be one,
 * then the text (raw, and decoded when it is base64), whole and line by line. Masking writes no
 * text of a multi-line value (`maskValues`), so the order is only tidiness.
 */
export function jwkSecrets(text) {
  const raw = String(text);
  const parts = [];
  const texts = [raw];
  for (const candidate of [raw, Buffer.from(raw.trim(), "base64").toString("utf8")]) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object") {
        if (candidate !== raw) texts.push(candidate);
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v !== "string") continue;
          if (v.length >= 16 || (JWK_KEY_PARTS.includes(k) && v.length >= SECRET_MIN))
            parts.push(v);
        }
      }
    } catch {
      // Not JSON this way.
    }
  }
  const lines = texts.flatMap((t) => t.split(LINE_BREAK).map((l) => l.trim()));
  return [
    ...new Set([...parts, ...texts.filter((t) => t.trim()), ...lines.filter((l) => l.length >= 8)]),
  ];
}

/**
 * What to mask for a secret: the value itself when it is one line, else each of its lines, trimmed,
 * that is at least SECRET_MIN long (a shorter line would mask words all over the log). GitHub masks only a value's first line, so a value with a line
 * break is never masked whole: the rest of it would be printed.
 */
export function maskValues(value) {
  const text = String(value ?? "");
  if (!LINE_BREAK.test(text)) return text ? [text] : [];
  const lines = text
    .split(LINE_BREAK)
    .map((l) => l.trim())
    .filter((l) => l.length >= SECRET_MIN);
  return [...new Set(lines)];
}

/** The workflow commands that mask a secret: `::add-mask::` lines only, one per value. */
export function maskCommands(value) {
  return maskValues(value)
    .map((v) => `::add-mask::${v}\n`)
    .join("");
}

/** The runner's `mask`: writes `maskCommands` only inside GitHub Actions, and nothing else. */
export function githubMask(env, write) {
  return (value) => {
    if (env.GITHUB_ACTIONS !== "true") return;
    const commands = maskCommands(value);
    if (commands) write(commands);
  };
}

/** Cuts every secret, and every line of a multi-line one, out of a text. */
export function sanitize(text, secrets) {
  const cuts = new Set();
  for (const s of secrets) {
    if (!s) continue;
    const value = String(s);
    if (value.length >= SECRET_MIN) cuts.add(value);
    if (LINE_BREAK.test(value)) for (const line of maskValues(value)) cuts.add(line);
  }
  // Longest first, so a whole value goes before a line of it.
  let out = String(text);
  for (const s of [...cuts].sort((a, b) => b.length - a.length)) out = out.split(s).join("***");
  return out;
}

/**
 * Runs `fn` with temporary files holding `contents` (by name), each 0600 in a fresh 0700 folder
 * under `base`, and deletes the folder when `fn` ends, throws, or the process gets SIGINT or
 * SIGTERM. Returns `fn`'s result.
 */
export async function withSecretFiles(base, contents, fn, proc = process) {
  const names = Object.keys(contents);
  if (!names.length) return fn({});
  const dir = mkdtempSync(join(base, "fleet-operate-"));
  const remove = () => rmSync(dir, { recursive: true, force: true });
  const onSignal = (signal) => {
    remove();
    proc.exit(signal === "SIGINT" ? 130 : 143);
  };
  proc.once("SIGINT", onSignal);
  proc.once("SIGTERM", onSignal);
  try {
    const paths = {};
    for (const name of names) {
      paths[name] = join(dir, name);
      writeFileSync(paths[name], contents[name], { mode: 0o600 });
    }
    return await fn(paths);
  } finally {
    remove();
    proc.removeListener("SIGINT", onSignal);
    proc.removeListener("SIGTERM", onSignal);
  }
}

/** The keys file from FLEET_KEYS (base64 of the JSON `cos fleet keys` wrote), checked. */
export function decodeKeys(base64, env) {
  let text;
  let keys;
  try {
    text = Buffer.from(String(base64).trim(), "base64").toString("utf8");
    keys = JSON.parse(text);
  } catch {
    throw new InputError(
      "FLEET_KEYS is not the base64 of a keys file (base64 -w0 of cos fleet keys' file)",
    );
  }
  if (keys?.environment !== env) {
    throw new InputError(
      `FLEET_KEYS holds ${keys?.environment ?? "no"} environment's keys, not ${env}'s`,
    );
  }
  const values = Object.values(keys).filter((v) => typeof v === "string" && v.length >= 16);
  return { text, values };
}

/**
 * `run`: the command, through `deps.cos(argv, env)` (the built cos). Writes the summary, returns
 * cos's exit code (2 for a refusal before cos).
 */
export async function operate(env, deps) {
  const secrets = [env.CLOUDFLARE_API_TOKEN, env.CLOUDFLARE_ACCOUNT_ID, env.GITHUB_TOKEN].filter(
    Boolean,
  );
  // Before anything is printed: the first admin's address (a client's personal data, a secret the
  // runner masks too), the Stream token and signing key, and Stream's account id. Each is cut out
  // of everything written as well.
  const email = words(env.ADMIN_EMAIL);
  if (email) secrets.push(email, email.toLowerCase());
  const streamToken = words(env.FLEET_STREAM_API_TOKEN);
  const streamJwk = String(env.FLEET_STREAM_SIGNING_JWK ?? "").trim();
  if (streamToken) secrets.push(streamToken);
  if (streamJwk) secrets.push(...jwkSecrets(streamJwk));
  if (words(env.FLEET_STREAM_ACCOUNT_ID)) secrets.push(words(env.FLEET_STREAM_ACCOUNT_ID));
  // The fleet's Postgres connection strings (staging's too, for a live upgrade).
  for (const name of DATABASE_URLS) secrets.push(...databaseUrlSecrets(env[name]));
  for (const s of secrets) deps.mask(s);
  const lines = [];
  const say = (line) => {
    const clean = sanitize(line, secrets);
    lines.push(clean);
    deps.log(clean);
  };
  const finish = (code, i, shown, outcome, output = "", warning = "") => {
    if (warning) deps.log(sanitize(`::warning::${warning}`, secrets));
    deps.log(sanitize(`Result: ${outcome}`, secrets));
    deps.writeSummary(
      sanitize(
        [
          `## Fleet operation: ${i?.command ?? "?"} on ${i?.env ?? "?"}`,
          "",
          ...(warning ? [`**${warning}**`, ""] : []),
          `- by: ${env.GITHUB_ACTOR ?? "?"}`,
          `- client: ${i?.client || "none"}`,
          ...(i?.adminEmail ? [`- first admin: ${redactEmail(i.adminEmail)} (redacted)`] : []),
          ...(i?.label ? [`- label: ${i.label}`] : []),
          ...(i?.command === "fleet-install"
            ? [`- Stream: ${i.stream ? "the operator's account (its five settings)" : "none"}`]
            : []),
          `- dry run: ${i?.dryRun ?? "?"}`,
          `- cos ${shown ?? "(nothing run)"}`,
          `- result: ${outcome}`,
          ...(output ? ["", "```", output.trimEnd().split("\n").slice(-80).join("\n"), "```"] : []),
        ].join("\n"),
        secrets,
      ),
    );
    return code;
  };
  // First of all: the secrets came from this fleet's own environment. FLEET_ENVIRONMENT is an
  // environment secret only (`fleet`: staging; `fleet-live`: live). An environment GitHub makes on
  // the fly, or repository secrets, have none, so the run stops here (review of #547, M2).
  if (!env.FLEET_ENVIRONMENT || env.FLEET_ENVIRONMENT !== words(env.OP_ENV)) {
    const why =
      "refused: FLEET_ENVIRONMENT does not name this fleet: the run is not in that fleet's own GitHub environment (fleet for staging, fleet-live for live), so no secret here is trusted";
    say(why);
    return finish(2, null, null, why);
  }
  let i;
  try {
    i = readInputs(env, deps.rules);
    checkProduct(deps.product);
    if (i.command === "fleet-install") streamTogether(i, streamToken, streamJwk);
    // A hash names a first admin: the address must be in this environment (review of #560, M1).
    if (i.tokenSha256 && !i.adminEmail) {
      throw new InputError(
        `the environment secret ${adminEmailSecret(i.client)} is not set: create it in this fleet's environment with the first admin's address, then run again`,
      );
    }
  } catch (error) {
    say(`Refused: ${error.message}`);
    return finish(2, i, null, `refused before cos: ${error.message}`);
  }
  let p;
  try {
    p = plan(i);
  } catch (error) {
    say(`Refused: ${error.message}`);
    return finish(2, i, null, `refused before cos: ${error.message}`);
  }
  const shown = p.argv.join(" ");
  // The fleet is the hosted product's, never the CRM's: without it in this checkout (and a cos
  // that takes --host), nothing reaches cos. A dry run is planned only; a real run refused.
  if (!deps.productReady) {
    const why = `${deps.productWhy ?? "the fleet's product is not chosen"}: cos would look for the CRM's fleet, which is never installed`;
    say(why);
    if (i.dryRun && COMMANDS[i.command].dry !== "read") {
      return finish(0, i, shown, `planned only: ${why}`, `Plan: ${p.why}`);
    }
    return finish(2, i, shown, `refused: ${why}`);
  }
  if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) {
    return finish(2, i, shown, "refused: the fleet environment's Cloudflare secrets are not set");
  }
  const command = COMMANDS[i.command];
  // A release is installed only from a tag on main: its attestation proves which workflow built
  // it, not that a reviewed commit did (review of #547, S2).
  if (command.tag) {
    const onMain = await deps.tagOnMain(i.version);
    if (!onMain.ok) {
      return finish(
        2,
        i,
        shown,
        `refused: v${i.version} is not a tag of a commit on main (${onMain.why})`,
      );
    }
  }
  // What an install would meet: said before anything, so a reviewer never approves it blind.
  // What the run does, in the summary too (a setting's exact value, for whoever approves it).
  const notes = [`Plan: ${p.why}`];
  if (i.command === "fleet-install") {
    let recorded;
    try {
      recorded = await deps.recorded(i.env);
    } catch (error) {
      const why = `could not look up whether the ${i.env} fleet exists (${error.message})`;
      say(why);
      if (p.run) return finish(2, i, shown, `refused: ${why}`);
      return finish(0, i, shown, `planned only: ${p.why}; ${why}`);
    }
    const found = describeRecorded(recorded, i);
    notes.push(found);
    say(found);
  }
  if (!p.run) {
    say(`Planned, not run (${p.why}): cos ${shown}`);
    return finish(0, i, shown, `planned only: ${p.why}`, notes.join("\n"));
  }
  if (command.needs && !(await deps.help()).includes(command.needs)) {
    return finish(
      2,
      i,
      shown,
      `refused: this cos has no "${command.needs}" yet (it arrives with PR #543)`,
    );
  }
  if (i.zone && !(await deps.help()).includes("--zone")) {
    return finish(
      2,
      i,
      shown,
      "refused: this cos's fleet install takes no --zone yet (it arrives with PR #543)",
    );
  }
  const files = {};
  if (command.keys) {
    if (!env.FLEET_KEYS)
      return finish(2, i, shown, "refused: FLEET_KEYS is not set in this environment");
    let keys;
    try {
      keys = decodeKeys(env.FLEET_KEYS, i.env);
    } catch (error) {
      return finish(2, i, shown, `refused: ${error.message}`);
    }
    secrets.push(env.FLEET_KEYS, keys.text, ...keys.values);
    for (const v of keys.values) deps.mask(v);
    files.keys = keys.text;
  }
  if (command.secret && !i.dryRun) {
    if (!env.SECRET_VALUE) {
      return finish(
        2,
        i,
        shown,
        `refused: the environment secret CLIENT_${i.client.toUpperCase()}_${i.secretName} is not set`,
      );
    }
    secrets.push(env.SECRET_VALUE);
    deps.mask(env.SECRET_VALUE);
    files.value = env.SECRET_VALUE;
  }
  if (i.stream) {
    files.streamToken = streamToken;
    files.streamJwk = streamJwk;
  }
  const subdomain = await deps.subdomain().catch(() => null);
  if (subdomain) {
    secrets.push(subdomain);
    deps.mask(subdomain);
  }
  const result = await withSecretFiles(
    deps.tmp,
    files,
    async (paths) => {
      const swap = {
        [KEYS]: paths.keys,
        [VALUE]: paths.value ?? "-",
        [STREAM_TOKEN]: paths.streamToken,
        [STREAM_JWK]: paths.streamJwk,
        [STREAM_ACCOUNT]: i.stream?.accountId,
        [EMAIL]: i.adminEmail,
      };
      const argv = p.argv.map((a) => (Object.hasOwn(swap, a) ? swap[a] : a));
      // A dry-run secret set needs no value: cos takes "-" (and reads nothing).
      const real =
        i.command === "client-secret-set" && i.dryRun
          ? argv.filter((a, n) => !(a === "--value-file" || argv[n - 1] === "--value-file"))
          : argv;
      say(`$ cos ${shown} (${p.why})`);
      return deps.cos(real, { ...childEnv(env), ...databaseEnv(env, i) });
    },
    deps.process,
  );
  const output = sanitize(result.out, secrets);
  for (const line of output.split("\n")) if (line.trim()) deps.log(`    ${line}`);
  const pending = notAnswering(result.out);
  const warning = pending.length ? notAnsweringWarning(i, pending) : "";
  return finish(
    result.code,
    i,
    shown,
    result.code === 0
      ? pending.length
        ? `succeeded, but ${pending.join(", ")} ${pending.length > 1 ? "do" : "does"} not answer yet`
        : "succeeded"
      : `failed (exit ${result.code})`,
    [...notes, output].join("\n"),
    warning,
  );
}

/** The hostnames cos says still do not answer after its wait: its fixed line, one each. */
export function notAnswering(out) {
  const found = [];
  for (const line of String(out).split("\n")) {
    const m = new RegExp(`^${NOT_ANSWERING} (\\S+)$`).exec(line.trim());
    if (m && HOSTNAME.test(m[1])) found.push(m[1]);
  }
  return found;
}

/** What a run says first when a hostname it made does not answer yet. */
function notAnsweringWarning(i, hostnames) {
  const which = hostnames.join(", ");
  if (i.command === "client-add" && i.tokenSha256) {
    return `${i.client} was added, but ${which} does not answer yet: do not send the setup link until a client-list or hostname-verify run shows it answering`;
  }
  return `${which} ${hostnames.length > 1 ? "do" : "does"} not answer yet: run client-list or hostname-verify in a few minutes to see it answering`;
}

/**
 * Stream's five settings go together (cos's own rule, fleet/stream.ts): the three ids (the
 * environment's variables) with the token and the signing key (its secrets), or none of them.
 */
export function streamTogether(i, token, jwk) {
  const missing = [
    ...(i.stream
      ? []
      : ["FLEET_STREAM_ACCOUNT_ID", "FLEET_STREAM_CUSTOMER_CODE", "FLEET_STREAM_SIGNING_KEY_ID"]),
    ...(token ? [] : ["FLEET_STREAM_API_TOKEN"]),
    ...(jwk ? [] : ["FLEET_STREAM_SIGNING_JWK"]),
  ];
  if (missing.length && missing.length < 5) {
    throw new InputError(
      `Stream's five settings go together: ${missing.join(", ")} ${missing.length > 1 ? "are" : "is"} not set in this environment (all five, or none for an install without Stream)`,
    );
  }
}

/**
 * Which preset a deployment's vars hold in AI_MODEL_ROLES, for the plan: `default` when none, the
 * preset whose value it is, or `custom`. `presets` is each preset's name and value.
 */
export function recordedModelRoles(vars, presets) {
  const values = Object.values(vars ?? {})
    .map((worker) => worker?.AI_MODEL_ROLES)
    .filter(Boolean);
  if (!values.length) return "default";
  const found = Object.entries(presets).find(([, value]) => value === values[0]);
  return found ? found[0] : "custom";
}

/** What is installed where an install would go, in a line, and what cos would do with it. */
export function describeRecorded(recorded, i) {
  if (!recorded) return `No ${i.env} fleet exists yet: this is its first install.`;
  if (!recorded.fleet) {
    return `A single-client deployment holds this ${i.env} fleet's database name: cos refuses to install over it.`;
  }
  const same =
    recorded.version === i.version &&
    recorded.domain === i.domain &&
    recorded.callback === i.callback;
  const ai =
    recorded.ai === undefined
      ? ""
      : ` AI is ${recorded.ai ? "on" : "off"}${recorded.ai && recorded.modelRoles !== undefined ? `, model roles ${recorded.modelRoles}` : ""}.${i.ai === "on" && !recorded.ai ? " This run turns it on." : ""}`;
  return `The ${i.env} fleet exists: version ${recorded.version}, domain ${recorded.domain}, callback hostname ${recorded.callback}.${ai} ${same ? "These inputs name it as it is: a re-run, to finish an install that stopped." : "These inputs differ from it: cos refuses (an upgrade is fleet-upgrade)."}`;
}

/**
 * cos's environment: the Cloudflare secrets and GitHub's own, never the dispatch's inputs, the
 * keys or the secret value (those go by file), and never a test switch or a test address. Always
 * `CI=true`: cos refuses what would print a first admin's setup link (`--print-link`,
 * `first-admin-token`) when it sees CI, and here its output is a public log (review of #552, S-W1).
 */
export function childEnv(env) {
  const out = { CI: "true" };
  for (const name of [
    "PATH",
    "HOME",
    "CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_ACCOUNT_ID",
    "GITHUB_TOKEN",
    "GH_TOKEN",
    "RUNNER_TEMP",
  ]) {
    if (env[name] !== undefined) out[name] = env[name];
  }
  return out;
}

/** cos's arguments every run adds: the published, attested release, checked with gh too. */
export const ALWAYS = Object.freeze(["--require-gh"]);

/**
 * Takes the keys and a secret value out of the process's environment, before any code but Node's
 * own is loaded: no dependency this script imports later, and no child it starts, can read them
 * there (review of #547, S7). Returns them, for `operate`, which writes them only to 0600 files.
 */
export function takeSecrets(env) {
  const taken = {};
  for (const name of TAKEN) {
    taken[name] = env[name];
    delete env[name];
  }
  return taken;
}

/** The secrets `takeSecrets` takes: the keys, a client's secret value, Stream's token and key. */
export const TAKEN = Object.freeze([
  "FLEET_KEYS",
  "SECRET_VALUE",
  "ADMIN_EMAIL",
  "FLEET_STREAM_API_TOKEN",
  "FLEET_STREAM_SIGNING_JWK",
  "FLEET_DATABASE_URL",
  "FLEET_STAGING_DATABASE_URL",
]);

/** The environment secrets holding a fleet's Postgres connection string (stage 67 step 13). */
export const DATABASE_URLS = Object.freeze(["FLEET_DATABASE_URL", "FLEET_STAGING_DATABASE_URL"]);

/**
 * A connection string's secrets, to mask and cut out: the whole string, its password (as written
 * and decoded) and its host. Nothing for an empty value; the whole value for one that is not a URL.
 */
export function databaseUrlSecrets(value) {
  const url = String(value ?? "").trim();
  if (!url) return [];
  const out = [url];
  try {
    const parsed = new URL(url);
    if (parsed.password) {
      out.push(parsed.password);
      try {
        out.push(decodeURIComponent(parsed.password));
      } catch {
        // A password that is not valid percent-encoding is cut out as written.
      }
    }
    if (parsed.hostname) out.push(parsed.hostname);
  } catch {
    // Not a URL: cos refuses it, naming no part of it; the whole value is still cut out.
  }
  return [...new Set(out)];
}

/**
 * cos's database variables for this run: the fleet's connection string for every command, and
 * staging's for a live upgrade only. Never in the script's own environment (`takeSecrets`).
 */
export function databaseEnv(env, i) {
  const out = {};
  const fleet = String(env.FLEET_DATABASE_URL ?? "").trim();
  if (fleet) out.COS_FLEET_DATABASE_URL = fleet;
  const staging = String(env.FLEET_STAGING_DATABASE_URL ?? "").trim();
  if (staging && i?.env === "live" && i?.command === "fleet-upgrade") {
    out.COS_FLEET_STAGING_DATABASE_URL = staging;
  }
  return out;
}

// === THE PRODUCT IS CHOSEN HERE, and nowhere else ==============================================
// Which host the real fleet is a release of (the host, stage 81: what was called its product):
// the hosted one, fixed (never a workflow input), as hosts/index.ts exports it, `FLEET_HOST`
// (id `composable`, PR #553). The owner
// decided the fleet is never installed as the CRM, so there is no fallback: until this checkout
// has the hosted product and the built cos takes `--host`, a run is planned only, and a real
// one refused. `extraArgs` go to every cos command; `product` names what the script checks and
// looks up (its database name, and that it is not the staging check's throwaway kind).
export function chooseProduct({ productsModule, cosHelp }) {
  const id = productsModule.FLEET_HOST;
  const product = typeof id === "string" ? productsModule.hosts?.[id] : undefined;
  if (product && /--host(?![-\w])/.test(cosHelp)) {
    return { product, extraArgs: ["--host", product.id], ready: true };
  }
  return {
    product: null,
    extraArgs: [],
    ready: false,
    why: product
      ? "the built cos takes no --host"
      : "the hosted product (FLEET_HOST in hosts/index.ts, PR #553) is not in this checkout yet",
  };
}
// ================================================================================================

/** The run's git: whether `v<version>` is a tag whose commit is on origin/main. */
function gitTagOnMain(version) {
  const git = (...args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  const tag = git("rev-parse", "--verify", "--quiet", `refs/tags/v${version}^{commit}`);
  if (tag.status !== 0) return { ok: false, why: `no tag v${version} in this checkout` };
  const sha = tag.stdout.trim();
  const on = git("merge-base", "--is-ancestor", sha, "origin/main");
  return on.status === 0
    ? { ok: true, why: `v${version} is ${sha.slice(0, 12)}, on main` }
    : { ok: false, why: `its commit ${sha.slice(0, 12)} is not on origin/main` };
}

async function main(argv) {
  // Before any import that is not Node's own.
  const taken = takeSecrets(ENV);
  const [command] = argv;
  const { OPERATOR_SETTINGS, clientIdProblem, firstAdminEmail, isPolicySetting, labelProblem } =
    await import("../packages/db/src/registry.ts");
  const { isGivenSecretName } = await import("../packages/db/src/registry-sealing.ts");
  const rules = {
    // The settings an operator writes (cos refuses every other, at add too).
    knownSettings: Object.keys(OPERATOR_SETTINGS),
    isSecretName: isGivenSecretName,
    clientIdProblem,
    isPolicySetting,
    isEmail: (v) => firstAdminEmail(v) !== null,
    labelProblem,
  };
  if (command === "validate") {
    try {
      const i = readInputs(ENV, rules);
      plan(i);
      console.log(`Inputs valid: ${i.command} on ${i.env}${i.client ? ` for ${i.client}` : ""}.`);
      return 0;
    } catch (error) {
      console.log(`::error::${error.message}`);
      return 1;
    }
  }
  if (command !== "run") {
    console.error(
      "usage: node scripts/fleet-operate.mjs validate|run (inputs as OP_* environment variables)",
    );
    return 2;
  }
  const productsModule = await import("../hosts/index.ts");
  const presetValues = async () => {
    const { ROLE_PRESETS, modelRolesVar } = await import("../packages/core/src/ai/roles.ts");
    return Object.fromEntries(Object.keys(ROLE_PRESETS).map((n) => [n, modelRolesVar(n)]));
  };
  const { CloudflareClient } = await import("../packages/release/src/cloudflare.ts");
  const { openPostgresDeployment } = await import("../packages/release/src/postgres-database.ts");
  const cli = join(ROOT, "packages/create-composable-os/dist/cli.js");
  const runCos = (args, env) =>
    new Promise((done) => {
      const child = spawn(process.execPath, [cli, ...args], {
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let out = "";
      child.stdout.on("data", (d) => {
        out += d;
      });
      child.stderr.on("data", (d) => {
        out += d;
      });
      child.on("close", (code) => done({ code: code ?? 1, out }));
    });
  const api = () => new CloudflareClient({ token: ENV.CLOUDFLARE_API_TOKEN });
  const chosen = chooseProduct({
    productsModule,
    cosHelp: (await runCos(["--help"], childEnv(ENV))).out,
  });
  const { product, extraArgs } = chosen;
  return operate(
    { ...ENV, ...taken },
    {
      rules,
      product,
      productReady: chosen.ready,
      productWhy: chosen.why,
      cos: (args, env) => runCos([...args, ...extraArgs, ...ALWAYS], env),
      help: async () => {
        const a = await runCos(["fleet", "--help"], childEnv(ENV));
        const b = await runCos(["client", "--help"], childEnv(ENV));
        return `${a.out}\n${b.out}`;
      },
      subdomain: async () => api().workersSubdomain(ENV.CLOUDFLARE_ACCOUNT_ID),
      recorded: async (environment) => {
        const name =
          environment === "staging" ? `${product.names.database}-staging` : product.names.database;
        // A fleet on Postgres (stage 67): found by its Hyperdrive configuration, named as its
        // database; its state is in the fleet's own database (its deployment schema).
        const configs = await api().listHyperdrive(ENV.CLOUDFLARE_ACCOUNT_ID);
        if (!configs.some((c) => c.name === name)) return null;
        const url = String(taken.FLEET_DATABASE_URL ?? "").trim();
        if (!url)
          throw new Error("FLEET_DATABASE_URL is not set: a fleet's state is in its database");
        const database = openPostgresDeployment(url, { fleet: true });
        let state;
        try {
          state = await database.readState();
        } finally {
          await database.close();
        }
        if (!state) return null;
        const fleet = state.fleet;
        return fleet
          ? {
              fleet: true,
              version: state.version,
              domain: fleet.domain,
              callback: fleet.callbackHostname,
              ai: state.ai !== false,
              modelRoles: recordedModelRoles(state.vars, await presetValues()),
            }
          : { fleet: false };
      },
      tagOnMain: async (version) => gitTagOnMain(version),
      tmp: ENV.RUNNER_TEMP || tmpdir(),
      log: (l) => console.log(l),
      mask: githubMask(ENV, (text) => process.stdout.write(text)),
      writeSummary: async (text) => {
        if (ENV.GITHUB_STEP_SUMMARY) {
          const { appendFileSync } = await import("node:fs");
          appendFileSync(ENV.GITHUB_STEP_SUMMARY, `${text}\n`);
        }
      },
      process,
    },
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code ?? 0;
    },
    (error) => {
      console.error(`Error: ${error.message}`);
      process.exitCode = 1;
    },
  );
}
