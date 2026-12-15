#!/usr/bin/env node
// The staging check of a host of many clients (stage 66; .github/workflows/fleet-staging-check.yml):
// a throwaway staging fleet on the fleet's account, run through every operator command on real
// Cloudflare, then deleted. Run by hand only, from GitHub Actions.
//
//   node scripts/fleet-staging-check.mjs prepare  --run <id>            no secret: the throwaway
//        product's files, and two releases built for it (0.1.0, then 0.1.1 with one more migration;
//        0.1.1 names its checks image when CHECKS_IMAGE_PUSHED is true, 0.1.0 never does)
//   node scripts/fleet-staging-check.mjs check    --run <id> [--location oc] [--zone z]
//        [--client-zone z2] [--sending-domain d]                        steps 0 to 8, each timed
//   node scripts/fleet-staging-check.mjs push-checks-image --run <id>   the throwaway product's
//        checks image (cosstg-<run id>-checks:0.1.1) pushed to the account's registry, where its
//        fleet's cos-checks pulls it after the upgrade (stage 87 step 4): the install runs without
//        the sandbox, as a fleet does before its image is pushed, and the upgrade adds it
//   node scripts/fleet-staging-check.mjs teardown --run <id>            step 9: delete it all
//   node scripts/fleet-staging-check.mjs remove   --target <run id | cosstg-<run id>>
//        [--zone z] [--client-zone z2]
//        what a failed run left, by the same rule, and what remains
//
// cos attaches the fleet's hostnames itself (stage 66 step 8): `cos fleet install --zone` the
// callback hostname and `clients.<domain>`, `cos client add` each staff hostname; the check only
// confirms them. Step 3b checks cos-front (an unknown hostname's 404, a change from a sibling
// client refused, and with --client-zone a client's own domain proved by its CNAME, named by its TXT and
// served). On those zones the teardown also deletes the run's routes, DNS records and custom
// hostnames, by a hostname label exactly the prefix.
//
// Everything the run makes is named from one throwaway prefix, `cosstg-<run id>` (the product's id,
// so every Worker, database, bucket, queue, namespace and index is `cosstg-<run id>-…`), and the
// hostnames are under `cosstg-<run id>.<zone>`. Teardown deletes only what is named so: what the
// account lists under the prefix, by exact name, and, of a kind it cannot list, the names the run
// recorded as it went (`ledger.json`). Nothing else in the account is touched, and a kind that
// cannot be listed fails the teardown. A step that proves less than it says is `partial`, which
// fails the check as `fail` does.
//
// On Postgres (stage 67 step 13): the fleet is installed on a Postgres database of the check's own
// (Neon, reached through Hyperdrive), its direct connection string the environment secret
// FLEET_DATABASE_URL of `fleet-check`, read by `check`, `teardown` and `remove` only. It leaves
// process.env before anything but Node's own modules is loaded (`takeDatabaseUrl`), is masked whole,
// its password (raw and decoded) and its host, and cut out of everything written (fleet-operate's
// `databaseUrlSecrets`); cos gets it as COS_FLEET_DATABASE_URL in its own environment, never on a
// command line. One database holds one fleet's `registry` schema, so before anything is made the
// check claims the database (step 0: a schema `cos_staging_check` holding the run's prefix, refused
// while any fleet's schema or another run's claim is there), and the teardown drops what the run made
// there (`registry`, `deployment`, `extensions`, `cos_empty`, every `c_*` and `d_*` schema, and
// each client schema's query reader role) only when the claim is the run's own, the claim last. A
// teardown that stops half-way leaves the claim: the next run refuses to start, naming the run, and
// `remove` with that run's id finishes the job (`dropRunDatabase`).
//
// CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are read from the environment of `check`,
// `teardown` and `remove` only. Nothing here prints them, the account's workers.dev subdomain, a
// key or a password: each is masked in the log, a multi-line one line by line, and cut out of every
// line written, through fleet-operate's helpers (`githubMask`, `sanitize`).
// The keys file and the exports are in RUNNER_TEMP, outside the checkout, and deleted at the end.
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
// Node's own modules and fleet-operate's helpers (which import only Node's), and nothing else, are
// loaded before the database's connection string leaves the environment: the release package's
// Cloudflare client (`cloudflare`) and the Postgres driver (`openDatabase`) are loaded after.
import { databaseUrlSecrets, githubMask, sanitize } from "./fleet-operate.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** The workflow's environment: RUNNER_TEMP, GITHUB_*, and the two Cloudflare secrets. */
const ENV = process.env;

/** The release package's Cloudflare client, loaded on first use (see the imports). */
let cloudflareModule = null;
export function cloudflare() {
  cloudflareModule ??= import("../packages/release/src/cloudflare.ts");
  return cloudflareModule;
}

/** Every throwaway product's id starts with this (and cos's forced-failure switch checks it). */
export const PREFIX_ROOT = "cosstg-";
/** The two releases: installed, then upgraded to. */
export const VERSIONS = Object.freeze({ from: "0.1.0", to: "0.1.1" });
/**
 * The migration only the second release has (written into the checkout for its build, then
 * removed): each client's upgrade to it changes its schema and its rows, so a client left as it
 * was and one migrated differ, and a success shows (review of #541, F5). On Postgres (stage 67
 * step 13) it is one of the release's `postgres/migrations/`, after the baseline: the code's
 * schema version on Postgres is the baseline's while no migration follows it, so no client is "behind" for it.
 */
export const STAGING_MIGRATION = Object.freeze({
  dir: "packages/db/postgres/migrations",
  file: "9000_staging_check_marker.sql",
  schema: 9000,
  table: "core_staging_check",
  sql: "CREATE TABLE core_staging_check (id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, release text NOT NULL);\nINSERT INTO core_staging_check (release) VALUES ('0.1.1');\n",
});
/** The clients the check adds, in the registry's order (the forced migration fails on the last). */
export const CLIENTS = Object.freeze({
  a: "alpha",
  b: "bravo",
  imported: "charlie",
  late: "delta",
});
const LOCATIONS = ["oc", "apac", "wnam", "enam", "weur", "eeur"];
/** A 1×1 PNG: the file a client's export carries. */
const PROBE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

// --- names ----------------------------------------------------------------------------------------

/** The run's throwaway prefix, from a run id (digits only). */
export function prefixOf(run) {
  if (!/^\d{1,20}$/.test(String(run))) throw new Error(`a run id is digits, not ${run}`);
  return `${PREFIX_ROOT}${run}`;
}

/** The prefix a `remove` targets: a run id, or `cosstg-<run id>`; nothing broader. */
export function targetPrefix(target) {
  const value = String(target ?? "").trim();
  const match = /^(?:cosstg-)?(\d{1,20})$/.exec(value);
  if (!match) throw new Error(`the target is a run id or ${PREFIX_ROOT}<run id>, not "${value}"`);
  return prefixOf(match[1]);
}

/** Whether a name is the run's: the prefix itself, or the prefix and a hyphen. Exact, no pattern. */
export function owned(name, prefix) {
  return typeof name === "string" && (name === prefix || name.startsWith(`${prefix}-`));
}

/**
 * The product every client of the check runs (stage 81 step 3): `cos client add` requires one, and
 * its packs (Deals, Leads, Lifecycle) are derived from it. Was `COS_PACKS=deals,leads` before.
 */
export const CLIENT_PRODUCT = Object.freeze(["--product", "crm"]);

/** The throwaway product: names only, as a product.ts holds them. */
export function productDefinition(run, repository = "timoconnellaus/composable-os") {
  const prefix = prefixOf(run);
  return {
    id: prefix,
    label: `Staging check ${run}`,
    names: {
      app: `${prefix}-app`,
      runner: `${prefix}-runner`,
      gatekeeperPrefix: `${prefix}-gatekeeper-`,
      database: prefix,
      resourcePrefix: `${prefix}-`,
    },
    packs: ["deals", "leads", "lifecycle"],
    updateRepository: repository,
    billingUrl: "https://billing.invalid/",
    strings: { name: "Staging check" },
  };
}

/** The fleet's hostnames: under `<prefix>.<zone>`, or a domain nothing resolves without a zone. */
export function hostnamesOf(prefix, zone) {
  const domain = zone ? `${prefix}.${zone}` : `${prefix}.invalid`;
  const staff = (id) => `${id}-admin.${domain}`;
  return {
    domain,
    callback: `callback.${domain}`,
    staff: Object.fromEntries(Object.values(CLIENTS).map((id) => [id, staff(id)])),
    // A client's web hostname is on its own domain, never the fleet's (`.example` is reserved).
    web: `${prefix}-${CLIENTS.a}.example`,
    sender: `${prefix}-mail.example`,
  };
}

/** The deployed name of one of the staging fleet's Workers (`<release name>-staging`). */
export function workerName(prefix, role) {
  return `${prefix}-${role}-staging`;
}

// --- output ---------------------------------------------------------------------------------------

/**
 * Cuts every secret, and every line of a multi-line one, out of a text; each is masked in the
 * Actions log as well. The one helper `fleet-operate` uses.
 */
export { sanitize };

/**
 * What a failed command most likely needed, in a line: a feature the account may not have, or a
 * permission the token may lack. Null when nothing matches; the first error line is shown then.
 */
export function explainFailure(output) {
  const text = String(output);
  const rules = [
    [
      /workers\.dev/i,
      /subdomain/i,
      "The account has no workers.dev subdomain (Workers & Pages shows one once set): the operator's Worker is reached there.",
    ],
    [
      /queue/i,
      /(plan|paid|subscription|entitle|upgrade)/i,
      "Queues are not available on this account's plan (they may need Workers Paid).",
    ],
    [
      /durable object/i,
      /(plan|paid|subscription|entitle|sqlite)/i,
      "Durable Objects of this kind are not available on this account's plan.",
    ],
    [
      /(dispatch namespace|workers for platforms)/i,
      /./,
      "Workers for Platforms is not enabled on this account.",
    ],
    [
      /vectorize/i,
      /(plan|paid|limit|entitle)/i,
      "Vectorize is not available on this account's plan, or its limit is reached.",
    ],
    [
      /(zone|domains)/i,
      /(not found|9109|10000|permission|forbidden|unauthori)/i,
      "The zone is not in this account, or the token has no Workers Routes, DNS or SSL permission on it.",
    ],
    [
      /(Authentication error|10000|9109|permission|forbidden|unauthori)/i,
      /./,
      "The token lacks a permission this needs (the first error line says which call).",
    ],
  ];
  // Only what an error line says, both parts on one line: a long command's output names queues,
  // plans and upgrades in its ordinary lines, which say nothing of why it failed (the second real
  // run: a missing service binding was explained as Queues not being on the plan).
  const errors = text.split("\n").filter((line) => /(error|failed|refused|HTTP \d{3})/i.test(line));
  for (const [a, b, why] of rules) {
    if (errors.some((line) => a.test(line) && b.test(line))) return why;
  }
  return null;
}

/** The first line of an output that says what went wrong. */
export function firstError(output) {
  const lines = String(output)
    .split("\n")
    .map((l) => l.trim());
  return (
    lines.find((l) => /^Error:/.test(l)) ??
    lines.find((l) => /(failed|refused|cannot|not )/i.test(l)) ??
    lines.find((l) => l) ??
    ""
  ).slice(0, 300);
}

/** `cos client list`'s lines, by client: its status and schema. */
export function parseClientList(output) {
  const out = {};
  for (const line of String(output).split("\n")) {
    const m = /^\s{2}([a-z0-9-]+)\s{2}(\w+)\s{2}.*?\bschema (\d+|none)\b/.exec(line);
    if (m) out[m[1]] = { status: m[2], schema: m[3] };
  }
  return out;
}

const md = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");

/** The job summary's table of steps. */
export function summaryTable(results) {
  const rows = results.map(
    (r) =>
      `| ${md(r.name)} | ${r.status === "pass" ? "pass" : r.status === "fail" ? "**fail**" : r.status} | ${r.ms === null ? "" : `${(r.ms / 1000).toFixed(1)} s`} | ${md(r.note ?? "")} |`,
  );
  return ["| Step | Result | Time | Notes |", "| --- | --- | --- | --- |", ...rows].join("\n");
}

/**
 * What a run proved. Every step must pass: a `partial` step (it ran, and proved less than its name
 * says) fails the run as `fail` and `skipped` do (review of #541, F5). A step `not checked` names
 * what this check cannot check at all (a send); it is listed, and fails nothing.
 */
export function verdict(results) {
  const short = results.filter((r) => r.status !== "pass" && r.status !== "not checked");
  const unchecked = results.filter((r) => r.status === "not checked");
  const line = short.length
    ? `**Not proved.** ${short.map((r) => `${r.name.split(" ")[0].replace(/\.$/, "")} ${r.status}`).join(", ")}: see each note.`
    : "**Proved:** every step passed.";
  return {
    proved: short.length === 0,
    line: unchecked.length
      ? `${line} Not checked here at all: ${unchecked.map((r) => r.name).join("; ")}.`
      : line,
  };
}

// --- the account's inventory and its teardown -----------------------------------------------------

/**
 * Everything in the account named with `prefix`: Workers (their secrets and workers.dev routes go
 * with them), their Durable Object namespaces, Custom Domains (by hostname label or Worker), R2
 * buckets, KV namespaces, queues, Vectorize indexes, Workflows, container applications, AI
 * Gateways and Hyperdrive configurations. Each kind that cannot be listed is named in `unlisted` (the token
 * may lack its permission, or the API may refuse): nothing of that kind is known to be gone.
 */
export async function inventory(api, accountId, prefix, zones = []) {
  const { isSaasNotEnabled } = await cloudflare();
  const items = [];
  const unlisted = [];
  const unlistedKinds = [];
  const kinds = [
    [
      "domain",
      () => api.listDomains(accountId),
      (d) =>
        owned(d.service, prefix) || d.hostname.split(".").includes(prefix)
          ? { name: d.hostname, id: d.id }
          : null,
    ],
    [
      "worker",
      () => api.listScripts(accountId),
      (s) => (owned(s.id, prefix) ? { name: s.id, id: s.id } : null),
    ],
    [
      // Each defined by one of the run's Workers, and deleted with it (`?force=true`): listed so
      // the teardown knows they went (review of #541, F6).
      "durable_object",
      () => api.listDurableObjectNamespaces(accountId),
      (n) => (owned(n.script, prefix) ? { name: n.name, id: n.id, script: n.script } : null),
    ],
    [
      "queue",
      () => api.listQueues(accountId),
      (q) => (owned(q.queue_name, prefix) ? { name: q.queue_name, id: q.queue_id } : null),
    ],
    [
      "workflow",
      () => api.listWorkflows(accountId),
      (w) => (owned(w.name, prefix) ? { name: w.name, id: w.name } : null),
    ],
    [
      "r2",
      () => api.listR2(accountId),
      (b) => (owned(b.name, prefix) ? { name: b.name, id: b.name } : null),
    ],
    [
      "kv",
      () => api.listKv(accountId),
      (n) => (owned(n.title, prefix) ? { name: n.title, id: n.id } : null),
    ],
    [
      "vectorize",
      () => api.listVectorize(accountId),
      (i) => (owned(i.name, prefix) ? { name: i.name, id: i.name } : null),
    ],
    [
      // cos-checks' container application (stage 87 step 4), tied to its Worker's namespace.
      "container_application",
      () => api.listContainerApplications(accountId),
      (a) => (owned(a.name, prefix) ? { name: a.name, id: a.id } : null),
    ],
    [
      "gateway",
      () => api.listAiGateways(accountId),
      (g) => (owned(g.id, prefix) ? { name: g.id, id: g.id } : null),
    ],
    [
      // The fleet's Hyperdrive configuration (stage 67 step 13), named as its database is: it
      // holds the check database's origin and password, so it never outlives the run.
      "hyperdrive",
      () => api.listHyperdrive(accountId),
      (h) => (owned(h.name, prefix) ? { name: h.name, id: h.id } : null),
    ],
  ];
  // On each zone the run used (stage 66 step 8: cos puts these itself): Workers routes, DNS
  // records and Cloudflare for SaaS custom hostnames, each by a label exactly the prefix (or, for
  // a route, a run's Worker). Only the zones named: another zone is never listed or touched.
  for (const zone of [...new Set(zones.filter(Boolean))]) {
    kinds.push(
      [
        "route",
        () => api.listRoutes(zone),
        (r) =>
          labelled(r.pattern.replace(/\/.*$/, ""), prefix) || owned(r.script ?? "", prefix)
            ? { name: r.pattern, id: r.id, zone }
            : null,
      ],
      [
        "dns",
        () => api.listAllDnsRecords(zone),
        (d) => (labelled(d.name, prefix) ? { name: `${d.name}#${d.type}`, id: d.id, zone } : null),
      ],
      [
        "custom_hostname",
        // A zone without Cloudflare for SaaS has none to list (1456/1404): nothing of the run's.
        () =>
          api.listCustomHostnames(zone).catch((error) => {
            if (isSaasNotEnabled(error)) return [];
            throw error;
          }),
        (h) => (labelled(h.hostname, prefix) ? { name: h.hostname, id: h.id, zone } : null),
      ],
    );
  }
  for (const [kind, list, pick] of kinds) {
    let found;
    try {
      found = await list();
    } catch (error) {
      unlisted.push(`${kind}: ${firstError(error.message)}`);
      unlistedKinds.push(kind);
      continue;
    }
    for (const entry of found ?? []) {
      const item = pick(entry);
      if (item) items.push({ kind, ...item });
    }
  }
  return { items, unlisted, unlistedKinds };
}

