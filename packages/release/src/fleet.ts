// What a fleet deployment, a host of many clients, binds (stage 66 step 7, ADR 0618; the list is
// ADR 0615's "What a many-client deployment binds, and where it comes from"). The deploy engine
// adds all of it to a deployment whose state has `fleet`, and to no other: a single-client
// deployment's uploads are byte for byte what they were.
//
// The app and the runner are not Workers since stage 68 (ADR 1310): they run on Node, and stage 70
// deploys them on AWS. So nothing here is theirs any more: the fan-out and parking queues, their
// dead-letter queues, the parking ledger's class and the host's keys and props on the app and the
// runner went with them (stage 68 step 11). What is left is for the fleet's other Workers: the
// operator's, cos-front, cos-checks and the gatekeepers.
//
// Live and staging are two deployments, each with every item here of its own: its own Workers
// (staging's names end in `-staging`), registry schema and keys.
//
// The keys are never in the deployment state: the operator's keys file holds them (`cos`, which
// writes it only where the operator says, never into a repository), and each fleet deploy reads
// it. Secrets already set stay (`keep_bindings`); a deploy sets them again only with the same
// values.
import type { CloudflareClient } from "./cloudflare.ts";
import { type DeploymentState, type Log, provisionResources } from "./deploy.ts";
import {
  type ManifestBinding,
  type ReleaseManifest,
  type ResourceEntry,
  releaseDatabaseName,
  type WorkerEntry,
} from "./manifest.ts";

/** The packages of a release's fleet Workers, deployed only on a fleet deployment. */
export const FLEET_PACKAGES = Object.freeze({
  operator: "apps/operator",
  /** cos-front: clients' own web hostnames (stage 66 step 8, ADR 0619). */
  front: "apps/front",
  /** cos-checks: the checks sandbox's container (stage 87 step 4, ADR 1092). */
  checks: "apps/checks",
});

/**
 * Bindings a release declares for a single-client deployment only, left out of a fleet's
 * uploads, with any resource only they name never provisioned on a fleet. None today: the
 * builder's preview copy (stage 87 step 2, ADR 1091) is a schema beside the client's on Postgres,
 * reached through the same HYPERDRIVE.
 */
export const SINGLE_CLIENT_BINDINGS: ReadonlySet<string> = new Set<string>();

/** Whether a deployment uploads `binding`: on a fleet, never a single-client one's. */
export function boundHere(
  binding: { name: string },
  state: Pick<DeploymentState, "fleet">,
): boolean {
  return !(state.fleet && SINGLE_CLIENT_BINDINGS.has(binding.name));
}

/**
 * The placeholders that only single-client bindings name, so a fleet needs
 * none of their resources.
 */
export function singleClientPlaceholders(manifest: ReleaseManifest): Set<string> {
  const named = (b: ManifestBinding) =>
    Object.values(b).filter((v): v is string => typeof v === "string" && v.startsWith("$"));
  const kept = new Set<string>();
  const left = new Set<string>();
  for (const worker of manifest.workers) {
    for (const binding of worker.bindings ?? []) {
      for (const p of named(binding as ManifestBinding)) {
        (SINGLE_CLIENT_BINDINGS.has(binding.name) ? left : kept).add(p);
      }
    }
  }
  return new Set([...left].filter((p) => !kept.has(p)));
}

export type FleetEnvironment = "live" | "staging";

/** What a fleet deployment chose, kept in its state. No key is here. */
export interface FleetState {
  environment: FleetEnvironment;
  /** The deployment's one callback hostname (ADR 0616): every gatekeeper's BASE_URL is under it. */
  callbackHostname: string;
  /** The fleet's own domain, under which `cos client add` names a client's hostnames. */
  domain: string;
  /** The public key given secrets are sealed to (ADR 0616): public, the operator's command's. */
  secretsPublicKey: string;
  /**
   * A SHA-256 of the root, binding and props keys the fleet was installed with (keys.ts
   * `keysFingerprint`), so a deploy refuses any other keys file before it sets a key (review of
   * #526, S2). It says nothing of the keys: each is 32 random bytes.
   */
  keysFingerprint?: string;
  /**
   * The zone the fleet's domain is on, learnt by `cos fleet install` (stage 66 step 8, ADR 0619):
   * where its staff, desk and callback hostnames are attached and where clients' own domains are
   * custom hostnames. Absent on a fleet installed before step 8: nothing is attached until
   * `cos fleet install` runs again.
   */
  zone?: { id: string; name: string };
  /**
   * How the fleet's own hostnames reach the app: a Workers Custom Domain each (`custom-domains`,
   * the default: any depth, at most 100 a zone), or one wildcard route and DNS record for the
   * whole domain (`wildcard`: only on a zone that is the fleet's alone, its domain the zone's
   * apex, which Universal SSL covers one level down). ADR 0619.
   */
  attach?: FleetAttach;
  /**
   * Whether clients' own domains can be served: the zone has Cloudflare for SaaS (enabled in the
   * dashboard, with a payment method on file) and `cos fleet install` set up `clients.<domain>`.
   * False or absent: the fleet's own hostnames work, and `cos client hostname add` refuses until
   * Cloudflare for SaaS is enabled and `cos fleet install` runs again (ADR 0619).
   */
  clientDomains?: boolean;
}