/** The throwaway product's checks image: what its release names cos-checks. */
export function checksImageOf(prefix) {
  return `${prefix}-checks`;
}

/**
 * Deletes the run's checks image from the account's registry (`wrangler containers images
 * delete`), the upgrade's version, the one pushed. The registry is not in the inventory (its listing needs the registry's
 * own credentials), so an image left behind is said in the log and does not fail the teardown: it
 * holds no data and runs nothing.
 */
function deleteChecksImages(prefix, log) {
  for (const version of [VERSIONS.to]) {
    const image = `${checksImageOf(prefix)}:${version}`;
    const gone = spawnSync(
      "pnpm",
      [
        "--filter",
        "@composable-os/checks",
        "exec",
        "wrangler",
        "containers",
        "images",
        "delete",
        image,
        "--skip-confirmation",
      ],
      { cwd: ROOT, stdio: "ignore" },
    );
    log(
      gone.status === 0
        ? `Deleted the image ${image}.`
        : `The image ${image} was not deleted (it may never have been pushed).`,
    );
  }
}

/** Whether a hostname (or a DNS record's `name#type`) has a label exactly the prefix. */
function labelled(name, prefix) {
  return String(name).split("#")[0].split(".").includes(prefix);
}

/** The zones the run used, from what it recorded (each zone-held item carries its zone). */
export function zonesOf(recorded) {
  return [...new Set(recorded.map((i) => i.zone).filter(Boolean))];
}

/** The order things are deleted in: what routes to a Worker, the Workers, then what they bound. */
const ORDER = [
  "route",
  "custom_hostname",
  // A Custom Domain before DNS records: Cloudflare removes the Custom Domain's own (read-only)
  // record with it (review of #543, F5).
  "domain",
  "dns",
  // Before its Worker: it runs that Worker's Durable Object class.
  "container_application",
  "worker",
  "durable_object",
  // After the Workers that bind it.
  "hyperdrive",
  "queue",
  "workflow",
  "r2",
  "kv",
  "vectorize",
  "gateway",
];

/**
 * The kinds deleted by their name. The others (`hyperdrive`, `kv`, `queue`, `domain`) are deleted by an
 * id: only one the account listed just now under the run's name, never one from the ledger, which
 * nothing checks against the name (review of #541, F7).
 */
const BY_NAME = new Set(["worker", "workflow", "r2", "vectorize", "gateway"]);

async function emptyBucket(api, accountId, bucket) {
  let removed = 0;
  for (let round = 0; round < 1000; round++) {
    const { keys } = await api.listR2Objects(accountId, bucket, null);
    if (keys.length === 0) return removed;
    for (const key of keys) {
      await api.deleteR2Object(accountId, bucket, key);
      removed++;
    }
  }
  throw new Error(`${bucket} still holds objects after 1000 rounds`);
}

async function deleteItem(api, accountId, item) {
  switch (item.kind) {
    case "route":
      return api.request("DELETE", `/zones/${item.zone}/workers/routes/${item.id}`);
    case "custom_hostname":
      return api.deleteCustomHostname(item.zone, item.id);
    case "dns":
      // Not the client's 404-tolerant call: a record already gone is the teardown's "gone" (F5).
      return api.request("DELETE", `/zones/${item.zone}/dns_records/${item.id}`);
    case "domain":
      // The same: the client's call counts a 404 as gone, and the teardown says so itself.
      return api.request("DELETE", `/accounts/${accountId}/workers/domains/${item.id}`);
    case "container_application":
      // Not the client's 404-tolerant call, as for a domain: the teardown says "gone" itself.
      return api.request("DELETE", `/accounts/${accountId}/containers/applications/${item.id}`);
    case "worker":
      return api.deleteScript(accountId, item.name);
    case "queue":
      return api.deleteQueue(accountId, item.id);
    case "workflow":
      return api.deleteWorkflow(accountId, item.name);
    case "r2": {
      const objects = await emptyBucket(api, accountId, item.name);
      await api.deleteR2(accountId, item.name);
      return objects;
    }
    case "kv":
      return api.deleteKv(accountId, item.id);
    case "vectorize":
      return api.deleteVectorize(accountId, item.name);
    case "gateway":
      return api.deleteAiGateway(accountId, item.id);
    case "hyperdrive":
      return api.deleteHyperdrive(accountId, item.id);
    default:
      throw new Error(`no way to delete a ${item.kind}`);
  }
}

const key = (i) => `${i.kind}:${i.name}`;

/** Whether an item is named with the run's prefix (a hostname: one of its labels is the prefix). */
export function isRuns(item, prefix) {
  if (item.kind === "route") return labelled(item.name.replace(/\/.*$/, ""), prefix);
  return ["domain", "dns", "custom_hostname"].includes(item.kind)
    ? labelled(item.name, prefix)
    : owned(item.name, prefix);
}

/**
 * Deletes what the run made: what the account lists under the prefix now, by its exact name (an
 * id only as the listing gave it with that name), and, of a kind the account could not list, the
 * names the run recorded as it went (those deleted by name only). A Durable Object namespace is
 * not deleted on its own: it goes with its Worker. Then lists the prefix once more: `remaining` is
 * what is still there, and `unlisted` the kinds nobody could check.
 */
export async function teardown(api, accountId, prefix, recorded = [], zones = []) {
  const { isSaasNotEnabled } = await cloudflare();
  // The zones the run recorded using, and any named: their routes, records and custom hostnames.
  const allZones = [...new Set([...zonesOf(recorded), ...zones])];
  // A zone's fallback origin the run's install set (`clients.<prefix>.<zone>`) is reset, so it
  // never points at the record the teardown deletes (review of #543, S1). Another's is left.
  const resetOrigins = [];
  for (const zone of allZones) {
    try {
      const origin = await api.getFallbackOrigin(zone);
      if (origin && labelled(origin, prefix)) {
        await api.deleteFallbackOrigin(zone);
        resetOrigins.push(origin);
      }
    } catch (error) {
      if (!isSaasNotEnabled(error)) throw error;
    }
  }
  const now = await inventory(api, accountId, prefix, allZones);
  const byKey = new Map(now.items.map((i) => [key(i), i]));
  const failed = [];
  // A recorded item of a kind the account listed, and no longer listed, is gone already. One that
  // is not the run's is never touched.
  for (const item of recorded) {
    if (!isRuns(item, prefix) || byKey.has(key(item))) continue;
    if (!now.unlistedKinds.includes(item.kind)) continue;
    if (BY_NAME.has(item.kind))
      byKey.set(key(item), { kind: item.kind, name: item.name, id: item.name });
    else {
      failed.push({
        kind: item.kind,
        name: item.name,
        error:
          "not deleted: its kind could not be listed, and it is deleted by an id that cannot be checked against its name",
      });
    }
  }
  const deleted = [];
  // Cloudflare deletes neither a Worker that consumes a queue (10064) nor a queue that is a
  // consumer's dead-letter queue (11005), even with `?force=true` (the first real run, 45966813610):
  // each of the run's queues, as listed now, loses its consumers first.
  for (const queue of now.items.filter((i) => i.kind === "queue")) {
    try {
      for (const consumer of await api.listQueueConsumers(accountId, queue.id)) {
        await api.deleteQueueConsumer(accountId, queue.id, consumer.consumer_id);
        deleted.push({
          kind: "consumer",
          name: `${queue.name} ← ${consumer.script_name ?? consumer.script ?? consumer.consumer_id}`,
        });
      }
    } catch (error) {
      failed.push({ kind: "consumer", name: `of ${queue.name}`, error: firstError(error.message) });
    }
  }
  const gone = [];
  let todo = [...byKey.values()]
    .filter((item) => item.kind !== "durable_object") // goes with its Worker
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  let failing = [];
  // Twice: something another of the run's things still used may go once that one has gone.
  for (let pass = 0; pass < 2 && todo.length; pass++) {
    failing = [];
    for (const item of todo) {
      try {
        const objects = await deleteItem(api, accountId, item);
        deleted.push({
          kind: item.kind,
          name: item.name,
          ...(typeof objects === "number" ? { objects } : {}),
        });
      } catch (error) {
        // Not found: gone already (the run's callback domain went so). The listing below is
        // what says so: one still listed is what is left, and fails the teardown.
        const said = firstError(error.message);
        // The first pass's answer, kept: the first real run showed only the last one's.
        const before =
          item.firstError && item.firstError !== said ? ` (first: ${item.firstError})` : "";
        if (error.status === 404) gone.push({ kind: item.kind, name: item.name, before });
        else failing.push({ item, kind: item.kind, name: item.name, error: `${said}${before}` });
        item.firstError ??= said;
      }
    }
    todo = failing.map((f) => f.item);
  }
  failed.push(...failing.map(({ item: _item, ...f }) => f));
  const after = await inventory(api, accountId, prefix, allZones);
  const left = new Set(after.items.map(key));
  return {
    deleted: [
      ...resetOrigins.map((origin) => ({ kind: "fallback_origin", name: origin })),
      ...deleted,
    ],
    gone: gone.filter((g) => !left.has(key(g))),
    failed,
    remaining: after.items.map((i) => ({ kind: i.kind, name: i.name })),
    unlisted: after.unlisted,
  };
}

/** Whether a teardown left the account clean, as far as anyone can tell. */
export function teardownClean(result) {
  return !result.remaining.length && !result.failed.length && !result.unlisted.length;
}

/** The teardown's report, for the job summary: what was not checked first. */
export function teardownReport(result, prefix) {
  const lines = [`### Teardown of ${prefix}`, ""];
  if (result.unlisted.length) {
    lines.push(
      `**Not checked: ${result.unlisted.length} kind${result.unlisted.length === 1 ? "" : "s"} could not be listed, so the account may still hold things of the run's of ${result.unlisted.length === 1 ? "it" : "them"}.** ${result.unlisted.map(md).join("; ")}. Look in the dashboard, or run mode remove once listing works.`,
      "",
    );
  }
  lines.push(
    result.deleted.length
      ? `Deleted (${result.deleted.length}): ${result.deleted.map((d) => `${d.kind} \`${d.name}\`${d.objects ? ` (${d.objects} objects)` : ""}`).join(", ")}`
      : "Deleted: nothing (nothing was there).",
  );
  if (result.gone?.length) {
    lines.push(
      "",
      `Gone before its delete (not found, and not listed after): ${result.gone.map((g) => `${g.kind} \`${g.name}\`${g.before ? md(g.before) : ""}`).join(", ")}`,
    );
  }
  if (result.failed.length) {
    lines.push("", `Could not delete (${result.failed.length}):`);
    for (const f of result.failed) lines.push(`- ${f.kind} \`${f.name}\`: ${md(f.error)}`);
  }
  lines.push(
    "",
    result.remaining.length
      ? `**Still there with the prefix (${result.remaining.length}):** ${result.remaining.map((r) => `${r.kind} \`${r.name}\``).join(", ")}`
      : result.unlisted.length
        ? `Nothing with the prefix ${prefix} is left among the kinds that could be listed.`
        : `Nothing with the prefix ${prefix} is left in the account.`,
  );
  return lines.join("\n");
}

// --- the check's database (stage 67 step 13) -----------------------------------------------------

/** The environment secret holding the check database's direct connection string. */
export const DATABASE_URL_VAR = "FLEET_DATABASE_URL";

/**
 * Takes the connection string out of the process's environment, before anything but Node's own
 * modules is loaded: no module loaded after, and no child started, finds it there. cos is given it
 * as COS_FLEET_DATABASE_URL in its own environment (`main`, `cosRunner`'s `env`).
 */
export function takeDatabaseUrl(env) {
  const url = String(env[DATABASE_URL_VAR] ?? "").trim();
  delete env[DATABASE_URL_VAR];
  return url;
}

/** A connection to the check's database: one client, `query` answering rows. */
export async function openDatabase(url) {
  const pg = createRequire(join(ROOT, "packages/db/package.json"))("pg");
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 30000 });
  // A connection that drops between queries fails the next query, never the process.
  client.on("error", () => {});
  await client.connect();
  return {
    query: async (text, params = []) => (await client.query(text, params)).rows,
    end: () => client.end().catch(() => {}),
  };
}

/** The schema the check writes its claim on the database in: the run's prefix, one row. */
export const CLAIM_SCHEMA = "cos_staging_check";
/**
 * What a fleet on Postgres makes in its database by a fixed name (packages/db postgres.ts
 * `prepareDatabase`, postgres-fleet.ts's registry, packages/release postgres-database.ts's
 * `deployment`), beside each client's schema `c_<id>` and each preview copy's `d_<draft id>`.
 */
export const FLEET_SCHEMAS = Object.freeze(["cos_empty", "deployment", "extensions", "registry"]);
const ident = (name) => `"${String(name).replaceAll('"', '""')}"`;

/** A client's schema (packages/db postgres-fleet.ts `clientSchemaName`). */
export function clientSchemaOf(id) {
  return `c_${String(id).replaceAll("-", "_")}`;
}

/** The fleet's schemas the database holds now, and whose claim is on it (null: none). */
export async function databaseContents(db) {
  const rows = await db.query(
    "SELECT nspname FROM pg_catalog.pg_namespace WHERE nspname = ANY($1::text[]) OR nspname ~ '^[cd]_[a-z0-9_]+$' ORDER BY nspname",
    [[...FLEET_SCHEMAS, CLAIM_SCHEMA]],
  );
  const names = rows.map((r) => r.nspname);
  let claim = null;
  if (names.includes(CLAIM_SCHEMA)) {
    const claimed = await db.query(`SELECT run FROM ${CLAIM_SCHEMA}.claim ORDER BY run`);
    claim = claimed.map((r) => r.run).join(", ") || "(an empty claim)";
  }
  return { schemas: names.filter((n) => n !== CLAIM_SCHEMA), claim };
}

/**
 * Claims the check's database for the run (step 0), before anything is made: refused while any
 * fleet's schema or any run's claim is there. One transaction, so the claim is whole or absent; the
 * schema's own CREATE refuses a second claim made at the same moment.
 */
export async function claimDatabase(db, prefix) {
  const now = await databaseContents(db);
  if (now.claim !== null)
    fail(
      `the check's database holds the claim of ${now.claim}, a run whose teardown did not finish: run the workflow with mode remove and target ${now.claim} first`,
    );
  if (now.schemas.length)
    fail(
      `the check's database already holds ${now.schemas.join(", ")} and no run's claim: it is not an empty database of the check's own (FLEET_DATABASE_URL in fleet-check), so nothing is made`,
    );
  await db.query("BEGIN");
  try {
    await db.query(`CREATE SCHEMA ${CLAIM_SCHEMA}`);
    await db.query(
      `CREATE TABLE ${CLAIM_SCHEMA}.claim (run text PRIMARY KEY, claimed_at timestamptz NOT NULL DEFAULT now())`,
    );
    await db.query(`INSERT INTO ${CLAIM_SCHEMA}.claim (run) VALUES ($1)`, [prefix]);
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

/** A schema's query reader, found by its function while the schema is there (query-reader.ts). */
const READER_OF = `SELECT r.rolname FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE n.nspname = $1 AND p.proname = 'cos_query' AND p.prosecdef`;
/** The name query-reader.ts gives a schema's reader: found for a schema already dropped too. */
export const READER_NAME =
  "SELECT 'cos_q_' || left(md5(current_database() || '/' || $1), 24) AS rolname";
/** A role that is plainly a reader: no login, no attribute, a member of nothing (query-reader.ts). */
const PLAIN_READER = `SELECT 1 FROM pg_catalog.pg_roles r WHERE r.rolname = $1
  AND NOT (r.rolcanlogin OR r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolbypassrls)
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member = r.oid)`;
const ROLE_THERE = "SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = $1";

/** Whether a role of that name is there. */
export async function roleThere(db, role) {
  return (await db.query(ROLE_THERE, [role])).length > 0;
}

/**
 * Drops what the run made in the check's database, only when the claim on it is the run's own:
 * every fleet schema and client or preview schema there, each by the exact name the catalogue
 * lists; each one's query reader (found by its function before the drop, and by its name for every
 * client the check adds, a removed one's too), and only a role that is plainly a reader; then the
 * claim, last, and only when all of that went. With another run's claim nothing is touched (that
 * run's `remove` drops it); with none, nothing is dropped and what is there is reported as left.
 * The role's `search_path` (`prepareDatabase` sets it to `cos_empty`) is a setting of the role,
 * not of this database, and is left: a path naming a schema that is not there finds nothing.
 */
export async function dropRunDatabase(db, prefix, clientIds = Object.values(CLIENTS)) {
  const before = await databaseContents(db);
  if (before.claim !== prefix) {
    return {
      claim: before.claim,
      dropped: [],
      roles: [],
      failed: [],
      // Another run's claim is that run's to remove; schemas with no claim are no run's: left.
      left: before.claim === null ? before.schemas : [],
    };
  }
  const dropped = [];
  const failed = [];
  const readers = new Set();
  for (const schema of before.schemas) {
    try {
      for (const r of await db.query(READER_OF, [schema])) readers.add(r.rolname);
      await db.query(`DROP SCHEMA ${ident(schema)} CASCADE`);
      dropped.push(schema);
    } catch (error) {
      failed.push({ kind: "schema", name: schema, error: firstError(error.message) });
    }
  }
  for (const id of clientIds) {
    for (const r of await db.query(READER_NAME, [clientSchemaOf(id)])) readers.add(r.rolname);
  }
  const roles = [];
  for (const role of [...readers].sort()) {
    try {
      if (!(await db.query(PLAIN_READER, [role])).length) continue;
      // DROP OWNED needs the reader's privileges: on Neon (Postgres 16 and later) the role that
      // made it holds it with ADMIN only, and Neon's owner role does not inherit by default, so it takes
      // membership with INHERIT first (runs 48443790364, 48446086146).
      await db.query(`GRANT ${ident(role)} TO CURRENT_USER WITH INHERIT TRUE`);
      await db.query(`DROP OWNED BY ${ident(role)}`);
      await db.query(`DROP ROLE ${ident(role)}`);
      roles.push(role);
    } catch (error) {
      failed.push({ kind: "role", name: role, error: firstError(error.message) });
    }
  }
  if (!failed.length) {
    try {
      await db.query(`DROP SCHEMA ${CLAIM_SCHEMA} CASCADE`);
    } catch (error) {
      failed.push({ kind: "schema", name: CLAIM_SCHEMA, error: firstError(error.message) });
    }
  }
  const after = await databaseContents(db);
  const left = [...after.schemas, ...(after.claim !== null ? [`${CLAIM_SCHEMA} (the claim)`] : [])];
  for (const role of [...readers].sort()) {
    if (await roleThere(db, role)) left.push(`role ${role}`);
  }
  return { claim: prefix, dropped, roles, failed, left };
}

/** Whether the database is as the run found it: nothing of the run's left, nothing unchecked. */
export function databaseClean(result) {
  return Boolean(result) && !result.failed.length && !result.left.length;
}

/** The database's part of the teardown's report. */
export function databaseReport(result, prefix) {
  const lines = [`### The check's database (${prefix})`, ""];
  if (!result) {
    lines.push(
      "**Not checked:** FLEET_DATABASE_URL was not given, or the database could not be reached, so it may still hold the run's schemas and its claim. Run mode remove with the run's id once it can be reached.",
    );
    return lines.join("\n");
  }
  if (result.error) lines.push(`**Not checked:** ${md(result.error)}`, "");
  if (result.claim === null) lines.push("No run's claim was on it: nothing was dropped.");
  else if (result.claim !== prefix)
    lines.push(`It holds the claim of ${result.claim}, not of this run: nothing was touched.`);
  else
    lines.push(
      result.dropped.length
        ? `Dropped (${result.dropped.length}): ${result.dropped.map((s) => `schema \`${s}\``).join(", ")}${result.roles.length ? `; roles: ${result.roles.map((r) => `\`${r}\``).join(", ")}` : ""}; then the claim.`
        : "Dropped: nothing but the claim (the run made nothing there).",
    );
  if (result.failed.length) {
    lines.push("", `Could not drop (${result.failed.length}):`);
    for (const f of result.failed) lines.push(`- ${f.kind} \`${f.name}\`: ${md(f.error)}`);
  }
  lines.push(
    "",
    result.left.length
      ? `**Still in the database (${result.left.length}):** ${result.left.join(", ")}`
      : "Nothing of a fleet's is left in the database.",
  );
  return lines.join("\n");
}

/** The marker migration's rows in a client's schema: null when the table is not there. */
export async function markerRows(db, id) {
  const table = `${ident(clientSchemaOf(id))}.${STAGING_MIGRATION.table}`;
  const [made] = await db.query("SELECT to_regclass($1) IS NOT NULL AS made", [table]);
  if (!made?.made) return null;
  const [count] = await db.query(`SELECT count(*)::int AS n FROM ${table}`);
  return Number(count?.n ?? 0);
}

// --- running cos and requests ---------------------------------------------------------------------

/** Runs the built cos with the check's product and releases; never throws on a failing command. */
export function cosRunner({ cli, productFile, bundleDir, env, secrets, log }) {
  return (args, options = {}) =>
    new Promise((done) => {
      const started = Date.now();
      const argv = [
        cli,
        ...args,
        "--host-file",
        productFile,
        "--bundle-dir",
        bundleDir,
        "--unverified",
        "--no-gh",
        "--env",
        "staging",
      ];
      const child = spawn(process.execPath, argv, {
        env: { ...env, ...(options.env ?? {}) },
        stdio: ["ignore", "pipe", "pipe"],
      });
      let out = "";
      const take = (chunk) => {
        const text = sanitize(chunk.toString(), secrets());
        out += text;
        options.onOutput?.(out);
      };
      child.stdout.on("data", take);
      child.stderr.on("data", take);
      child.on("close", (code) => {
        log(
          `$ cos ${args.join(" ")}  (exit ${code}, ${((Date.now() - started) / 1000).toFixed(1)} s)`,
        );
        for (const line of out.split("\n")) if (line.trim()) log(`    ${line}`);
        done({ code: code ?? 1, out, ms: Date.now() - started });
      });
    });
}

/**
 * What a fetch that threw says, in a line: its name, its message, its cause's code and message
 * (a timeout, a reset, a DNS or TLS failure, a header fetch refused), and how long it took. No
 * header or body is in it, so no cookie or token.
 */
export function describeFetchError(error, ms) {
  const cause = error?.cause;
  const own = `${error?.name ?? "Error"}: ${error?.message ?? String(error)}`;
  const why = cause ? ` (cause ${[cause.code, cause.message].filter(Boolean).join(": ")})` : "";
  return `${own}${why}, after ${(ms / 1000).toFixed(1)} s`;
}