export type FleetAttach = "custom-domains" | "wildcard";

/**
 * The hostname clients' own domains point a CNAME at, and the zone's Cloudflare for SaaS
 * fallback origin: `clients.<domain>`. No client's hostname (the fleet's commands refuse it).
 */
export function fleetClientTarget(domain: string): string {
  return `clients.${domain}`;
}

/** The host's keys, from the operator's keys file: each 32 random bytes as base64url. */
export interface FleetKeys {
  rootKey: string;
  secretsPrivateKey: string;
  secretsPrivateKeyPrevious?: string;
  /** Names objects; never rotated in place (ADR 0615, S4). */
  bindingKey: string;
  /** Signs every props proof; rotates with a previous one. */
  propsKey: string;
  propsKeyPrevious?: string;
}

export interface FleetDeployInput {
  keys: FleetKeys;
}

const STAGING_SUFFIX = "-staging";

export function isFleetWorker(worker: Pick<WorkerEntry, "package" | "role">): boolean {
  return (
    worker.role === "fleet" ||
    worker.package === FLEET_PACKAGES.operator ||
    worker.package === FLEET_PACKAGES.front ||
    worker.package === FLEET_PACKAGES.checks
  );
}

function packageWorker(manifest: ReleaseManifest, pkg: string): WorkerEntry {
  const worker = manifest.workers.find((w) => w.package === pkg);
  if (!worker) {
    throw new Error(`the release has no ${pkg} Worker: it cannot be deployed as a fleet`);
  }
  return worker;
}

/**
 * The release's resource prefix (`cos-` in the repository, `<product>-` in a release), from its
 * operator's Worker (`<prefix>operator`), which every release a fleet deploys carries.
 */
function prefixOf(manifest: ReleaseManifest): string {
  const operator = packageWorker(manifest, FLEET_PACKAGES.operator).name;
  return operator.endsWith("operator") ? operator.slice(0, -"operator".length) : `${operator}-`;
}

/** A fleet's own resource name, with staging's suffix. */
function named(state: Pick<DeploymentState, "fleet">, name: string): string {
  return state.fleet?.environment === "staging" ? `${name}${STAGING_SUFFIX}` : name;
}

/** The names of what a fleet adds, as deployed. */
export function fleetNames(manifest: ReleaseManifest, state: Pick<DeploymentState, "fleet">) {
  const p = prefixOf(manifest);
  const n = (rest: string) => named(state, `${p}${rest}`);
  return {
    registry: n("registry"),
    exportsBucket: n("exports"),
  };
}

/**
 * The deployed names of a fleet deployment's Workers and of the release's own resources: the
 * release's for live, each with `-staging` for staging, so the two deployments share nothing.
 */
export function fleetDeploymentNames(
  manifest: ReleaseManifest,
  environment: FleetEnvironment,
): { workers: Record<string, string>; resources: Record<string, string> } {
  if (environment === "live") return { workers: {}, resources: {} };
  const workers: Record<string, string> = {};
  for (const w of manifest.workers) workers[w.name] = `${w.name}${STAGING_SUFFIX}`;
  const resources: Record<string, string> = {};
  for (const r of manifest.resources) {
    if (r.type === "durable_object") continue;
    resources[r.name] = `${r.name}${STAGING_SUFFIX}`;
  }
  // The database's (its Hyperdrive configuration's) name: staging's own, never live's.
  const database = releaseDatabaseName(manifest);
  if (database) resources[database] = `${database}${STAGING_SUFFIX}`;
  return { workers, resources };
}

const placeholderKey = (kind: string, name: string) => `${kind}(${name})`;

/** The resources a fleet adds: the exports bucket. */
export function fleetResources(
  manifest: ReleaseManifest,
  state: Pick<DeploymentState, "fleet" | "postgres">,
): ResourceEntry[] {
  const names = fleetNames(manifest, state);
  // The registry is a schema in the fleet's database (stage 67 step 10), made by its `prepare`.
  return [
    {
      type: "r2",
      name: names.exportsBucket,
      placeholder: `$${placeholderKey("R2_NAME", names.exportsBucket)}`,
      implicit: false,
      usedBy: [],
      optional: false,
    },
  ];
}

/** The secrets of the host's keys the operator's Worker holds: the root key and the secrets key. */
function operatorSecrets(keys: FleetKeys) {
  const out: Record<string, string> = {
    COS_ROOT_KEY: keys.rootKey,
    COS_SECRETS_PRIVATE_KEY: keys.secretsPrivateKey,
  };
  if (keys.secretsPrivateKeyPrevious) {
    out.COS_SECRETS_PRIVATE_KEY_PREVIOUS = keys.secretsPrivateKeyPrevious;
  }
  return out;
}