/** A request with a time limit; a network error is an answer of status 0, with what it threw. */
export async function request(fetchImpl, url, init = {}, timeoutMs = 20000) {
  const started = Date.now();
  try {
    const response = await fetchImpl(url, {
      ...init,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: response.status, response, ms: Date.now() - started };
  } catch (error) {
    const ms = Date.now() - started;
    const code = error?.cause?.code;
    return { status: 0, error: describeFetchError(error, ms), ms, ...(code ? { code } : {}) };
  }
}

/**
 * Waits until an address has stopped answering for its client: the host's 404 for a hostname it
 * no longer serves, or the name no longer resolving (ENOTFOUND, twice running: since PR #561 a
 * removed client's staff hostname has its Custom Domain, and with it its DNS record, detached).
 * Anything else (a 2xx, the client's own sign-in page, an edge error) is waited out, and is the
 * answer that fails it at the end. Returns `how` ("404" or "ENOTFOUND") when stopped.
 */
export async function waitUntilStopped(
  fetchImpl,
  url,
  { timeoutMs = 300000, intervalMs = 5000, sleep } = {},
) {
  const until = Date.now() + timeoutMs;
  let unresolved = 0;
  for (;;) {
    const last = await request(fetchImpl, url);
    if (last.status === 404) return { ...last, ok: true, how: "404" };
    unresolved = last.status === 0 && last.code === "ENOTFOUND" ? unresolved + 1 : 0;
    if (unresolved >= 2) return { ...last, ok: true, how: "ENOTFOUND" };
    if (Date.now() > until) return { ...last, ok: false };
    await sleep(intervalMs);
  }
}

/**
 * Waits until a hostname answers over HTTPS (any HTTP status) `times` times running, and returns
 * how long that took. One answer is not enough: in the third real run bravo's new staff hostname
 * answered its sign-in page, then gave no answer at all (status 0) to a request seconds later, as
 * its DNS and certificate reached Cloudflare's edges one by one.
 */
export async function settled(ctx, hostname, { times = 3 } = {}) {
  const start = Date.now();
  let streak = 0;
  let last;
  for (;;) {
    last = await request(ctx.fetch, `https://${hostname}/`);
    streak = last.status > 0 ? streak + 1 : 0;
    const seconds = (Date.now() - start) / 1000;
    if (streak >= times) return { ok: true, seconds };
    // Time runs out only while it does not answer: a run of answers is let finish.
    if (streak === 0 && Date.now() - start >= ctx.waitMs) return { ok: false, seconds, last };
    await ctx.sleep(streak ? 3000 : 10000);
  }
}

/** `settled`, or this step's failure naming the hostname: the seconds it took. */
async function settledOrFail(ctx, hostname) {
  const got = await settled(ctx, hostname);
  if (!got.ok) {
    fail(
      `${hostname} did not answer steadily within ${(ctx.waitMs / 1000).toFixed(0)} s (last: ${said(got.last)}): its DNS or certificate was not ready`,
    );
  }
  return got.seconds;
}

/**
 * The sign-in page's own server functions (`session.public.ts`: the session and the sign-in
 * methods), called as the page calls them from the browser, with no cookie: each must answer 200.
 * The page renders them in-process, so a 200 page proves nothing about them; the setup link's page
 * calls `getSession` over HTTP once it has read the token, and beta.16 refused it 401 on every
 * client (the request middleware is never told the function's file). Their ids are read from the
 * page's own script, as the browser finds them. Returns the problems, empty when all answered.
 */
export async function signInServerFnProblems(fetchImpl, hostname) {
  const origin = `https://${hostname}`;
  const page = await request(fetchImpl, `${origin}/sign-in`);
  if (page.status !== 200) return [`its sign-in page answered ${said(page)}`];
  const html = await page.response.text();
  const script = /\/assets\/session\.public-[\w-]+\.js/.exec(html)?.[0];
  if (!script) return ["its sign-in page names no session.public script"];
  const chunk = await request(fetchImpl, `${origin}${script}`);
  if (chunk.status !== 200) return [`${script} answered ${said(chunk)}`];
  const ids = [...new Set((await chunk.response.text()).match(/\b[a-f0-9]{64}\b/g) ?? [])];
  if (ids.length < 2) return [`${script} names ${ids.length} server functions, not 2`];
  const problems = [];
  for (const id of ids) {
    const answer = await request(fetchImpl, `${origin}/_serverFn/${id}`, {
      headers: { "x-tsr-serverFn": "true", origin },
    });
    if (answer.status !== 200) {
      const body = answer.response ? (await answer.response.text()).slice(0, 80) : "";
      problems.push(`server function ${id.slice(0, 8)}… answered ${said(answer)} ${body}`.trim());
    }
  }
  return problems;
}

/** An answer in words for a step's result: its status, or what the fetch threw. */
export function said(answer) {
  return answer.status === 0 ? `0 (no answer: ${answer.error})` : String(answer.status);
}

/** The same, with the time an answer took (a no-answer's time is in its error already). */
export function saidTimed(answer) {
  return answer.status === 0
    ? said(answer)
    : `${answer.status} in ${(answer.ms / 1000).toFixed(1)} s`;
}

/** Polls until `ok(answer)` or the time is up; returns the last answer. */
export async function waitFor(
  fetchImpl,
  url,
  ok,
  { timeoutMs = 600000, intervalMs = 5000, sleep } = {},
) {
  const until = Date.now() + timeoutMs;
  let last;
  for (;;) {
    last = await request(fetchImpl, url);
    if (await ok(last)) return { ...last, ok: true };
    if (Date.now() > until) return { ...last, ok: false };
    await sleep(intervalMs);
  }
}

/**
 * The DNS records `cos client hostname add` printed for a client's own domain: `TXT <name> <value>`
 * and `CNAME <name> <target>` lines (packages/create-composable-os clients.ts `dnsInstructions`).
 */
export function printedRecords(out) {
  const records = [];
  for (const line of String(out).split("\n")) {
    const m = /^\s+(TXT|CNAME)\s+(\S+)\s+(\S+)\s+\(/.exec(line);
    if (m) records.push({ type: m[1], name: m[2], content: m[3] });
  }
  return records;
}

function cookiesOf(response) {
  return response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

// --- the check ------------------------------------------------------------------------------------

/**
 * Runs `steps` in order. A step whose `needs` did not pass is skipped; one that throws is a
 * failure and the rest still run. Each result has its time.
 */
export async function runSteps(steps, ctx, onResult = () => {}) {
  const results = [];
  const passed = new Set();
  for (const step of steps) {
    const missing = (step.needs ?? []).filter((n) => !passed.has(n));
    if (missing.length) {
      const result = {
        id: step.id,
        name: step.name,
        status: "skipped",
        ms: null,
        note: `needs ${missing.join(", ")}`,
      };
      results.push(result);
      onResult(result);
      continue;
    }
    const started = Date.now();
    let result;
    try {
      const outcome = (await step.run(ctx)) ?? {};
      const status = outcome.status ?? "pass";
      result = {
        id: step.id,
        name: step.name,
        status,
        ms: Date.now() - started,
        note: outcome.note ?? "",
      };
      // A partial step did its work (a fleet installed, clients added), so what needs that runs;
      // it still fails the run's verdict (`verdict`).
      if (status === "pass" || status === "partial") passed.add(step.id);
    } catch (error) {
      result = {
        id: step.id,
        name: step.name,
        status: "fail",
        ms: Date.now() - started,
        note: error.message,
      };
    }
    results.push(result);
    onResult(result);
  }
  return results;
}

class StepFailure extends Error {}
const fail = (message) => {
  throw new StepFailure(message);
};
/** A cos command that must succeed, or the step fails with its error (and what it needed). */
async function must(ctx, args, options) {
  const run = await ctx.cos(args, options);
  if (run.code !== 0) {
    const why = explainFailure(run.out);
    fail(
      `cos ${args.slice(0, 2).join(" ")} exited ${run.code}: ${firstError(run.out)}${why ? ` (${why})` : ""}`,
    );
  }
  return run;
}

/**
 * Checks that cos attached the hostnames to the app Worker as Custom Domains (stage 66 step 8: the
 * fleet's domain is below its zone's apex, so `custom-domains`), and records them for the teardown.
 */
async function attached(ctx, hostnames) {
  if (!ctx.zoneId) return;
  const app = workerName(ctx.prefix, "app");
  const domains = await ctx.api.listDomains(ctx.accountId);
  for (const hostname of hostnames) {
    const found = domains.find((d) => d.hostname === hostname);
    if (!found || found.service !== app) {
      fail(
        `cos did not attach ${hostname} to ${app} (${found ? `it is ${found.service}'s` : "no Custom Domain"})`,
      );
    }
    ctx.record({ kind: "domain", name: hostname, id: found.id });
  }
}

/** The host's health on the callback hostname. */
async function hostHealth(ctx, version) {
  const url = `https://${ctx.hosts.callback}/api/health`;
  const answer = await waitFor(
    ctx.fetch,
    url,
    async (a) => {
      if (a.status !== 200) return false;
      const body = await a.response
        .clone()
        .json()
        .catch(() => ({}));
      return body.host === true && (!version || body.version === version);
    },
    { timeoutMs: ctx.waitMs, sleep: ctx.sleep },
  );
  return answer;
}

/** The staff address the check names each client's first admin with (stage 66 step 9). */
const staffEmail = (ctx, id) => `staff-${id}-${ctx.run}@staging-check.invalid`;

/**
 * A first admin's setup token the check makes itself (32 random bytes, base64url, as the owner's
 * `cos client first-admin-token` makes one), registered as a secret before any cos call, so no
 * line of the run can carry it. cos is given only its SHA-256 (ADR 0618): the token never reaches
 * cos, its arguments or its output.
 */
function setupToken(ctx) {
  const token = randomBytes(32).toString("base64url");
  ctx.addSecret(token);
  return { token, sha256: createHash("sha256").update(token).digest("hex") };
}

async function signUp(ctx, hostname, email, password, setupToken) {
  const origin = `https://${hostname}`;
  const answer = await request(ctx.fetch, `${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      // A client's first account is made only with its setup link (stage 66 step 9).
      ...(setupToken ? { "cos-first-admin-token": setupToken } : {}),
    },
    body: JSON.stringify({ email, password, name: "Staging check" }),
  });
  if (answer.status !== 200) {
    fail(`staff sign-up at ${hostname} answered ${said(answer)}`);
  }
  return { cookie: cookiesOf(answer.response), took: saidTimed(answer) };
}

async function signIn(ctx, hostname, email, password) {
  const origin = `https://${hostname}`;
  return request(ctx.fetch, `${origin}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ email, password }),
  });
}

/** An operation called with a cookie: its status, and its error's code when the body is JSON. */
async function staffOp(ctx, hostname, cookie, name, input = {}) {
  const origin = `https://${hostname}`;
  const send = () =>
    request(ctx.fetch, `${origin}/api/v1/op/${name}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": crypto.randomUUID(),
        origin,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(input),
    });
  const answer = await send();
  const text = answer.response ? await answer.response.text() : "";
  let code = null;
  let installing = false;
  let data = null;
  try {
    const body = JSON.parse(text);
    code = body?.error?.code ?? body?.code ?? null;
    installing = body?.error?.details?.installing === true;
    data = body?.data ?? null;
  } catch {
    code = null;
  }
  // No answer at all (the fetch threw): said with what it threw, and one repeat 5 s later, as
  // evidence only (a step never passes on it), so a result tells a passing blip from a route that
  // keeps failing (staging run 45994923824, steps 3 and 8).
  let repeat = null;
  if (answer.status === 0) {
    await ctx.sleep(5000);
    const again = await send();
    await again.response?.body?.cancel();
    repeat = saidTimed(again);
  }
  return {
    status: answer.status,
    code,
    installing,
    data,
    said: saidTimed(answer),
    ms: answer.ms,
    repeat,
  };
}

/**
 * Asks `id`'s customer.settings.get, as its admin, until its `hostMail` (ADR 0991) passes `ok`,
 * up to HOST_MAIL_BOUND_MS: a running host reads a registry change at its next check.
 */
export const HOST_MAIL_BOUND_MS = 60_000;
export const HOST_MAIL_POLL_MS = 5000;
export async function hostMailUntil(ctx, id, ok) {
  const tries = Math.ceil(HOST_MAIL_BOUND_MS / HOST_MAIL_POLL_MS) + 1;
  let last = null;
  let hostMail;
  for (let n = 1; n <= tries; n += 1) {
    last = await staffOp(ctx, ctx.hosts.staff[id], ctx.staff[id].cookie, "customer.settings.get");
    hostMail = last.status === 200 ? (last.data?.hostMail ?? null) : undefined;
    if (hostMail !== undefined && ok(hostMail)) {
      return { ok: true, said: `after ${((n - 1) * HOST_MAIL_POLL_MS) / 1000} s` };
    }
    if (n < tries) await ctx.sleep(HOST_MAIL_POLL_MS);
  }
  return {
    ok: false,
    said: `still not after ${HOST_MAIL_BOUND_MS / 1000} s: customer.settings.get last answered ${last?.said}, hostMail ${JSON.stringify(hostMail ?? null)}`,
  };
}

/**
 * How long a client's packs may take to answer after its first operation (issue #558): a pack's
 * read is asked every PACKS_POLL_MS while it answers 503 "still installing", up to this bound.
 */
export const PACKS_BOUND_MS = 120_000;
export const PACKS_POLL_MS = 5000;

/** The pack read the check's clients have (their product, `crm`, has Deals): a list of Deals' deals. */
const PACK_READ = { name: "record.list", input: { object: "deals.deal" } };

/**
 * Asks `id`'s pack read until it answers 200: "<id>'s packs answered after N s". Fails at once on
 * any other answer than 200 or 503 "still installing", and when the bound passes.
 */
export async function packsAnswer(ctx, id, when = "") {
  const started = Date.now();
  for (let tries = 1; ; tries += 1) {
    const op = await staffOp(
      ctx,
      ctx.hosts.staff[id],
      ctx.staff[id].cookie,
      PACK_READ.name,
      PACK_READ.input,
    );
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    if (op.status === 200) return `${id}'s packs answered${when} after ${seconds} s`;
    if (!(op.status === 503 && op.installing)) {
      fail(
        `${id}'s ${PACK_READ.name} of ${PACK_READ.input.object}${when} answered ${opFailed(op)}`,
      );
    }
    if (tries * PACKS_POLL_MS >= PACKS_BOUND_MS) {
      fail(
        `${id}'s packs were still installing${when} after ${PACKS_BOUND_MS / 1000} s (${tries} tries)`,
      );
    }
    await ctx.sleep(PACKS_POLL_MS);
  }
}

/**
 * How long a client's first staff operation may take: a fresh client's (step 3) and the first
 * after an upgrade (step 5). It no longer waits for the client's packs to install (issue #558):
 * at most 2 s for the check (cos-app's SHIPPED_WAIT_MS), the rest the call itself. Measured on
 * real Cloudflare (staging run 46042041938): 3.9 s and 4.9 s on fresh clients, 3.7 s each after
 * the upgrade; before #559 it was 15 to 19 s. 8 s catches that wait and leaves the measured
 * figures room, so the check does not flake on them.
 */
export const FIRST_OP_BOUND_MS = 8000;

/** The first operations that answered 200 but took longer than the bound, in words. */
export function slowFirsts(firsts) {
  return firsts
    .filter((f) => f.own.status === 200 && f.own.ms > FIRST_OP_BOUND_MS)
    .map((f) => `${f.id}'s first person.list took ${f.own.said}`);
}

/** A staff operation's failure, in words: what it answered and what a repeat answered. */
function opFailed(op) {
  return `${op.said}${op.repeat ? `; a repeat 5 s later answered ${op.repeat}` : ""}`;
}

async function clientList(ctx) {
  const run = await must(ctx, ["client", "list"]);
  return parseClientList(run.out);
}

/** The app Worker's deployed release, from its bindings (works with no zone). */
async function deployedVersion(ctx) {
  const bindings = await ctx.api.scriptBindings(ctx.accountId, workerName(ctx.prefix, "app"));
  return bindings.find((b) => b.name === "COS_RELEASE_VERSION")?.text ?? null;
}

/**
 * What is wrong with the staging fleet's email sending as deployed (ADR 0618, "A fleet's
 * gatekeepers"), one line each; none when the email-send gatekeeper Worker is there with
 * `SENDER_DOMAINS_PER_CLIENT=true` and the runner binds it as `GATEKEEPER_EMAIL_SEND`. Reads only
 * the run's own Workers, by their exact names.
 */
/**
 * The Workflows the staging fleet's runner defines, as the account lists them: `<prefix>-
 * automation-staging` (every automation runs in it) and `<prefix>-hello-staging`. Uploading the
 * runner does not create them; the deploy engine's `PUT /workflows/{name}` does. Names missing,
 * one line; none when both are there for the run's runner.
 */
export const WORKFLOWS = Object.freeze(["automation", "hello"]);

/**
 * What is wrong with the install on Postgres (stage 67 step 13), one line each: the fleet's one
 * Hyperdrive configuration named with the run's prefix, and its `registry` and `deployment`
 * schemas in the check's database.
 */
export async function postgresInstallProblems(ctx) {
  const problems = [];
  const { schemas } = await databaseContents(ctx.db);
  for (const schema of ["registry", "deployment"]) {
    if (!schemas.includes(schema))
      problems.push(`the install made no ${schema} schema in the check's database`);
  }
  const configs = (await inventory(ctx.api, ctx.accountId, ctx.prefix)).items.filter(
    (i) => i.kind === "hyperdrive",
  );
  if (configs.length !== 1)
    problems.push(
      `the account holds ${configs.length} Hyperdrive configurations named ${ctx.prefix}, not the fleet's one`,
    );
  return problems;
}
export async function workflowProblems(api, accountId, prefix) {
  const listed = await api.listWorkflows(accountId);
  const names = new Set(listed.map((w) => w.name ?? w.id));
  const missing = WORKFLOWS.map((w) => `${prefix}-${w}-staging`).filter(
    (name) => owned(name, prefix) && !names.has(name),
  );
  return missing.length
    ? [`no Workflow ${missing.join(", ")} in the account: the runner's Workflows were not created`]
    : [];
}

export async function emailGatekeeperProblems(api, accountId, prefix) {
  const gatekeeper = workerName(prefix, "gatekeeper-email-send");
  const runner = workerName(prefix, "runner");
  if (!owned(gatekeeper, prefix) || !owned(runner, prefix)) throw new Error("not the run's names");
  const problems = [];
  const scripts = (await api.listScripts(accountId)).map((s) => s.id);
  if (!scripts.includes(gatekeeper)) {
    problems.push(`no ${gatekeeper} Worker is deployed`);
  } else {
    const own = await api.scriptBindings(accountId, gatekeeper);
    const flag = own.find((b) => b.name === "SENDER_DOMAINS_PER_CLIENT");
    if (flag?.text !== "true") {
      problems.push(
        `${gatekeeper} has SENDER_DOMAINS_PER_CLIENT=${JSON.stringify(flag?.text ?? null)}, not "true"`,
      );
    }
  }
  const bound = (await api.scriptBindings(accountId, runner)).find(
    (b) => b.name === "GATEKEEPER_EMAIL_SEND",
  );
  if (bound?.type !== "service" || bound.service !== gatekeeper) {
    problems.push(
      `${runner} does not bind GATEKEEPER_EMAIL_SEND to ${gatekeeper} (${bound ? `${bound.type} ${bound.service ?? ""}`.trim() : "no binding"})`,
    );
  }
  return problems;
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * What an export folder holds, checked here and not only as cos says: each database part's and
 * each file's sha256 against its manifest, recomputed from the bytes on disk (review of #541, F5).
 */
export function exportFacts(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const problems = [];
  for (const part of manifest.database?.parts ?? []) {
    const path = join(dir, part.path);
    if (!existsSync(path)) problems.push(`part ${part.path} is missing`);
    else if (sha256(readFileSync(path)) !== part.sha256) problems.push(`part ${part.path} differs`);
  }
  for (const file of manifest.files ?? []) {
    const path = join(dir, "files", file.key);
    if (!existsSync(path)) problems.push(`file ${file.key} is missing`);
    else if (sha256(readFileSync(path)) !== file.sha256) problems.push(`file ${file.key} differs`);
  }
  const rows = {};
  for (const part of manifest.database?.parts ?? []) {
    const path = join(dir, part.path);
    if (!existsSync(path)) continue;
    let statements;
    try {
      const read = JSON.parse(readFileSync(path, "utf8"));
      statements =
        read.format === PG_EXPORT_FORMAT
          ? pgPartStatements(read, manifest.client)
          : read.statements;
    } catch {
      problems.push(`part ${part.path} is not an export's part`);
      continue;
    }
    for (const [table, unit] of rowUnits(statements ?? [])) {
      rows[table] = [...(rows[table] ?? []), unit];
    }
  }
  return {
    counts: manifest.database?.counts ?? {},
    // Every row the export's statements hold, by table (`rowUnits`).
    rows,
    files: (manifest.files ?? []).map((f) => `${f.key} ${f.sha256}`).sort(),
    // The client's product (stage 81 step 3) and the packs derived from it (re-review of #553),
    // absent from an export made before each was carried.
    product: manifest.product,
    packs: manifest.packs,
    problems,
  };
}

/** A Postgres export's format (packages/db postgres-transfer.ts, `SCHEMA_EXPORT_FORMAT`). */
export const PG_EXPORT_FORMAT = "cos-pg-export/1";

/** A value of a row as a literal, the way an export writes one (`pgPartStatements`). */
function pgLiteral(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (/[\r\n]/.test(text)) return `CAST(X'${Buffer.from(text, "utf8").toString("hex")}' AS TEXT)`;
  return `'${text.replaceAll("'", "''")}'`;
}

/**
 * A Postgres export's part (stage 67 step 13; packages/db postgres-transfer.ts: each table's rows
 * one jsonb array, the first part's `source`) as the statements an export writes, so the one
 * comparison (`rowUnits`, `compareExports`) reads both: each row an `INSERT INTO "t" ("c1", …)
 * VALUES (…)` with its columns in name order and each value a literal (NULL, a number or boolean
 * as written, text quoted, hex when it holds a line break, a jsonb object or array its JSON
 * quoted); the source as schema statements (the migrations recorded, each extension table's
 * definition, indexes and foreign keys), the client's own schema name taken out of them so two
 * clients' exports compare.
 */
export function pgPartStatements(part, client) {
  const own = client ? clientSchemaOf(client) : null;
  const local = (text) =>
    own ? String(text).replaceAll(`"${own}".`, "").replaceAll(`${own}.`, "") : String(text);
  const out = [];
  for (const name of part.source?.migrations ?? []) out.push(`-- migration ${name}`);
  for (const t of part.source?.extensionTables ?? []) {
    const columns = t.columns.map(
      (c) =>
        `${ident(c.name)} ${c.type}${c.notNull ? " NOT NULL" : ""}${c.default !== null && c.default !== undefined ? ` DEFAULT ${c.default}` : ""}`,
    );
    if (t.primaryKey?.length) columns.push(`PRIMARY KEY (${t.primaryKey.map(ident).join(", ")})`);
    out.push(`CREATE TABLE ${ident(t.name)} (${columns.join(", ")})`);
    for (const index of t.indexes ?? []) out.push(local(index));
    for (const fk of t.foreignKeys ?? [])
      out.push(`-- foreign key ${fk.name} ${local(fk.definition)}`);
  }
  for (const { table, rows } of part.tables ?? []) {
    for (const row of JSON.parse(rows)) {
      const columns = Object.keys(row).sort();
      out.push(
        `INSERT INTO ${ident(table)} (${columns.map(ident).join(", ")}) VALUES (${columns.map((c) => pgLiteral(row[c])).join(", ")})`,
      );
    }
  }
  return out;
}

const SCRATCH = '"_cos_import_scratch"';
const TABLE_OF = /^(?:INSERT INTO|UPDATE) ("(?:[^"]|"")+"|[A-Za-z_]\w*)/;
const unquote = (ident) =>
  ident.startsWith('"') ? ident.slice(1, -1).replaceAll('""', '"') : ident;

/**
 * An export's statements as one unit per row, by table: an INSERT (with the scratch statements a
 * large row is built from before it) or a keyed UPDATE, as the export wrote it (packages/db
 * sql-export.ts); the schema's statements under "(schema)"; `sqlite_sequence` under its name.
 */
export function rowUnits(statements) {
  const out = [];
  let pending = [];
  for (const sql of statements) {
    if (sql.startsWith(`INSERT INTO ${SCRATCH}`) || sql.startsWith(`UPDATE ${SCRATCH}`)) {
      pending.push(sql);
      continue;
    }
    if (sql.startsWith(`DELETE FROM ${SCRATCH}`)) continue;
    const m = TABLE_OF.exec(sql);
    if (!m) {
      out.push(["(schema)", sql]);
      continue;
    }
    out.push([unquote(m[1]), [...pending, sql].join("\n")]);
    pending = [];
  }
  return out;
}

/** Splits `a, 'b, c', (d, e)` at its top-level commas, quotes and brackets respected. */
function topLevel(list) {
  const out = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (quote) {
      if (c === quote) {
        if (list[i + 1] === quote) i += 1;
        else quote = null;
      }
    } else if (c === "'" || c === '"') quote = c;
    else if (c === "(") depth += 1;
    else if (c === ")") depth -= 1;
    else if (c === "," && depth === 0) {
      out.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(list.slice(start).trim());
  return out;
}

/** A text literal's value ('…' with '' doubled), or null for any other literal. */
function textOf(literal) {
  if (typeof literal !== "string") return null;
  if (/^'(?:[^']|'')*'$/.test(literal)) return literal.slice(1, -1).replaceAll("''", "'");
  const cast = /^CAST\(X'([0-9A-Fa-f]*)' AS TEXT\)$/.exec(literal);
  return cast ? Buffer.from(cast[1], "hex").toString("utf8") : null;
}

/**
 * A row's columns and their literals as the export wrote them (packages/db sql-export.ts:
 * `INSERT INTO "t" (c1, c2) VALUES (v1, v2)`, the row's own statement last in its unit), or null.
 */
function rowOf(unit) {
  const sql = unit.split("\n").at(-1);
  const m = /^INSERT INTO (?:"(?:[^"]|"")+"|\w+) \((.*?)\) VALUES \((.*)\)$/s.exec(sql);
  if (!m) return null;
  const columns = topLevel(m[1]).map(unquote);
  const values = topLevel(m[2]);
  if (columns.length !== values.length) return null;
  return Object.fromEntries(columns.map((c, i) => [c, values[i]]));
}

/** One column's text value in a row's INSERT, or null. */
export function columnOf(unit, column) {
  const row = rowOf(unit);
  return row && Object.hasOwn(row, column) ? textOf(row[column]) : null;
}

/** The names of the columns two rows' INSERTs differ in (never their values). */
function differing(before, after) {
  const a = rowOf(before);
  const b = rowOf(after);
  if (!a || !b) return null;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((c) => a[c] !== b[c]).sort();
}

/** Each table's primary key columns, from the export's CREATE TABLE statements. */
function primaryKeys(schema) {
  const keys = {};
  for (const sql of schema) {
    const m = /^CREATE TABLE (?:IF NOT EXISTS )?("(?:[^"]|"")+"|\w+)\s*\((.*)\)[^)]*$/s.exec(sql);
    if (!m) continue;
    const entries = topLevel(m[2]);
    const table = /^PRIMARY KEY\s*\((.*)\)/i;
    const whole = entries.map((e) => table.exec(e)).find(Boolean);
    const cols = whole
      ? topLevel(whole[1]).map((c) => unquote(c.split(/\s+/)[0]))
      : entries
          .filter((e) => /\bPRIMARY KEY\b/i.test(e) && !table.test(e))
          .map((e) => unquote(/^("(?:[^"]|"")+"|\S+)/.exec(e)[1]));
    if (cols.length) keys[unquote(m[1])] = cols;
  }
  return keys;
}

/** The core_settings keys the host's own crons write to a running client. */
const CRON_SETTINGS = Object.freeze([
  // The app's 10-minute tick, its embeddings catch-up (runEmbeddingCron → backfillEmbeddingQueue,
  // packages/core/src/ai/embedding.ts): how far the backfill of core_search_docs has got, written
  // only when the client has an embedding model. An import queues every embedded record again.
  "embedding_backfill",
  // The runner's minute tick, customer sign-up's watch (watchSubscriberSignup,
  // packages/core/src/customers/subscriber-signup.ts): whether a plan is on sale, written only
  // while "anyone starting a subscription" is on.
  "customer_signup_subscribers_state",
  // The runner's minute tick, the duplicate scan (runDuplicateCron → duplicate.scan → runScan,
  // packages/core/src/duplicates/cron.ts and scan.ts): its one state row (backfill, cursors, a full
  // scan in progress, the last nightly run), saved by every call. A call runs on any tick while
  // work is pending (the name-key backfill, a full scan, a backlog: a client's first scan is a
  // full one) and once a night from 02:00 in the org's timezone (staging run 46047280283).
  "duplicate_scan",
]);

/**
 * The core_audit operations the host's crons write to a running client by themselves. A shipped
 * pack's `extension.install` is not here: it is allowed only with the reinstall it records
 * (`REINSTALL`).
 */
const CRON_AUDITS = Object.freeze([
  // The runner's minute tick, customer sign-up's watch (subscriber-signup.ts): a plan went on sale.
  "customer.signupOpened",
  // The runner's minute tick, the duplicate scan (cron.ts): each call runs `duplicate.scan`
  // through the pipeline as the system, so each is one audit row (staging run 46047280283).
  "duplicate.scan",
]);

/**
 * The tables the host writes to a running client by itself (a cron tick, its first operation),
 * each with the narrowest difference allowed between an export and the re-export of its import:
 * `name` picks the row's name in `by` (null: not the host's), `add`/`change`/`remove` what may
 * happen to a row so named. Every other table, and every other row of these, must be in both
 * exactly as it was, no more and no fewer (review of #562, S1). `FILLED` names the columns a
 * cron may fill in an existing row.
 */
export const HOST_WRITTEN = Object.freeze({
  // The runner's minute tick (runAutomationCron → onceFor, apps/runner/src/automations/
  // schedule.ts) marks each day's and hour's scan done (`~dateRelative`, `~dateRelativeZoned`);
  // retention (packages/core/src/retention.ts) deletes the markers of hours gone by.
  core_automation_counters: {
    by: "automation_id",
    name: (unit) => {
      const id = columnOf(unit, "automation_id");
      return id?.startsWith("~") ? id : null;
    },
    add: true,
    remove: true,
  },
  core_audit: {
    by: "operation",
    name: (unit) => {
      const operation = columnOf(unit, "operation");
      return CRON_AUDITS.includes(operation) ? operation : null;
    },
    add: true,
  },
  core_settings: {
    by: "key",
    name: (unit) => {
      const key = columnOf(unit, "key");
      return CRON_SETTINGS.includes(key) ? key : null;
    },
    add: true,
    change: true,
  },
  // The runner's stamp of its last shipped-pack install (PR #559, apps/runner/src/extensions/
  // shipped-stamp.ts): an export leaves it out and an import deletes it (`HOST_ONLY_META`), so the
  // imported client gains it again after its first operation.
  core_meta: {
    by: "key",
    name: (unit) => (columnOf(unit, "key") === "shipped_install" ? "shipped_install" : null),
    add: true,
    change: true,
  },
  // The duplicate scan (runScan → queueUpsertPairs, queueDropStalePairs, and a full scan's end,
  // packages/core/src/duplicates/scan.ts and pairs.ts): open pairs found are upserted (rules,
  // details, updated_at), open pairs not found again or of records gone are deleted. A dismissed
  // or merged pair is a person's decision and is never written by it.
  core_duplicate_pair: {
    by: "object/a_id/b_id",
    name: (unit) =>
      columnOf(unit, "status") === "open"
        ? `${columnOf(unit, "object")}/${columnOf(unit, "a_id")}/${columnOf(unit, "b_id")}`
        : null,
    add: true,
    change: true,
    remove: true,
  },
});

/**
 * Columns a cron may fill in an existing row, from NULL only, every other column the same: the
 * duplicate scan's backfill (`backfillChunk`, packages/core/src/duplicates/scan.ts) sets
 * `name_key` on people and organisations written before migration 0320, without touching
 * `updated_at`.
 */
export const FILLED = Object.freeze({
  core_person: ["name_key"],
  core_organisation: ["name_key"],
});

/**
 * A shipped pack installed again on this host (review of #562): an imported client's extension
 * workspace is this host's own, new, and a commit's id carries its time, so `commitShipped` gives
 * a new commit and `installOne` (packages/core/src/extensions/shipped.ts) installs the unchanged
 * pack again through `extension.install` (`installExtension`, packages/core/src/extensions/
 * install.ts). That runs on the client's first staff or outside operation, its assistant or its
 * MCP (`ensureShippedExtensions`, apps/app/src/server/operations.ts and http/api.ts): no cron and
 * no page reaches it. For a pack whose manifest and schema are unchanged it writes exactly:
 * - `core_extensions`: its row updated in place, only `commit_oid` (the new commit) and
 *   `updated_at` (the on-conflict update; `manifest`, `version`, `status` are the same values);
 * - `core_extension_versions`: one row added, the pack and the new commit (`installed_at`,
 *   `installed_by` with it);
 * - `core_automations`: each of its automations' rows updated in place, only `commit_oid` and
 *   `updated_at` (`automationSyncStatements`, packages/core/src/automations/registry.ts);
 * - `core_audit`: one `extension.install` row, its input naming the pack.
 * No `x_*` table or view changes (its reconcile plan is empty), and its routine-mail notice is
 * deduplicated. A pack may be reinstalled only if it is one of the client's own (its product's:
 * no pack is always shipped, `shippedExtensions` lists exactly those).
 */
export const REINSTALL = Object.freeze({
  core_extensions: ["commit_oid", "updated_at"],
  core_automations: ["commit_oid", "updated_at"],
});

const multiset = (units) => {
  const m = new Map();
  for (const u of units) m.set(u, (m.get(u) ?? 0) + 1);
  return m;
};
/** Units of `a` not in `b`, as a multiset difference. */
const minus = (a, b) => {
  const left = multiset(b);
  const out = [];
  for (const u of a) {
    const n = left.get(u) ?? 0;
    if (n > 0) left.set(u, n - 1);
    else out.push(u);
  }
  return out;
};
const tally = (names) => {
  const m = new Map();
  for (const n of names) m.set(n, (m.get(n) ?? 0) + 1);
  return [...m].map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(", ");
};
const embeddingKey = (unit) => `${columnOf(unit, "object_type")}:${columnOf(unit, "record_id")}`;
const without = (list, gone) => {
  const drop = new Set(gone);
  return list.filter((u) => !drop.has(u));
};
const auditInputId = (unit) => {
  try {
    return JSON.parse(columnOf(unit, "input") ?? "null")?.id ?? null;
  } catch {
    return null;
  }
};

/**
 * Finds the shipped packs installed again on this host (`REINSTALL`), each with every write that
 * install makes and nothing else, and takes those writes out of `diff`. Returns the packs.
 */
function takeReinstalls(diff, packs) {
  const reinstalled = [];
  const ext = diff.core_extensions;
  if (!ext) return reinstalled;
  const of = (d, column, id) =>
    d ? [d.missing, d.extra].map((l) => l.filter((u) => columnOf(u, column) === id)) : [[], []];
  for (const id of packs) {
    const [before, after] = of(ext, "id", id);
    if (before.length !== 1 || after.length !== 1) continue;
    const changed = differing(before[0], after[0]);
    if (!changed?.every((c) => REINSTALL.core_extensions.includes(c))) continue;
    const commit = columnOf(after[0], "commit_oid");
    const audits = (diff.core_audit?.extra ?? []).filter(
      (u) => columnOf(u, "operation") === "extension.install" && auditInputId(u) === id,
    );
    const [versionsGone, versionsAdded] = of(diff.core_extension_versions, "extension_id", id);
    if (audits.length !== 1 || versionsGone.length !== 0) continue;
    if (versionsAdded.length !== 1 || columnOf(versionsAdded[0], "commit_oid") !== commit) continue;
    const [autosBefore, autosAfter] = of(diff.core_automations, "extension_id", id);
    const paired = autosBefore.map((u) =>
      autosAfter.find((v) => columnOf(v, "id") === columnOf(u, "id")),
    );
    const autosOk =
      autosBefore.length === autosAfter.length &&
      paired.every(
        (v, n) =>
          v &&
          columnOf(v, "commit_oid") === commit &&
          (differing(autosBefore[n], v) ?? ["?"]).every((c) =>
            REINSTALL.core_automations.includes(c),
          ),
      );
    if (!autosOk) continue;
    ext.missing = without(ext.missing, before);
    ext.extra = without(ext.extra, after);
    diff.core_audit.extra = without(diff.core_audit.extra, audits);
    diff.core_extension_versions.extra = without(diff.core_extension_versions.extra, versionsAdded);
    if (diff.core_automations) {
      diff.core_automations.missing = without(diff.core_automations.missing, autosBefore);
      diff.core_automations.extra = without(diff.core_automations.extra, autosAfter);
    }
    reinstalled.push(id);
  }
  return reinstalled;
}

/**
 * What an import must preserve (review of #562, S1): every table exactly as it was, row for row,
 * no more and no fewer, except the host's own writes: `HOST_WRITTEN`, each in its narrowest way;
 * a shipped pack installed again on this host (`REINSTALL`), with exactly the writes it makes;
 * and the search index, which an import queues again (`requeue-embeddings`): each record of the
 * export's `core_embedding` must be in the re-export's `core_embedding` or its queue. An
 * AUTOINCREMENT table's next id may only grow. `allowed` names each allowed difference (tables,
 * counts, packs, and the settings keys, audit operations and markers). A failure names a changed
 * row by its key and the columns that differ, never a value. Files and packs are compared as
 * before.
 */
export function compareExports(a, b) {
  const problems = [];
  const allowed = [];
  const rowsKnown = Boolean(a.rows && b.rows);
  for (const table of new Set([...Object.keys(a.counts), ...Object.keys(b.counts)])) {
    // Rows the export's statements show are compared one by one below; a table they do not show
    // (no statement read for it) is held to its count.
    const shown = rowsKnown && ((a.rows[table] ?? []).length || (b.rows[table] ?? []).length);
    if (!shown && (a.counts[table] ?? 0) !== (b.counts[table] ?? 0)) {
      problems.push(`${table}: ${a.counts[table] ?? 0} rows, then ${b.counts[table] ?? 0}`);
    }
  }
  if (rowsKnown) {
    const keys = primaryKeys([...(a.rows["(schema)"] ?? []), ...(b.rows["(schema)"] ?? [])]);
    const diff = {};
    for (const table of new Set([...Object.keys(a.rows), ...Object.keys(b.rows)])) {
      if (table === "sqlite_sequence") continue;
      const before = a.rows[table] ?? [];
      const after = b.rows[table] ?? [];
      diff[table] = { before, missing: minus(before, after), extra: minus(after, before) };
    }
    // The search index: queued again by the import, or embedded again by the tick since.
    const embedded = new Set([
      ...(b.rows.core_embedding ?? []).map(embeddingKey),
      ...(b.rows.core_embedding_queue ?? []).map(embeddingKey),
    ]);
    const wasIndexed = new Set([
      ...(a.rows.core_embedding ?? []).map(embeddingKey),
      ...(a.rows.core_embedding_queue ?? []).map(embeddingKey),
    ]);
    for (const table of ["core_embedding", "core_embedding_queue"]) {
      const d = diff[table];
      if (!d) continue;
      const lost = d.missing.filter((u) => !embedded.has(embeddingKey(u)));
      const stray = d.extra.filter((u) => !wasIndexed.has(embeddingKey(u)));
      if (d.missing.length - lost.length || d.extra.length - stray.length) {
        allowed.push(
          `${table}: ${d.extra.length - stray.length} added, ${d.missing.length - lost.length} gone (requeued by the import or embedded again)`,
        );
      }
      d.missing = lost;
      d.extra = stray;
    }
    // Shipped packs installed again on this host, each with exactly its writes.
    const packs = String(a.packs ?? "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const reinstalled = takeReinstalls(diff, packs);
    if (reinstalled.length) {
      allowed.push(
        `shipped packs installed again on this host: ${reinstalled.join(", ")} (each: core_extensions commit_oid and updated_at, its core_automations the same, one core_extension_versions row, one extension.install audit row)`,
      );
    }
    for (const [table, d] of Object.entries(diff)) {
      let { missing, extra } = d;
      const rule = HOST_WRITTEN[table];
      if (rule) {
        const addedNames = [];
        const goneNames = [];
        const changedNames = [];
        const extraNames = new Map();
        for (const u of extra) {
          const n = rule.name(u);
          if (n !== null) extraNames.set(n, [...(extraNames.get(n) ?? []), u]);
        }
        const consumed = [];
        missing = missing.filter((u) => {
          const n = rule.name(u);
          if (n === null) return true;
          if (rule.change && extraNames.get(n)?.length) {
            consumed.push(extraNames.get(n).pop());
            changedNames.push(n);
            return false;
          }
          if (rule.remove) {
            goneNames.push(n);
            return false;
          }
          return true;
        });
        extra = without(extra, consumed).filter((u) => {
          const n = rule.name(u);
          if (n !== null && rule.add) {
            addedNames.push(n);
            return false;
          }
          return true;
        });
        const parts = [
          addedNames.length ? `+${addedNames.length} (${rule.by} ${tally(addedNames)})` : "",
          changedNames.length
            ? `${changedNames.length} changed (${rule.by} ${tally(changedNames)})`
            : "",
          goneNames.length ? `−${goneNames.length} (${rule.by} ${tally(goneNames)})` : "",
        ].filter(Boolean);
        if (parts.length) allowed.push(`${table}: ${parts.join(", ")}`);
      }
      if (table === "(schema)") {
        if (missing.length) {
          problems.push(
            `${missing.length} of the export's schema statements are not in the import as they were`,
          );
        }
        if (extra.length) {
          problems.push(`${extra.length} schema statements in the import were not in the export`);
        }
        continue;
      }
      // A row is named by its key: the rule's, the table's primary key, or its id. A row lost and
      // one added under the same key is a changed row, named with the columns that differ.
      const keyColumns = rule ? rule.by.split("/") : (keys[table] ?? ["id"]);
      const keyOf = (u) => {
        const parts = keyColumns.map((c) => columnOf(u, c) ?? rowOf(u)?.[c] ?? null);
        return parts.every((p) => p !== null && p !== undefined) ? parts.join("/") : null;
      };
      const changed = [];
      const filled = [];
      const pairedExtra = [];
      missing = missing.filter((u) => {
        const k = keyOf(u);
        const match =
          k === null ? undefined : extra.find((v) => !pairedExtra.includes(v) && keyOf(v) === k);
        if (!match) return true;
        pairedExtra.push(match);
        const columns = differing(u, match) ?? ["?"];
        const before = rowOf(u);
        // Filled by a cron: only its columns differ, each NULL in the export.
        if (
          FILLED[table] &&
          columns.every((c) => FILLED[table].includes(c) && before?.[c] === "NULL")
        ) {
          filled.push(`${k} (columns ${columns.join(", ")})`);
          return false;
        }
        changed.push(`${k} (columns ${columns.join(", ")})`);
        return false;
      });
      extra = without(extra, pairedExtra);
      if (filled.length)
        allowed.push(
          `${table}: ${filled.length} filled by the duplicate scan's backfill: ${filled.join("; ")}`,
        );
      const named = (units) => {
        const ks = units.map(keyOf).filter((k) => k !== null);
        return ks.length ? ` (${keyColumns.join("/")} ${tally(ks)})` : "";
      };
      if (changed.length) {
        problems.push(
          `${table}: ${changed.length} rows changed by ${keyColumns.join("/")}: ${changed.join("; ")}`,
        );
      }
      if (missing.length) {
        problems.push(
          `${table}: ${missing.length} of the export's ${d.before.length} rows not in the import${named(missing)}`,
        );
      }
      if (extra.length) {
        problems.push(
          `${table}: ${extra.length} rows in the import that were not in the export${named(extra)}`,
        );
      }
    }
    const seq = (rows) =>
      new Map(
        (rows.sqlite_sequence ?? []).flatMap((u) => {
          const m = /VALUES \('((?:[^']|'')*)', (\d+)\)$/.exec(u);
          return m ? [[m[1], Number(m[2])]] : [];
        }),
      );
    const seqB = seq(b.rows);
    for (const [name, n] of seq(a.rows)) {
      if ((seqB.get(name) ?? 0) < n)
        problems.push(`${name}'s next id went back: ${n}, then ${seqB.get(name) ?? 0}`);
    }
  }
  const fa = new Set(a.files);
  const fb = new Set(b.files);
  for (const f of fa)
    if (!fb.has(f)) problems.push(`file ${f.split(" ")[0]} not imported as it was`);
  for (const f of fb)
    if (!fa.has(f)) problems.push(`file ${f.split(" ")[0]} was not in the export`);
  if (a.product !== b.product) {
    problems.push(
      `product: ${a.product ?? "(none carried)"}, then ${b.product ?? "(none carried)"}`,
    );
  }
  // The differences allowed, beside the problems (not one of them).
  Object.defineProperty(problems, "allowed", { value: allowed });
  return problems;
}

/**
 * The automation step 3c fires (packs/deals/automations.ts `wonOnboarding`): a deal moved to the
 * Won stage gets three onboarding tasks linked to it, written by the client's runner.
 */
export const WON_AUTOMATION = Object.freeze({
  label: "Won deal → onboarding",
  stage: "Won",
  tasks: Object.freeze(["Kick-off call", "Send welcome pack", "Set up account"]),
});
/** How long the won deal's tasks may take to appear (a queue, a Workflow, its first step). */
export const AUTOMATION_BOUND_MS = 180_000;
export const AUTOMATION_POLL_MS = 5000;

/** Steps 0 to 8 (docs/deploying.md, "Proving a host of many clients on Cloudflare"). */
export function checkSteps() {
  const { a, b, imported, late } = CLIENTS;
  const noZone =
    "no zone given: no client hostname is reachable without one (see step 0), so this is not proved";
  const page = (ctx, id) =>
    waitFor(ctx.fetch, `https://${ctx.hosts.staff[id]}/sign-in`, (x) => x.status === 200, {
      timeoutMs: ctx.waitMs,
      sleep: ctx.sleep,
    });
  return [
    {
      id: "account",
      name: "0. The account: workers.dev, the zone, nothing of this run there yet",
      async run(ctx) {
        const notes = [];
        const subdomain = await ctx.api.workersSubdomain(ctx.accountId);
        if (!subdomain)
          fail(
            "The account has no workers.dev subdomain: the operator's Worker is reached there. Set one (Workers & Pages) and run again.",
          );
        // It names the account: masked, and cut out of everything written.
        ctx.addSecret(subdomain);
        ctx.subdomain = subdomain;
        if (ctx.zone) {
          const zones = await ctx.api.listZones(ctx.accountId);
          const zone = zones.find((z) => z.name === ctx.zone);
          if (!zone)
            fail(
              `The zone ${ctx.zone} is not an active zone of this account (or the token cannot read it).`,
            );
          ctx.zoneId = zone.id;
          notes.push(`zone ${ctx.zone} found; the fleet's domain is ${ctx.hosts.domain}`);
        } else {
          notes.push(
            "no zone given: cos has no zone to attach the fleet's hostnames on, so no client is reachable, and the steps that need one are partial",
          );
        }
        if (ctx.clientZone) {
          const zones = await ctx.api.listZones(ctx.accountId);
          const zone = zones.find((z) => z.name === ctx.clientZone);
          if (!zone)
            fail(`The client zone ${ctx.clientZone} is not an active zone of this account.`);
          ctx.clientZoneId = zone.id;
          notes.push(`client zone ${ctx.clientZone} found, for a client's own domain`);
        }
        const before = await inventory(ctx.api, ctx.accountId, ctx.prefix, [
          ctx.zoneId,
          ctx.clientZoneId,
        ]);
        if (before.unlisted.length)
          fail(
            `the account cannot be fully listed (${before.unlisted.join("; ")}): the teardown could not prove it left nothing, so nothing is made`,
          );
        if (before.items.length)
          fail(
            `the account already holds ${before.items.length} things named ${ctx.prefix}: run the workflow with mode remove first`,
          );
        // The check's own Postgres (stage 67 step 13): empty of any fleet, and claimed for this run
        // before anything is made, so the teardown drops only what this run made there.
        if (!ctx.db) fail("no database: the check runs on Postgres, FLEET_DATABASE_URL");
        await claimDatabase(ctx.db, ctx.prefix);
        notes.push("the check's database holds no fleet, and is claimed for this run");
        return { note: notes.join("; ") };
      },
    },
    {
      id: "install",
      needs: ["account"],
      name: "1. cos fleet keys, cos fleet install",
      async run(ctx) {
        await must(ctx, ["fleet", "keys", "--out", ctx.keysFile]);
        const install = await must(ctx, [
          "fleet",
          "install",
          "--cloudflare",
          "--keys-file",
          ctx.keysFile,
          "--callback-hostname",
          ctx.hosts.callback,
          "--domain",
          ctx.hosts.domain,
          "--version",
          VERSIONS.from,
          "--location",
          ctx.location,
          "--ai",
          "off",
          // The zone the fleet's domain is on: cos attaches its hostnames there (stage 66 step 8).
          ...(ctx.zone ? ["--zone", ctx.zone] : []),
          "--yes",
        ]);
        await ctx.snapshot();
        // On Postgres: the fleet's Hyperdrive configuration, its registry and its state there.
        const onPostgres = await postgresInstallProblems(ctx);
        if (onPostgres.length) fail(onPostgres.join("; "));
        const version = await deployedVersion(ctx);
        if (version !== VERSIONS.from) fail(`the app Worker runs ${version}, not ${VERSIONS.from}`);
        const flows = await workflowProblems(ctx.api, ctx.accountId, ctx.prefix);
        if (flows.length) fail(flows.join("; "));
        await attached(ctx, [ctx.hosts.callback]);
        const notes = [
          `on Postgres: one Hyperdrive configuration named ${ctx.prefix}, the registry and deployment schemas in the check's database`,
          `the runner's Workflows ${WORKFLOWS.map((w) => `${ctx.prefix}-${w}-staging`).join(" and ")} exist`,
          `installed ${VERSIONS.from} in ${(install.ms / 1000).toFixed(0)} s (AI off, location ${ctx.location}); the app Worker runs it`,
        ];
        if (!ctx.zoneId) {
          return {
            status: "partial",
            note: `${notes.join("; ")}; the host's health on the callback hostname is not checked: ${noZone}`,
          };
        }
        const health = await hostHealth(ctx, VERSIONS.from);
        if (!health.ok)
          fail(
            `the host's health on the callback hostname did not answer ${VERSIONS.from} (last: ${health.status}${health.error ? ` ${health.error}` : ""})`,
          );
        notes.push("the callback hostname answers the host's health");
        return { note: notes.join("; ") };
      },
    },
    {
      id: "add",
      needs: ["install"],
      name: "2. cos client add, two clients",
      async run(ctx) {
        // Each client's first account is made with its setup token, which step 3 uses.
        const tokens = { [a]: setupToken(ctx), [b]: setupToken(ctx) };
        ctx.setupTokens = { [a]: tokens[a].token, [b]: tokens[b].token };
        // A client's own domain is step 4b's (cos-front): `--web-hostname` would make a custom
        // hostname on a domain nobody can prove (`.example`).
        // `--no-wait`: the check measures each hostname's wait itself, below.
        const add = (id) =>
          must(ctx, [
            "client",
            "add",
            id,
            "--location",
            ctx.location,
            "--no-wait",
            "--admin",
            staffEmail(ctx, id),
            "--admin-token-sha256",
            tokens[id].sha256,
            ...CLIENT_PRODUCT,
            "--yes",
          ]);
        const first = await add(a);
        const second = await add(b);
        const list = await clientList(ctx);
        for (const id of [a, b]) {
          if (list[id]?.status !== "active") fail(`${id} is ${list[id]?.status} after its add`);
        }
        const { schemas } = await databaseContents(ctx.db);
        for (const id of [a, b]) {
          if (!schemas.includes(clientSchemaOf(id)))
            fail(`${id} has no schema ${clientSchemaOf(id)} in the check's database after its add`);
        }
        await attached(ctx, [ctx.hosts.staff[a], ctx.hosts.staff[b]]);
        const reported = (out) => /Added \S+ in ([\d.]+) s/.exec(out)?.[1];
        // Each new staff hostname, until it answers steadily: the third real run's bravo answered
        // its sign-in page once and then not at all on a later request (status 0).
        const waits = [];
        for (const id of [a, b]) {
          if (!ctx.zoneId) break;
          waits.push(`${id} ${(await settledOrFail(ctx, ctx.hosts.staff[id])).toFixed(0)} s`);
        }
        return {
          note: `each its own schema (${clientSchemaOf(a)}, ${clientSchemaOf(b)}); ${a}: ${reported(first.out) ?? "?"} s inside cos, ${(first.ms / 1000).toFixed(1)} s for the command, its staff hostname attached by cos; ${b}: ${reported(second.out) ?? "?"} s, ${(second.ms / 1000).toFixed(1)} s; both active, schema ${list[a]?.schema}${waits.length ? `; each staff hostname answering steadily after: ${waits.join(", ")}` : ""}`,
        };
      },
    },
    {
      id: "requests",
      needs: ["add"],
      name: "3. Requests: sign-in pages, A never serves B, the host's health",
      async run(ctx) {
        const notes = [];
        // The app's own workers.dev address decides no client: a client is reached by its hostname.
        const dev = await request(
          ctx.fetch,
          `https://${workerName(ctx.prefix, "app")}.${ctx.subdomain}.workers.dev/sign-in`,
        );
        notes.push(
          `the app's workers.dev address answers ${dev.status}${dev.status === 404 ? " (the unknown hostname's answer: a client is decided by its hostname only)" : ""}`,
        );
        if (!ctx.zoneId) return { status: "partial", note: `${notes.join("; ")}; ${noZone}` };
        for (const id of [a, b]) {
          const answer = await page(ctx, id);
          if (!answer.ok)
            fail(`${id}'s staff sign-in page did not answer 200 (last: ${said(answer)})`);
        }
        notes.push("both staff sign-in pages answer 200");
        // The page's server functions, signed out, as the browser calls them (beta.16's 401).
        for (const id of [a, b]) {
          const problems = await signInServerFnProblems(ctx.fetch, ctx.hosts.staff[id]);
          if (problems.length)
            fail(`${id}'s sign-in page's server functions, signed out: ${problems.join("; ")}`);
        }
        notes.push("each sign-in page's server functions answer 200 signed out");
        for (const id of [a, b]) {
          const email = staffEmail(ctx, id);
          const password = randomBytes(18).toString("base64url");
          ctx.addSecret(password);
          // The first account, with the client's setup token (stage 66 step 9).
          const signedUp = await signUp(
            ctx,
            ctx.hosts.staff[id],
            email,
            password,
            ctx.setupTokens?.[id],
          );
          ctx.staff[id] = { email, password, cookie: signedUp.cookie };
          ctx.addSecret(ctx.staff[id].cookie);
          notes.push(`${id}'s staff sign-up answered ${signedUp.took}`);
        }
        // Each client's first staff operation, then one more on the same client, timed: whether
        // a slow or missing answer is the first call's alone. A fresh client's first call waits
        // at most a moment for its packs' install (issue #558), so it must answer within
        // FIRST_OP_BOUND_MS. Both clients are tried before the step fails, so a result shows
        // whether the second fresh client fails too (review of #557).
        const firsts = [];
        for (const id of [a, b]) {
          const own = await staffOp(ctx, ctx.hosts.staff[id], ctx.staff[id].cookie, "person.list");
          const answered = own.status === 200 || own.repeat?.startsWith("200 ");
          const next = answered
            ? await staffOp(ctx, ctx.hosts.staff[id], ctx.staff[id].cookie, "person.list")
            : null;
          firsts.push({ id, own, next });
          notes.push(
            `${id}'s first person.list answered ${opFailed(own)}${next ? `; the next answered ${opFailed(next)}` : ""}`,
          );
        }
        const failed = firsts.filter((f) => f.own.status !== 200);
        if (failed.length) {
          fail(
            `${failed
              .map((f) => `${f.id}'s staff session at ${f.id} answered ${opFailed(f.own)}`)
              .join("; ")} (${notes.filter((n) => /sign-up|person\.list/.test(n)).join("; ")})`,
          );
        }
        const slow = slowFirsts(firsts);
        if (slow.length)
          fail(`${slow.join("; ")}: more than ${FIRST_OP_BOUND_MS / 1000} s for a first operation`);
        // Each fresh client's packs finish installing within PACKS_BOUND_MS (issue #558).
        for (const id of [a, b]) notes.push(await packsAnswer(ctx, id));
        // A's cookie at B is answered as no cookie is: the same refusal (status and code; the
        // bodies may differ in a request id).
        const other = await staffOp(ctx, ctx.hosts.staff[b], ctx.staff[a].cookie, "person.list");
        const none = await staffOp(ctx, ctx.hosts.staff[b], "", "person.list");
        if (none.status < 400)
          fail(`${b} answered ${opFailed(none)} to an operation with no session`);
        if (other.status !== none.status || other.code !== none.code) {
          fail(
            `${a}'s session at ${b}'s address answered ${opFailed(other)} ${other.code}, not as no session (${opFailed(none)} ${none.code})`,
          );
        }
        // B's password at A is a wrong password there: 401, never a rate limit or an error.
        const crossed = await signIn(
          ctx,
          ctx.hosts.staff[a],
          ctx.staff[b].email,
          ctx.staff[b].password,
        );
        if (crossed.status !== 401)
          fail(`${b}'s password at ${a}'s address answered ${said(crossed)}, not 401`);
        notes.push(
          `each client's staff session works at its own address; ${a}'s is no session at ${b}'s (${none.status}), and ${b}'s password is a wrong one at ${a}'s (401)`,
        );
        const health = await hostHealth(ctx, VERSIONS.from);
        if (!health.ok) fail(`the host's health on the callback hostname answered ${said(health)}`);
        notes.push("the host's health answers on the callback hostname");
        // A file of A's own, for the export to carry (step 6).
        const origin = `https://${ctx.hosts.staff[a]}`;
        const upload = await request(ctx.fetch, `${origin}/api/media?name=probe.png`, {
          method: "POST",
          headers: {
            "content-type": "image/png",
            origin,
            cookie: ctx.staff[a].cookie,
            "idempotency-key": crypto.randomUUID(),
          },
          body: PROBE_PNG,
        });
        if (upload.status < 200 || upload.status >= 300)
          fail(`the picture upload at ${a} answered ${said(upload)}`);
        ctx.uploaded = sha256(PROBE_PNG);
        notes.push(`a picture uploaded at ${a}`);
        return { note: notes.join("; ") };
      },
    },
    {
      id: "automations",
      needs: ["requests"],
      name: "3c. A record written at one client fires that client's automations only",
      async run(ctx) {
        if (!ctx.zoneId) return { status: "partial", note: noZone };
        const at = (id, name, input = {}) =>
          staffOp(ctx, ctx.hosts.staff[id], ctx.staff[id].cookie, name, input);
        const ok = async (id, name, input) => {
          const op = await at(id, name, input);
          if (op.status !== 200) fail(`${id}'s ${name} answered ${opFailed(op)}`);
          return op.data;
        };
        // The automation, as each client lists it: the same pack's, so the same id at both.
        const listed = await ok(a, "automation.list", {});
        const automation = listed?.items?.find((x) => x.label === WON_AUTOMATION.label);
        if (!automation) fail(`${a} lists no automation "${WON_AUTOMATION.label}"`);
        if (automation.status !== "active")
          fail(`${a}'s "${WON_AUTOMATION.label}" is ${automation.status}, not active`);
        const stages = await ok(a, "record.list", { object: "deals.stage", limit: 50 });
        const won = stages?.items?.find(
          (s) => s.values?.type === "won" && s.values?.name === WON_AUTOMATION.stage,
        );
        if (!won) fail(`${a} has no ${WON_AUTOMATION.stage} stage of deals.stage`);
        // A deal made at alpha, then won: the stage's change is the trigger.
        const made = await ok(a, "record.create", {
          object: "deals.deal",
          values: { name: `${ctx.prefix} staging check` },
        });
        const deal = made?.id;
        if (!deal) fail(`${a}'s record.create of deals.deal gave no id`);
        await ok(a, "record.update", {
          object: "deals.deal",
          id: deal,
          values: { stage: won.id, value: 1000 },
        });
        const bound = ctx.automationWaitMs ?? AUTOMATION_BOUND_MS;
        const started = Date.now();
        let titles = [];
        for (;;) {
          const tasks = await ok(a, "task.list", { linkedRecordId: deal, limit: 50 });
          titles = (tasks?.items ?? []).map((t) => t.title);
          if (WON_AUTOMATION.tasks.every((t) => titles.includes(t))) break;
          if (Date.now() - started >= bound)
            fail(
              `${a}'s won deal has ${titles.length ? `only the tasks ${titles.join(", ")}` : "no task"} after ${bound / 1000} s: its automation did not run`,
            );
          await ctx.sleep(AUTOMATION_POLL_MS);
        }
        const seconds = ((Date.now() - started) / 1000).toFixed(0);
        const runs = await ok(a, "automation.runs", {
          record: { object: "deals.deal", id: deal },
          limit: 50,
        });
        const run = runs?.items?.find((r) => r.automationId === automation.id);
        if (!run) fail(`${a} has no run of "${WON_AUTOMATION.label}" for its won deal`);
        if (run.status === "failed") fail(`${a}'s run of "${WON_AUTOMATION.label}" failed`);
        // Nothing of it at bravo: no run of the automation, no onboarding task, no such deal.
        const theirs = await ok(b, "automation.runs", { id: automation.id, limit: 50 });
        if (theirs?.items?.length)
          fail(`${b} has ${theirs.items.length} runs of "${WON_AUTOMATION.label}"; it won no deal`);
        const theirTasks = await ok(b, "task.list", {
          filter: { field: "title", op: "eq", value: WON_AUTOMATION.tasks[0] },
          limit: 50,
        });
        if (theirTasks?.items?.length)
          fail(`${b} has a task "${WON_AUTOMATION.tasks[0]}"; only ${a}'s deal was won`);
        const theirDeals = await ok(b, "record.list", { object: "deals.deal", limit: 50 });
        if (theirDeals?.items?.some((d) => d.id === deal)) fail(`${a}'s deal is listed at ${b}`);
        return {
          note: `a deal won at ${a} ran its "${WON_AUTOMATION.label}" (run ${run.status}) and made its ${WON_AUTOMATION.tasks.length} tasks within ${seconds} s; ${b} has no run of it, no such task and not the deal`,
        };
      },
    },
    {
      id: "front",
      needs: ["add"],
      name: "3b. cos-front, and a change from a sibling client refused",
      async run(ctx) {
        if (!ctx.zoneId) return { status: "partial", note: noZone };
        const notes = [];
        // Rule (b): a POST to A's staff hostname from B's is refused before any route.
        const refused = await request(
          ctx.fetch,
          `https://${ctx.hosts.staff[a]}/api/v1/op/person.list`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              origin: `https://${ctx.hosts.staff[b]}`,
            },
            body: "{}",
          },
        );
        if (refused.status !== 403)
          fail(`a POST to ${a} from ${b}'s hostname answered ${refused.status}, not 403`);
        notes.push(`a POST to ${a} from ${b}'s hostname is refused (403)`);
        // A zone without Cloudflare for SaaS: cos sets up nothing of clients' own domains there
        // (stage 66 step 8, M3), so cos-front is reached by nothing. Partial, never failed.
        if (!(await ctx.api.saasEnabled(ctx.zoneId))) {
          return {
            status: "partial",
            note: `${notes.join("; ")}; cos-front and a client's own domain are not checked: Cloudflare for SaaS is not enabled on ${ctx.zone}`,
          };
        }
        // A hostname cos-front reaches that is no client's: the CNAME target itself.
        const target = `https://clients.${ctx.hosts.domain}/`;
        const unknown = await waitFor(ctx.fetch, target, (x) => x.status === 404, {
          timeoutMs: ctx.waitMs,
          sleep: ctx.sleep,
        });
        if (!unknown.ok) fail(`${target} did not answer 404 (last: ${unknown.status})`);
        const policy = unknown.response?.headers.get("content-security-policy") ?? "";
        if (!policy.includes("frame-ancestors 'none'"))
          fail(`cos-front's 404 has no frame-ancestors policy (${policy || "none"})`);
        notes.push("an unknown hostname at cos-front answers 404 with its policy");
        if (!ctx.clientZoneId) {
          return {
            status: "partial",
            note: `${notes.join("; ")}; a verified client's own domain is not checked: give --client-zone (a second spare zone)`,
          };
        }
        // A client's own domain: added, its records written into the client zone, verified once
        // Cloudflare proves it, then served by cos-front, then removed.
        const own = `www.${ctx.prefix}.${ctx.clientZone}`;
        const added = await must(ctx, ["client", "hostname", "add", a, own]);
        const records = printedRecords(added.out);
        if (!records.some((r) => r.type === "CNAME"))
          fail(`cos client hostname add printed no CNAME for ${own}`);
        for (const r of records) {
          const made = await ctx.api.createDnsRecord(ctx.clientZoneId, {
            type: r.type,
            name: r.name,
            content: r.content,
            ttl: 60,
            ...(r.type === "CNAME" ? { proxied: false } : {}),
          });
          ctx.record({
            kind: "dns",
            name: `${r.name}#${r.type}`,
            id: made.id,
            zone: ctx.clientZoneId,
          });
        }
        const until = Date.now() + ctx.waitMs;
        for (;;) {
          const verified = await ctx.cos([
            "client",
            "hostname",
            "verify",
            a,
            own,
            "--no-wait",
            "--yes",
          ]);
          if (verified.code === 0) break;
          if (Date.now() > until)
            fail(`${own} was not proved in time: ${firstError(verified.out)}`);
          await ctx.sleep(30000);
        }
        const served = await waitFor(ctx.fetch, `https://${own}/`, (x) => x.status === 200, {
          timeoutMs: ctx.waitMs,
          sleep: ctx.sleep,
        });
        if (!served.ok) fail(`${own} did not answer 200 once verified (last: ${served.status})`);
        const body = (await served.response?.text()) ?? "";
        if (!body.includes("Coming soon")) fail(`${own} did not serve the holding page`);
        notes.push(
          `${a}'s own domain, proved by its CNAME and named by its _cos-client TXT, serves the holding page`,
        );
        await must(ctx, ["client", "hostname", "remove", a, own, "--yes"]);
        notes.push("and is removed again");
        return { note: notes.join("; ") };
      },
    },
    {
      id: "sender",
      needs: ["add", "requests"],
      name: "4. cos client sender add, verify, unverify: the host's built-in mail follows",
      async run(ctx) {
        const notes = [];
        await must(ctx, ["client", "sender", "add", a, ctx.hosts.sender, "--yes"]);
        await must(ctx, ["client", "sender", "verify", a, ctx.hosts.sender, "--yes"]);
        // ADR 0991: once verified, the client's host mail is no-reply@ the domain, with nothing
        // set up in the app; the admin's settings say so within the registry check.
        const address = `no-reply@${ctx.hosts.sender}`;
        const on = await hostMailUntil(ctx, a, (m) => m?.address === address);
        if (!on.ok) fail(`${a}'s host's mail did not become ${address} once verified (${on.said})`);
        notes.push(
          `${a}'s settings show its host's mail from ${address} once verified (${on.said})`,
        );
        await must(ctx, ["client", "sender", "unverify", a, ctx.hosts.sender, "--yes"]);
        const off = await hostMailUntil(ctx, a, (m) => m !== null && m?.address === null);
        if (!off.ok) fail(`${a}'s host's mail was not taken away once unverified (${off.said})`);
        notes.push(`and none once unverified again (${off.said})`);
        return { note: notes.join("; ") };
      },
    },
    {
      id: "gatekeeper",
      needs: ["install"],
      name: "4a. The fleet's email-send gatekeeper: deployed, sending per client, bound",
      async run(ctx) {
        const problems = await emailGatekeeperProblems(ctx.api, ctx.accountId, ctx.prefix);
        if (problems.length) fail(problems.join("; "));
        return {
          note: `${workerName(ctx.prefix, "gatekeeper-email-send")} is deployed with SENDER_DOMAINS_PER_CLIENT=true, and the runner binds it as GATEKEEPER_EMAIL_SEND`,
        };
      },
    },
    {
      id: "send",
      name: "4b. A send (refused unverified, or real)",
      async run(ctx) {
        // `cos fleet install` installs the email-send gatekeeper (step 4a) and step 4 checks the
        // host's built-in mail follows the verified domain (ADR 0991), but a real send needs a
        // domain onboarded to Email Sending in this account: not automated here.
        return {
          status: "not checked",
          note: `the gatekeeper is checked in step 4a and the host's built-in mail in step 4; a real send needs a domain onboarded to Email Sending, which this check does not do; ${ctx.sendingDomain ? `the sending domain ${ctx.sendingDomain} was given and not used` : "no sending domain was given"}`,
        };
      },
    },
    {
      id: "upgrade",
      needs: ["add"],
      name: "5. cos fleet upgrade on Postgres: one client's migration and the smoke check made to fail, then a success",
      async run(ctx) {
        const notes = [];
        const before = await clientList(ctx);
        for (const id of [a, b]) {
          if (before[id]?.schema === String(STAGING_MIGRATION.schema))
            fail(`${id} is already at schema ${STAGING_MIGRATION.schema} before the upgrade`);
        }
        // The check's database is a throwaway: there is no backup to take, and the run says so.
        const upgrade = (env) =>
          ctx.cos(
            [
              "fleet",
              "upgrade",
              "--cloudflare",
              "--keys-file",
              ctx.keysFile,
              "--version",
              VERSIONS.to,
              "--backup-taken",
              "--yes",
            ],
            env ? { env } : {},
          );
        // 1. bravo's migration made to fail and the smoke check too. On Postgres each client is
        //    migrated in a transaction of its own: bravo is left as it was and paused, alpha is
        //    migrated, the Workers are uploaded, the smoke check fails, the previous Workers go
        //    back and alpha keeps its migrated schema (no bookmark: the provider's backup is the
        //    way back). The release is not taken, so the second upgrade below brings bravo across.
        const one = await upgrade({ COS_FLEET_FORCE_FAILURE: `migration:${b},smoke` });
        if (one.code === 0) fail("the upgrade made to fail succeeded");
        if (
          !new RegExp(
            `${b}: migration \\S+ failed \\(.*\\); its schema is as it was and it stays paused`,
          ).test(one.out)
        )
          fail(`${b}'s failed migration was not reported left as it was: ${firstError(one.out)}`);
        if (!new RegExp(`left as they were, paused: ${b}(?:$|[,\\s])`, "m").test(one.out))
          fail(`${b} was not reported left behind: ${firstError(one.out)}`);
        if (!/Rolled back/.test(one.out))
          fail(`the failed smoke check was not rolled back: ${firstError(one.out)}`);
        // Without a zone the real smoke check fails first (no callback hostname), and the switch
        // is never reached: a rollback all the same, but not the one asked for.
        const switched = /COS_FLEET_FORCE_FAILURE=smoke: made to fail/.test(one.out);
        const mid = await clientList(ctx);
        if (mid[a]?.status !== "active" || mid[a]?.schema !== String(STAGING_MIGRATION.schema))
          fail(
            `${a} is ${JSON.stringify(mid[a])} after the rollback, not active at schema ${STAGING_MIGRATION.schema} (on Postgres its migration stays)`,
          );
        if (mid[b]?.status !== "paused" || mid[b]?.schema !== before[b]?.schema)
          fail(
            `${b} is ${JSON.stringify(mid[b])} after its failed migration, not paused at schema ${before[b]?.schema} as it was`,
          );
        // In the database itself: alpha's schema has the migration's table and row, bravo's not.
        const alphaRows = await markerRows(ctx.db, a);
        if (alphaRows !== 1)
          fail(
            `${a}'s schema holds ${alphaRows ?? "no"} ${STAGING_MIGRATION.table} rows, not the migration's one`,
          );
        if ((await markerRows(ctx.db, b)) !== null)
          fail(`${b}'s schema has ${STAGING_MIGRATION.table}: its failed migration was kept`);
        const afterOne = await deployedVersion(ctx);
        if (afterOne !== VERSIONS.from)
          fail(`after the rollback the app Worker runs ${afterOne}, not ${VERSIONS.from}`);
        if (ctx.zoneId) {
          if (!(await hostHealth(ctx, VERSIONS.from)).ok)
            fail(`after the rollback the host does not answer ${VERSIONS.from}`);
          // alpha served by the previous release over its migrated schema.
          const answer = await page(ctx, a);
          if (!answer.ok)
            fail(
              `${a}'s sign-in page answers ${said(answer)} on ${VERSIONS.from} after the rollback`,
            );
          if (ctx.staff[a]) {
            const own = await staffOp(ctx, ctx.hosts.staff[a], ctx.staff[a].cookie, "person.list");
            if (own.status !== 200)
              fail(
                `${a}'s person.list on ${VERSIONS.from} after the rollback answered ${opFailed(own)}`,
              );
          }
        }
        notes.push(
          `${b}'s migration and the smoke check made to fail (${(one.ms / 1000).toFixed(0)} s): ${b} left as it was (schema ${before[b]?.schema}, paused, no ${STAGING_MIGRATION.table}), ${a} migrated (schema ${STAGING_MIGRATION.schema}, its row there), the app Worker ${VERSIONS.from} again${ctx.zoneId ? ` and serving ${a} over its migrated schema` : ""}${switched ? "" : " (the real smoke check failed first: the switch was not reached)"}`,
        );
        if (!ctx.zoneId) {
          // bravo served again as it is, for the steps after.
          await must(ctx, ["client", "resume", b]);
          notes.push(
            `the successful upgrade is not run: its smoke check is on the callback hostname, which needs a zone; ${b} resumed at schema ${before[b]?.schema}`,
          );
          return { status: "partial", note: notes.join("; ") };
        }
        if (!switched) fail("the smoke check failed for real before the switch was reached");
        // 2. A real one: alpha has nothing to apply, bravo is brought across; an update resumes
        //    only the clients it paused, so bravo stays paused until it is resumed.
        const two = await upgrade(null);
        if (two.code !== 0) fail(`the upgrade to ${VERSIONS.to} failed: ${firstError(two.out)}`);
        if (!new RegExp(`${b}: 1 migrations, schema ${STAGING_MIGRATION.schema}`).test(two.out))
          fail(`${b} was not brought across by the second upgrade: ${firstError(two.out)}`);
        const behind = await clientList(ctx);
        if (behind[b]?.status !== "paused")
          fail(`${b} is ${behind[b]?.status} after the second upgrade, not still paused`);
        await must(ctx, ["client", "resume", b]);
        if (!(await hostHealth(ctx, VERSIONS.to)).ok)
          fail(`after the upgrade the host does not answer ${VERSIONS.to}`);
        const afterTwo = await deployedVersion(ctx);
        if (afterTwo !== VERSIONS.to) fail(`after the upgrade the app Worker runs ${afterTwo}`);
        const after = await clientList(ctx);
        for (const id of [a, b]) {
          if (after[id]?.status !== "active")
            fail(`${id} is ${after[id]?.status} after the upgrade`);
          if (after[id]?.schema !== String(STAGING_MIGRATION.schema))
            fail(`${id} is at schema ${after[id]?.schema}, not ${STAGING_MIGRATION.schema}`);
          if ((await markerRows(ctx.db, id)) !== 1)
            fail(`${id}'s schema does not hold the migration's one ${STAGING_MIGRATION.table} row`);
        }
        for (const id of [a, b]) {
          const answer = await page(ctx, id);
          if (!answer.ok) fail(`${id}'s sign-in page answers ${said(answer)} after the upgrade`);
        }
        // Each client's first staff operation on the new Workers (new isolates), timed and
        // bounded as a fresh client's is in step 3 (issue #558).
        const firsts = [];
        for (const id of [a, b]) {
          if (!ctx.staff[id]) continue;
          const own = await staffOp(ctx, ctx.hosts.staff[id], ctx.staff[id].cookie, "person.list");
          if (own.status !== 200)
            fail(`${id}'s first person.list after the upgrade answered ${opFailed(own)}`);
          firsts.push({ id, own });
          notes.push(`${id}'s first person.list after the upgrade answered ${own.said}`);
        }
        const slow = slowFirsts(firsts);
        if (slow.length)
          fail(`after the upgrade ${slow.join("; ")}: more than ${FIRST_OP_BOUND_MS / 1000} s`);
        for (const f of firsts) notes.push(await packsAnswer(ctx, f.id, " after the upgrade"));
        const gatekeeper = await emailGatekeeperProblems(ctx.api, ctx.accountId, ctx.prefix);
        if (gatekeeper.length) fail(`after the upgrade: ${gatekeeper.join("; ")}`);
        ctx.upgraded = true;
        notes.push(
          "the email-send gatekeeper still deployed, sending per client and bound after the upgrade",
        );
        notes.push(
          `then ${VERSIONS.from} → ${VERSIONS.to} (${(two.ms / 1000).toFixed(0)} s): ${b} brought across and resumed, both clients at schema ${STAGING_MIGRATION.schema} with the migration's row, served, ${VERSIONS.to} answers`,
        );
        return { note: notes.join("; ") };
      },
    },
    {
      id: "export",
      needs: ["add"],
      name: "6. cos client export, then import as a third client",
      async run(ctx) {
        await must(ctx, ["client", "export", a, "--out", ctx.exportDir, "--yes"]);
        await must(ctx, [
          "client",
          "import",
          imported,
          "--from",
          ctx.exportDir,
          "--no-wait",
          "--yes",
        ]);
        await attached(ctx, [ctx.hosts.staff[imported]]);
        if (ctx.zoneId) await settledOrFail(ctx, ctx.hosts.staff[imported]);
        await must(ctx, ["client", "export", imported, "--out", ctx.reexportDir, "--yes"]);
        const first = exportFacts(ctx.exportDir);
        const again = exportFacts(ctx.reexportDir);
        const compared = compareExports(first, again);
        const problems = [
          ...first.problems.map((p) => `${a}'s export: ${p}`),
          ...again.problems.map((p) => `${imported}'s export: ${p}`),
          ...compared,
        ];
        const rows = Object.values(first.counts).reduce((x, y) => x + y, 0);
        if (!Object.keys(first.counts).length || rows === 0)
          problems.push(`${a}'s export counts no rows`);
        // The product it runs goes with it, and comes in with the import (stage 81 step 3).
        if (first.product !== CLIENT_PRODUCT[1])
          problems.push(
            `${a}'s export carries the product ${first.product}, not ${CLIENT_PRODUCT[1]}`,
          );
        if (ctx.upgraded && first.counts[STAGING_MIGRATION.table] !== 1)
          problems.push(`${STAGING_MIGRATION.table} (the upgrade's row) is not in the export`);
        if (ctx.uploaded && !first.files.some((f) => f.endsWith(` ${ctx.uploaded}`)))
          problems.push(`the picture uploaded at ${a} is not in its export`);
        if (problems.length)
          fail(
            `the export or the import is not as it should be: ${problems.slice(0, 5).join("; ")}${compared.allowed.length ? `; allowed, the host's own since: ${compared.allowed.join("; ")}` : ""}`,
          );
        const notes = [
          `${a} exported (${Object.keys(first.counts).length} tables, ${rows} rows, ${first.files.length} files, every hash recomputed from the bytes), imported as ${imported}, exported again: every row of the export in it as it was and nothing else but the host's own writes, the same file hashes, product and packs (${first.product}: ${first.packs})${compared.allowed.length ? `; what the host wrote to ${imported} since: ${compared.allowed.join("; ")}` : ""}`,
        ];
        if (!ctx.zoneId) {
          return {
            status: "partial",
            note: `${notes.join("; ")}; ${imported}'s sign-in page is not checked and the export carries no uploaded file: ${noZone}`,
          };
        }
        const answer = await page(ctx, imported);
        if (!answer.ok) fail(`${imported}'s sign-in page answered ${said(answer)}`);
        notes.push(`${imported}'s sign-in page answers`);
        return { note: notes.join("; ") };
      },
    },
    {
      id: "concurrent",
      needs: ["add"],
      name: "7. Two operator commands at once: the second is refused",
      async run(ctx) {
        let started;
        const holding = new Promise((resolve) => {
          started = resolve;
        });
        let firstEnded = null;
        const first = ctx
          .cos(["client", "add", late, ...CLIENT_PRODUCT, "--yes"], {
            onOutput: (out) => {
              if (/registry: /.test(out)) started();
            },
          })
          .then((r) => {
            firstEnded = Date.now();
            return r;
          });
        await Promise.race([holding, first]);
        const secondStarted = Date.now();
        const second = await ctx.cos(["client", "export", b, "--yes"]);
        const firstRun = await first;
        if (firstRun.code !== 0) fail(`the first command failed: ${firstError(firstRun.out)}`);
        if (second.code === 0) {
          // The add finished before the export began: no overlap, so nothing was shown.
          if (firstEnded !== null && firstEnded <= secondStarted) {
            return {
              status: "partial",
              note: `cos client add ${late} finished before cos client export ${b} started: the two did not overlap, so the refusal is not shown`,
            };
          }
          fail("the second command was not refused while the first held the operator's Worker");
        }
        if (!/Another operator's command/.test(second.out))
          fail(`the second command failed otherwise: ${firstError(second.out)}`);
        return {
          note: `cos client add ${late} held the operator's Worker; cos client export ${b} beside it was refused before it changed anything; the add finished`,
        };
      },
    },
    {
      id: "remove",
      needs: ["add"],
      name: "8. cos client remove: its hostnames stop answering, the other is untouched",
      async run(ctx) {
        await must(ctx, ["client", "remove", a, "--yes"]);
        const list = await clientList(ctx);
        if (list[a]) fail(`${a} is still listed after the remove`);
        // On Postgres its schema and its query reader go with it.
        if ((await databaseContents(ctx.db)).schemas.includes(clientSchemaOf(a)))
          fail(`${a}'s schema ${clientSchemaOf(a)} is still in the database after its remove`);
        const [reader] = await ctx.db.query(READER_NAME, [clientSchemaOf(a)]);
        if (reader && (await roleThere(ctx.db, reader.rolname)))
          fail(`${a}'s query reader role is still there after its remove`);
        if (list[b]?.status !== "active") fail(`${b} is ${list[b]?.status} after ${a} was removed`);
        if (!ctx.zoneId) return { status: "partial", note: `${a} removed, ${b} active; ${noZone}` };
        // The host serves the change within its registry refresh (10 s); the staff hostname's
        // Custom Domain is detached by the remove (PR #561), so its name may stop resolving
        // instead, once DNS caches let go.
        const gone = await waitUntilStopped(ctx.fetch, `https://${ctx.hosts.staff[a]}/sign-in`, {
          sleep: ctx.sleep,
          ...(ctx.stoppedWaitMs !== undefined ? { timeoutMs: ctx.stoppedWaitMs } : {}),
        });
        if (!gone.ok) fail(`${a}'s address still answers ${said(gone)}`);
        const answer = await request(ctx.fetch, `https://${ctx.hosts.staff[b]}/sign-in`);
        if (answer.status !== 200) fail(`${b}'s sign-in page answers ${said(answer)}`);
        if (!ctx.staff[b]) fail(`${b} has no staff session to check (step 3 did not make one)`);
        const own = await staffOp(ctx, ctx.hosts.staff[b], ctx.staff[b].cookie, "person.list");
        if (own.status !== 200) fail(`${b}'s staff session answers ${opFailed(own)}`);
        return {
          note: `${a}'s address ${gone.how === "404" ? "answers the unknown hostname's 404" : "no longer resolves (ENOTFOUND, twice running: its Custom Domain detached)"}; ${b} answers and its staff stay signed in`,
        };
      },
    },
  ];
}

// --- commands -------------------------------------------------------------------------------------

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--"))
      out[argv[i].slice(2)] = argv[i + 1]?.startsWith("--") ? "" : (argv[++i] ?? "");
  }
  return out;
}

function workDir(run) {
  const dir = join(ENV.RUNNER_TEMP || tmpdir(), `fleet-staging-${prefixOf(run)}`);
  if (dir.startsWith(`${ROOT}/`)) throw new Error("the work folder must be outside the checkout");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function summary(text) {
  if (ENV.GITHUB_STEP_SUMMARY) appendFileSync(ENV.GITHUB_STEP_SUMMARY, `${text}\n\n`);
}

/**
 * Masks a secret in the Actions log through `fleet-operate`'s helper: one mask command per line
 * of a multi-line value (GitHub masks only a value's first line), and nothing outside Actions.
 */
export const mask = githubMask(ENV, (text) => process.stdout.write(text));

/** The account's client, and what names it (the token, its id, its workers.dev subdomain), masked. */
async function account() {
  const token = ENV.CLOUDFLARE_API_TOKEN;
  const accountId = ENV.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !accountId)
    throw new Error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are needed");
  mask(token);
  mask(accountId);
  const { CloudflareClient } = await cloudflare();
  const api = new CloudflareClient({
    token,
    ...(ENV.COS_CLOUDFLARE_API ? { apiBase: ENV.COS_CLOUDFLARE_API } : {}),
  });
  const secrets = [token, accountId];
  const subdomain = await api.workersSubdomain(accountId).catch(() => null);
  if (subdomain) {
    mask(subdomain);
    secrets.push(subdomain);
  }
  return { api, accountId, secrets };
}