/**
 * The secrets a fleet deploy sets on each Worker, by the release's Worker name: the host's keys
 * where each belongs (ADR 0615 and 0616), now only the operator's Worker (the app and the runner,
 * which held the binding and props keys too, are not Workers since stage 68). Never logged: `cos`
 * hands every value to its redactor.
 */
export function fleetSecrets(
  manifest: ReleaseManifest,
  keys: FleetKeys,
): Record<string, Record<string, string>> {
  if (keys.bindingKey === keys.propsKey) {
    throw new Error("COS_BINDING_KEY and COS_PROPS_KEY must differ (ADR 0615, S4)");
  }
  return { [packageWorker(manifest, FLEET_PACKAGES.operator).name]: operatorSecrets(keys) };
}

/**
 * The bindings a fleet adds to (or changes on) one Worker, after the release's own are rendered.
 * `workerName` gives a Worker's deployed name.
 */
export function fleetBindings(
  worker: WorkerEntry,
  manifest: ReleaseManifest,
  state: DeploymentState,
): { add: ManifestBinding[]; change: (binding: ManifestBinding) => ManifestBinding } {
  const f = state.fleet;
  if (!f) return { add: [], change: (b) => b };
  const names = fleetNames(manifest, state);
  const operator = packageWorker(manifest, FLEET_PACKAGES.operator);
  const env = (name: string, text: string): ManifestBinding => ({ type: "plain_text", name, text });
  // The registry is a schema reached through HYPERDRIVE (postgresBindings).
  const add: ManifestBinding[] = [];
  let change = (b: ManifestBinding) => b;
  if (worker.package === FLEET_PACKAGES.front) {
    // cos-front (ADR 0619): the registry to look a hostname up, the environment it serves and the
    // fleet's domain, under whose registrable domain it serves nothing. No client's database, no
    // secret, no key.
    add.push(env("COS_HOST_ENVIRONMENT", f.environment), env("COS_FLEET_DOMAIN", f.domain));
  } else if (worker.name === operator.name) {
    // The exports bucket. The app's files bucket and search index, which it was bound to as well,
    // went with the app's Worker (stage 68: files are on S3, ADR 1310).
    add.push(env("COS_HOST_ENVIRONMENT", f.environment), {
      type: "r2_bucket",
      name: "EXPORTS",
      bucket_name: names.exportsBucket,
    });
  } else if (worker.role === "gatekeeper" && worker.shortName) {
    // Every gatekeeper's BASE_URL is under the one callback address (ADR 0616).
    const base = `https://${f.callbackHostname}/gatekeeper/${worker.shortName}`;
    change = (b) => (b.type === "plain_text" && b.name === "BASE_URL" ? { ...b, text: base } : b);
    // Email sending takes each client's own sender domains, never the deployment's list (ADR
    // 0616, "Email sending per client"; issue #529).
    // INTERNAL_DOMAINS is one list for the deployment: on a fleet it would make every client's mail
    // to those domains the consent-free, auto-approvable `email.internal` kind, so it is always
    // empty there, whatever a state var or the configuration says (ADR 0618).
    if (worker.shortName === "email-send") {
      const forced: ManifestBinding[] = [
        { type: "plain_text", name: "SENDER_DOMAINS_PER_CLIENT", text: "true" },
        { type: "plain_text", name: "INTERNAL_DOMAINS", text: "" },
      ];
      const before = change;
      change = (b) =>
        (b.type === "plain_text" && forced.find((f) => f.name === b.name)) || before(b);
      add.push(...forced);
    }
  }
  return { add, change };
}

/** How long the exports bucket keeps what it holds: a removed client's export, 90 days. */
export const EXPORTS_KEPT_DAYS = 90;

/**
 * Finds or creates what a fleet adds (the exports bucket with its 90-day expiry). Returns the
 * resolved placeholders.
 * With `only: "missing"` (an upgrade), only what the state does not record yet.
 */
export async function provisionFleet(
  api: CloudflareClient,
  manifest: ReleaseManifest,
  state: Pick<DeploymentState, "accountId" | "fleet" | "locationHint" | "postgres" | "resources">,
  log: Log = () => {},
  options: { only?: "all" | "missing" } = {},
): Promise<Record<string, string>> {
  const wanted = fleetResources(manifest, state).filter(
    (r) => options.only !== "missing" || !((r.placeholder ?? "").slice(1) in state.resources),
  );
  const resources = await provisionResources(
    api,
    state.accountId,
    wanted,
    log,
    {},
    { locationHint: state.locationHint },
  );
  const exportsBucket = fleetNames(manifest, state).exportsBucket;
  if (!wanted.some((r) => r.name === exportsBucket)) return resources;
  await api.putR2ExpiryRule(
    state.accountId,
    exportsBucket,
    "exports-kept-90-days",
    EXPORTS_KEPT_DAYS,
  );
  log(`  R2 ${exportsBucket}: objects deleted after ${EXPORTS_KEPT_DAYS} days`);
  return resources;
}