/** `prepare`: the product's files and the two releases, merged into one folder. No secret. */
async function prepare(opts) {
  const dir = workDir(opts.run);
  const product = productDefinition(opts.run, ENV.GITHUB_REPOSITORY || undefined);
  writeFileSync(join(dir, "product.json"), `${JSON.stringify(product, null, 2)}\n`);
  writeFileSync(
    join(dir, "product.ts"),
    // The build imports the active host as `host` (ADR 1002).
    `export const host = ${JSON.stringify(product, null, 2)};\n`,
  );
  const bundles = join(dir, "bundles");
  mkdirSync(bundles, { recursive: true });
  let sums = "";
  // A Postgres migration after the baseline (stage 67 step 13): the folder is made for it and
  // removed after when the checkout had none.
  const migrations = join(ROOT, STAGING_MIGRATION.dir);
  const madeFolder = !existsSync(migrations);
  const migration = join(migrations, STAGING_MIGRATION.file);
  if (existsSync(migration))
    throw new Error(`${STAGING_MIGRATION.file} is already in the checkout`);
  const node = (argv) =>
    new Promise((done) => {
      spawn(process.execPath, argv, { cwd: ROOT, stdio: "inherit" }).on("close", done);
    });
  for (const [i, version] of [VERSIONS.from, VERSIONS.to].entries()) {
    const out = join(dir, `release-${version}`);
    // The second release carries one more migration, so its upgrade migrates every client for
    // real: it is built in full, since the code's schema version follows the migrations.
    if (i > 0) {
      mkdirSync(migrations, { recursive: true });
      writeFileSync(migration, STAGING_MIGRATION.sql);
    }
    let code;
    try {
      code = await node([
        "scripts/release/build-release.ts",
        "--version",
        version,
        "--host",
        join(dir, "product.ts"),
        "--out",
        out,
        // Only the upgrade's release names the checks image, and only once it was pushed.
        ...(i > 0 && process.env.CHECKS_IMAGE_PUSHED === "true" ? ["--images-pushed"] : []),
      ]);
    } finally {
      if (i > 0) {
        rmSync(migration, { force: true });
        if (madeFolder) rmSync(migrations, { recursive: true, force: true });
      }
    }
    if (code !== 0) throw new Error(`building ${version} failed (exit ${code})`);
    for (const name of readdirSync(out)) {
      if (name === "SHA256SUMS") sums += readFileSync(join(out, name), "utf8");
      else copyFileSync(join(out, name), join(bundles, name));
    }
  }
  writeFileSync(join(bundles, "SHA256SUMS"), sums);
  console.log(`Prepared ${product.id}: ${VERSIONS.from} and ${VERSIONS.to} in ${bundles}`);
}

/** Reads and validates the check's options. */
export function checkOptions(opts) {
  const location = opts.location || "oc";
  if (!LOCATIONS.includes(location))
    throw new Error(`--location is one of ${LOCATIONS.join(", ")}`);
  // AI stays off: an install with it makes an account API token and creates or changes the
  // account-wide custom AI provider, which no teardown deletes or puts back (review of #541, F1).
  if (opts.ai !== undefined && opts.ai !== "off") {
    throw new Error(
      "--ai: the check installs without AI only (with it, an account API token and the account's custom AI provider would outlive the teardown)",
    );
  }
  const ai = "off";
  const hostname = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  const zone = (opts.zone || "").trim().toLowerCase();
  if (zone && !hostname.test(zone)) throw new Error("--zone is a domain name");
  const sendingDomain = (opts["sending-domain"] || "").trim().toLowerCase();
  if (sendingDomain && !hostname.test(sendingDomain))
    throw new Error("--sending-domain is a domain name");
  // A second spare zone of the account, for a client's own domain (stage 66 step 8): never the
  // fleet's zone, since a client's web hostname is never under the fleet's registrable domain.
  const clientZone = (opts["client-zone"] || "").trim().toLowerCase();
  if (clientZone && !hostname.test(clientZone)) throw new Error("--client-zone is a domain name");
  if (clientZone && clientZone === zone)
    throw new Error("--client-zone is a zone apart from --zone");
  return {
    run: String(opts.run),
    prefix: prefixOf(opts.run),
    location,
    ai,
    zone,
    clientZone,
    sendingDomain,
  };
}

/** `check`: steps 1 to 8, each into the summary; the ledger and results are kept for teardown. */
export async function check(options, deps) {
  const { api, accountId, cos, fetchImpl, dir, log, writeSummary } = deps;
  // Shared with the cos runner, which cuts every one of them out of what it logs.
  const secrets = deps.secrets ?? new Set();
  const ledger = new Map();
  const record = (item) => ledger.set(key(item), item);
  const saveLedger = () =>
    writeFileSync(join(dir, "ledger.json"), JSON.stringify([...ledger.values()], null, 2));
  const ctx = {
    ...options,
    api,
    accountId,
    cos,
    // The check's database (stage 67 step 13): the claim, and what each step reads there.
    db: deps.db ?? null,
    fetch: fetchImpl,
    hosts: hostnamesOf(options.prefix, options.zone),
    zoneId: null,
    clientZoneId: null,
    keysFile: join(dir, "keys.json"),
    exportDir: join(dir, "export-a"),
    reexportDir: join(dir, "export-c"),
    staff: {},
    waitMs: deps.waitMs ?? 600000,
    sleep: deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
    subdomain: null,
    secrets: () => [...secrets],
    addSecret(value) {
      if (!value) return;
      secrets.add(value);
      deps.mask?.(value);
    },
    record(item) {
      record(item);
      saveLedger();
    },
    async snapshot() {
      const zones = [this.zoneId, this.clientZoneId];
      for (const item of (await inventory(api, accountId, options.prefix, zones)).items) {
        record(item);
      }
      saveLedger();
    },
  };
  const results = await runSteps(checkSteps(), ctx, (r) => {
    log(
      `${r.status.toUpperCase()}  ${r.name}${r.ms !== null ? ` (${(r.ms / 1000).toFixed(1)} s)` : ""}${r.note ? `: ${sanitize(r.note, ctx.secrets())}` : ""}`,
    );
    ctx.snapshot().catch(() => {});
  });
  await ctx.snapshot().catch(() => {});
  for (const r of results) r.note = sanitize(r.note, ctx.secrets());
  writeFileSync(join(dir, "results.json"), JSON.stringify(results, null, 2));
  writeSummary(
    [
      `## Staging check of a host of many clients: ${options.prefix}`,
      "",
      verdict(results).line,
      ...(options.zone
        ? []
        : [
            "",
            "**No zone:** no client hostname was reachable, so the requests (3), the automations (3c), the successful upgrade (5), the import (6, refused: the fleet stays on the release without the migration alpha has) and the remove's answers (8) are not proved.",
          ]),
      "",
      `On Postgres (the check's own database, through Hyperdrive). Location ${options.location}, AI off, zone ${options.zone || "none"}, releases ${VERSIONS.from} and ${VERSIONS.to} (with the Postgres migration ${STAGING_MIGRATION.file}) built from this commit for the throwaway product.`,
      "",
      summaryTable(results),
    ].join("\n"),
  );
  return results;
}

/** `teardown` / `remove`: deletes the run's things; fails when anything with the prefix is left. */
export async function teardownCommand(prefix, deps) {
  const { api, accountId, dir, writeSummary, log } = deps;
  const ledgerFile = dir ? join(dir, "ledger.json") : null;
  const recorded =
    ledgerFile && existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, "utf8")) : [];
  // Zones named for a run whose ledger is gone (`remove --zone z --client-zone z2`), by their ids.
  const named = (deps.zones ?? []).filter(Boolean);
  const zoneIds = named.length
    ? (await api.listZones(accountId)).filter((z) => named.includes(z.name)).map((z) => z.id)
    : [];
  const result = await teardown(api, accountId, prefix, recorded, zoneIds);
  // Then the check's database (stage 67 step 13), after the Workers that reach it are gone: what
  // the run made there, only under the run's own claim. Not reachable: not checked, and a failure.
  let database = null;
  if (deps.db) {
    database = await dropRunDatabase(deps.db, prefix).catch((error) => ({
      claim: null,
      dropped: [],
      roles: [],
      failed: [],
      left: [],
      error: `the database answered ${firstError(error.message)}`,
    }));
  }
  // Cloudflare's errors name the account in their paths: cut out, as everywhere (review of #541, F8).
  const report = sanitize(
    [teardownReport(result, prefix), databaseReport(database, prefix)].join("\n\n"),
    [...(deps.secrets ?? [])],
  );
  log(report);
  writeSummary(report);
  // A kind nobody could list is not known to be gone: that fails too (review of #541, F6).
  const databaseDone = databaseClean(database) && !database?.error;
  return teardownClean(result) && databaseDone ? 0 : 1;
}

/** What `main` cuts out of an error it prints: the database's connection string and its parts. */
const MAIN_SECRETS = [];

/** The check's database, or null when it cannot be reached (the teardown says "not checked"). */
async function databaseOrNull(url, log) {
  if (!url) return null;
  try {
    return await openDatabase(url);
  } catch (error) {
    log(
      sanitize(
        `The check's database could not be reached: ${firstError(error.message)}`,
        MAIN_SECRETS,
      ),
    );
    return null;
  }
}

async function main(argv) {
  // First, before anything but Node's own modules is loaded: the database's connection string out
  // of the environment, masked, and cut out of everything written (stage 67 step 13).
  const databaseUrl = takeDatabaseUrl(process.env);
  MAIN_SECRETS.push(...databaseUrlSecrets(databaseUrl));
  for (const s of MAIN_SECRETS) mask(s);
  const [command, ...rest] = argv;
  const opts = args(rest);
  const log = (line) => console.log(line);
  if (command === "prepare") return prepare(opts);
  if (command === "push-checks-image") {
    const prefix = prefixOf(opts.run);
    return spawnSync(
      process.execPath,
      [
        "scripts/release/push-checks-image.ts",
        "--name",
        checksImageOf(prefix),
        "--version",
        VERSIONS.to,
      ],
      { cwd: ROOT, stdio: "inherit" },
    ).status;
  }
  if (command === "check") {
    const options = checkOptions(opts);
    if (!databaseUrl)
      throw new Error(
        "FLEET_DATABASE_URL is not set: the staging check runs on Postgres (stage 67 step 13), on a database of its own (an environment secret of fleet-check). Nothing was made.",
      );
    const { api, accountId, secrets: known } = await account();
    const dir = workDir(options.run);
    const secrets = new Set([...known, ...MAIN_SECRETS]);
    const cos = cosRunner({
      cli: join(ROOT, "packages/create-composable-os/dist/cli.js"),
      productFile: join(dir, "product.json"),
      bundleDir: join(dir, "bundles"),
      // cos alone is given the connection string, in its own environment, never on a command line.
      env: { ...process.env, COS_FLEET_DATABASE_URL: databaseUrl },
      secrets: () => [...secrets],
      log,
    });
    const db = await openDatabase(databaseUrl);
    try {
      const results = await check(options, {
        api,
        accountId,
        cos,
        db,
        fetchImpl: fetch,
        dir,
        log,
        secrets,
        mask,
        writeSummary: summary,
      });
      return verdict(results).proved ? 0 : 1;
    } finally {
      await db.end();
    }
  }
  if (command === "teardown") {
    const prefix = prefixOf(opts.run);
    const { api, accountId, secrets } = await account();
    const dir = workDir(opts.run);
    const db = await databaseOrNull(databaseUrl, log);
    const code = await teardownCommand(prefix, {
      api,
      accountId,
      dir,
      db,
      secrets: [...secrets, ...MAIN_SECRETS],
      writeSummary: summary,
      log,
    }).finally(() => db?.end());
    deleteChecksImages(prefix, log);
    // The keys file, the exports (with their secrets.json) and the releases: deleted.
    rmSync(dir, { recursive: true, force: true });
    log(`Deleted the run's local folder (keys file, exports, releases).`);
    return code;
  }
  if (command === "remove") {
    const prefix = targetPrefix(opts.target);
    const { api, accountId, secrets } = await account();
    deleteChecksImages(prefix, log);
    const db = await databaseOrNull(databaseUrl, log);
    return teardownCommand(prefix, {
      api,
      accountId,
      dir: null,
      db,
      secrets: [...secrets, ...MAIN_SECRETS],
      // The zones the run used: their routes, records and custom hostnames are looked at too.
      zones: [opts.zone, opts["client-zone"]],
      writeSummary: summary,
      log,
    }).finally(() => db?.end());
  }
  console.error(
    "usage: node scripts/fleet-staging-check.mjs prepare|check|teardown|remove (see the top of this file)",
  );
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code ?? 0;
    },
    (error) => {
      console.error(`Error: ${sanitize(error.message, MAIN_SECRETS)}`);
      process.exitCode = 1;
    },
  );
}
