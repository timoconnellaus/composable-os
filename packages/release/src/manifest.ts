// The release manifest (ADR 0053, ADR 0160): the contract between the release build
// (scripts/release) and everything that deploys a release (the create-composable-os CLI and the
// self-updater). It is generated from each Worker's wrangler.jsonc, never hand-written, and every
// account-specific value in it is a placeholder that is resolved only at deploy time:
//
//   $ACCOUNT_ID              the Cloudflare account id
//   $HOSTNAME                the deployment's public hostname (demo.example.com or
//                            demo-app.<subdomain>.workers.dev)
//   $SECRET(<NAME>)          a secret value, passed as a secret_text binding
//   $WORKER_NAME(<name>)     the deployed name of another Worker of the release
//   $KV_ID(<name>)           the id of a KV namespace provisioned at deploy time
//   $R2_NAME(<name>)         the name of an R2 bucket provisioned at deploy time
//   $QUEUE_NAME(<name>)      the name of a queue provisioned at deploy time
//   $VECTORIZE_NAME(<name>)  the name of a Vectorize index provisioned at deploy time
//
// The list is closed: the renderer fails on any other `$TOKEN`, so a manifest that needs a new
// kind of value bumps MANIFEST_VERSION and the renderer together.
import type { Channel } from "./semver.ts";

export const MANIFEST_VERSION = 1;

export type ModuleType = "esm" | "text" | "data" | "wasm";

export interface ManifestModule {
  /** Module path within the Worker, POSIX separators. */
  name: string;
  type: ModuleType;
  /** Full SHA-256 of the module's bytes; the bundle stores it at `modules/<sha256>`. */
  sha256: string;
  size: number;
}

/**
 * Optional parts of a deployment the operator turns on or off at install (ADR 0160, ADR 0156):
 * `ai` is Workers AI and the Vectorize index for semantic search. They are on by default.
 */
export const FEATURES = ["ai"] as const;
export type Feature = (typeof FEATURES)[number];

/**
 * A binding as the Workers script-upload API takes it, with placeholders for account values.
 * `feature` marks a binding that is only uploaded when that feature is on; it is stripped before
 * the upload.
 */
export type ManifestBinding = { type: string; name: string; feature?: Feature } & Record<
  string,
  unknown
>;

/** A Durable Object migration step, verbatim from wrangler.jsonc. */
export interface DurableObjectMigration {
  tag: string;
  new_sqlite_classes?: string[];
  new_classes?: string[];
  deleted_classes?: string[];
  renamed_classes?: { from: string; to: string }[];
  [key: string]: unknown;
}

/** Where a secret's value comes from at install time. */
export type SecretSource =
  /** The installer generates a random value (BETTER_AUTH_SECRET). */
  | "generated"
  /** The installer derives it from its own answers (BETTER_AUTH_URL, COS_UPDATE_TOKEN). */
  | "installer"
  /** The operator supplies it (OAuth client secrets). */
  | "user";

export interface ManifestSecret {
  name: string;
  /** Required secrets must be set before the Worker is usable; preflight checks them. */
  required: boolean;
  source: SecretSource;
  description?: string;
}

/** `fleet`: a Worker deployed only on a host of many clients (cos-operator, cos-front, cos-checks; stage 66 step 7). */
export type WorkerRole = "app" | "runner" | "gatekeeper" | "fleet";

export interface WorkerEntry {
  /** The Worker's name in wrangler.jsonc; deployed as `$WORKER_NAME(<name>)`. */
  name: string;
  /** Repository directory it is built from, e.g. `apps/app`. */
  package: string;
  role: WorkerRole;
  /** Gatekeepers are optional: installed when the operator chooses them. */
  optional: boolean;
  /** Gatekeepers: the vendor id, bound as GATEKEEPER_<ID> and routed at /gatekeeper/<id>. */
  shortName?: string;
  /** SHA-256 over this entry without `sha256` itself: changes whenever the Worker changes. */
  sha256: string;
  mainModule: string;
  modules: ManifestModule[];
  compatibilityDate: string;
  compatibilityFlags: string[];
  /** Full ordered Durable Object migration history; the last tag is the current one. */
  durableObjectMigrations: DurableObjectMigration[];
  /** Bindings including plain_text vars and secret_text placeholders. */
  bindings: ManifestBinding[];
  secrets: ManifestSecret[];
  crons: string[];
  /** Whether the Worker answers on workers.dev / the public hostname. */
  public: boolean;
  observability?: Record<string, unknown>;
  /** Static assets served by this Worker: the upload-session manifest and serving config. */
  assets?: {
    config: Record<string, unknown>;
    files: Record<string, { hash: string; size: number }>;
  };
  /** Queues this Worker consumes, with consumer settings (resolved queue names are placeholders). */
  queueConsumers: {
    queue: string;
    settings: Record<string, unknown>;
    /** The dead-letter queue (a `$QUEUE_NAME(…)` placeholder), sent beside the settings. */
    deadLetterQueue?: string;
  }[];
  /** Other Workers of the release this one binds to; they deploy first. */
  dependsOn: string[];
  /**
   * demo-runner: installed gatekeepers are bound as `GATEKEEPER_<SHORTNAME>` service bindings to
   * their `entrypoint` (docs/integrations.md).
   */
  gatekeeperBindings?: { prefix: string; entrypoint: string };
  /**
   * Containers the Worker's Durable Object classes run (cos-checks, stage 87 step 4, ADR 1092).
   * The image is the release's own, pushed by release.yml to the account's Cloudflare registry
   * under the name the release gives it; the engine makes the container application, or, without
   * the image or the permission, leaves the Worker without it and unbound.
   */
  containers?: ManifestContainer[];
}

export interface ManifestContainer {
  /** The Durable Object class that runs it. */
  className: string;
  /**
   * The image in the account's registry, without the account: `<name>:<tag>`. Only when
   * release.yml pushed it for this release (its `checks-image` environment set up): without it,
   * the engine makes no container application and binds nothing to the Worker.
   */
  image?: { name: string; tag: string };
  instanceType: string;
  maxInstances: number;
}

export type ResourceType = "r2" | "kv" | "queue" | "vectorize" | "workflow" | "durable_object";

export interface ResourceEntry {
  type: ResourceType;
  /** The name it is created under (and found by on re-runs). */
  name: string;
  /** The placeholder bindings use for it; absent for implicit resources. */
  placeholder?: string;
  /** Created by the Worker upload itself (Workflows, Durable Objects), not provisioned first. */
  implicit: boolean;
  /** Workers that bind it. */
  usedBy: string[];
  /** Only needed when one of the (optional) Workers in usedBy is installed. */
  optional: boolean;
  /** Creation settings, e.g. a Vectorize index's dimensions and metric. */
  config?: Record<string, unknown>;
  /** Only needed when this feature is on (e.g. the `demo-records` index for `ai`). */
  feature?: Feature;
}

/** A deployment-level answer the installer collects (not a per-Worker secret). */
export interface ManifestInput {
  name: string;
  description: string;
  /** Plain var overrides land on these Workers' vars. */
  kind: "placeholder" | "var";
  workers?: string[];
  options?: string[];
  default?: string;
}

/**
 * A custom provider AI Gateway proxies to (ADR 0180): created account-wide with slug `slug` and
 * called through the gateway as `custom-<slug>`, e.g. `custom-together/<model>` on the unified
 * OpenAI-compatible endpoint.
 */
export interface AiGatewayCustomProvider {
  slug: string;
  name: string;
  /** The provider's API root, `https://` only; the request path is appended to it. */
  baseUrl: string;
  description?: string;
  link?: string;
}

/**
 * How installs set up AI Gateway when the `ai` feature is on (ADR 0180), from the app's
 * deploy-inputs.json `aiGateway`. Absent in releases older than it.
 */
export interface AiGatewayConfig {
  /**
   * Settings a gateway is created with, as the AI Gateway create API takes them (`collect_logs`,
   * `cache_ttl`, `rate_limiting_*`, …). Authentication is always turned on, whatever this says.
   */
  settings: Record<string, unknown>;
  customProviders: AiGatewayCustomProvider[];
}

export interface ReleaseManifest {
  manifestVersion: typeof MANIFEST_VERSION;
  /** The product's id (hosts/<id>/host.ts). */
  product: string;
  /** The product's name as people read it, for messages about this release. */
  productLabel: string;
  version: string;
  channel: Channel;
  commit: string;
  /** GitHub `owner/repo` the release is published from (and attested by). */
  repository: string;
  /**
   * The platform the host was built from (stage 92 Part C): its released version and its commit.
   * The platform's own release names itself; a product repository's names the platform version
   * it pins. Absent in releases older than stage 92 step 3.
   */
  platform?: { version: string; commit: string };
  /**
   * The host definition the release was built for (`hosts/<id>/host.ts`, as data; stage 92 Part B):
   * its names, label, packs and update repository, so the CLI can install a host it does not carry
   * from `--repo` and the release alone. Absent in releases older than stage 92 step 3.
   */
  host?: Readonly<Record<string, unknown>>;
  wranglerVersion: string;
  /** The runtime-extension contract this release's host speaks (ADR 0023). */
  extensionContract: { version: number; supported: number[] };
  /** CORE_SCHEMA_VERSION of this release. */
  coreSchemaVersion: number;
  /**
   * SQLite migrations in order, each stored at `migrations/<name>`: a release's from before the
   * switch to Postgres (stage 67 step 14). Empty since: the Postgres files are `postgres`.
   */
  migrations: { name: string; sha256: string }[];
  workers: WorkerEntry[];
  resources: ResourceEntry[];
  inputs: ManifestInput[];
  /** Every unique static-asset blob, by asset hash; the bundle stores each at `assets/<hash>`. */
  assets: Record<string, { size: number }>;
  /** AI Gateway set up with the `ai` feature (ADR 0180). Optional: older releases lack it. */
  aiGateway?: AiGatewayConfig;
  /**
   * The client kit (stage 24, ADR 0422): what a client repo takes from this release, stored at
   * `client/<path>` and verified like every other file: the template (`template/`), the skills
   * for client repos (`skills/`), the blocks (`blocks/<name>/`, with a `block.json` each) and the
   * API contract per audience (`contract/<audience>.json`). Optional: older releases lack it.
   */
  client?: { files: { path: string; sha256: string; size: number }[] };
  /**
   * The Postgres files of packages/db/postgres a deployment on Postgres is made from (stage 67
   * step 12): `baseline.sql`, `seeds.sql`, `search.sql`, `views.sql`, `triggers/<area>.sql`
   * and `registry.sql`, by their path there; the bundle stores each at `postgres/<name>`.
   * Optional: a release without them cannot be installed on Postgres.
   */
  postgres?: { name: string; sha256: string }[];
  /**
   * The host image (stage 70 step 2): one image that runs as `web`, `worker`, `connections` or
   * `operator` by its command, built and pushed by `cos release build` (a product repository's own
   * image) or release.yml (the fixture host's). `cos` deploys only `digest`, the image index's,
   * which names each architecture's image. Absent in a release built without one, which `cos fleet
   * install` and `upgrade` refuse.
   */
  image?: ManifestImage;
  /**
   * The sandbox function's package (stage 69, stage 70 step 2): a zip stored in the bundle at
   * `sandbox/<file>`, verified like every other file. The deploy uploads it to each sandbox function
   * and publishes a version. Absent until stage 69's package is built: the deploy then leaves the
   * functions as they are and says so.
   */
  sandbox?: { file: string; sha256: string; size: number };
  /**
   * The builder's checks image (stage 69 step 8), `linux/arm64` only, by digest: the deploy copies
   * it into the fleet's ECR repository and points the checks function at it. Absent until stage 69
   * step 8 builds it.
   */
  checks?: { repository: string; digest: string };
  /**
   * The lowest deployment contract (docs/deploying-to-aws.md) this release runs on: `cos` refuses a
   * fleet whose `/<name>/deployment` meets a lower one. Absent in releases before stage 70: 1.
   */
  contract?: number;
}

/** An image by digest: the index's, and each architecture's image in it. */
export interface ManifestImage {
  /** `ghcr.io` */
  registry: string;
  /** `<owner>/<name>`, lower case, without the registry. */
  repository: string;
  /** The image index's digest (`sha256:…`): what the box pulls. */
  digest: string;
  /** Each platform's image digest, by `os/arch` (`linux/arm64`, `linux/amd64`). */
  platforms: Record<string, string>;
}

/** An OCI digest: `sha256:` and 64 lower-case hex. */
export const IMAGE_DIGEST = /^sha256:[0-9a-f]{64}$/;

/** The platform the box runs (a Graviton instance): every release image must have it. */
export const BOX_PLATFORM = "linux/arm64";

/** The image's full reference by digest: `ghcr.io/owner/name@sha256:…`. */
export function imageReference(image: Pick<ManifestImage, "registry" | "repository" | "digest">) {
  return `${image.registry}/${image.repository}@${image.digest}`;
}

/** Why a manifest's `image`, `sandbox`, `checks` or `contract` is malformed, each; empty if none. */
export function deployableProblems(manifest: ReleaseManifest): string[] {
  const problems: string[] = [];
  const { image, sandbox, checks, contract } = manifest;
  if (image !== undefined) {
    if (!/^[a-z0-9.-]+(:\d+)?$/.test(String(image.registry))) {
      problems.push(`image.registry ${JSON.stringify(image.registry)} is not a registry`);
    }
    if (
      !/^[a-z0-9]+([._-][a-z0-9]+)*(\/[a-z0-9]+([._-][a-z0-9]+)*)+$/.test(String(image.repository))
    ) {
      problems.push(`image.repository ${JSON.stringify(image.repository)} is not <owner>/<name>`);
    }
    if (!IMAGE_DIGEST.test(String(image.digest)))
      problems.push("image.digest is not a sha256 digest");
    const platforms = image.platforms && typeof image.platforms === "object" ? image.platforms : {};
    for (const [platform, digest] of Object.entries(platforms)) {
      if (!IMAGE_DIGEST.test(String(digest))) {
        problems.push(`image.platforms.${platform} is not a sha256 digest`);
      }
    }
    if (!(BOX_PLATFORM in platforms)) problems.push(`image has no ${BOX_PLATFORM} image`);
  }
  if (sandbox !== undefined) {
    if (!/^[A-Za-z0-9._-]+\.zip$/.test(String(sandbox.file))) {
      problems.push("sandbox.file is not a zip's file name");
    }
    if (!/^[0-9a-f]{64}$/.test(String(sandbox.sha256)))
      problems.push("sandbox.sha256 is not a sha256");
    if (!Number.isInteger(sandbox.size) || sandbox.size <= 0)
      problems.push("sandbox.size is not a size");
  }
  if (checks !== undefined) {
    if (!IMAGE_DIGEST.test(String(checks.digest)))
      problems.push("checks.digest is not a sha256 digest");
    if (typeof checks.repository !== "string" || !checks.repository.includes("/")) {
      problems.push("checks.repository is not <registry>/<owner>/<name>");
    }
  }
  if (contract !== undefined && (!Number.isInteger(contract) || contract < 1)) {
    problems.push("contract is not a whole number, 1 or more");
  }
  return problems;
}

// ---- Placeholders -------------------------------------------------------------------------------

/**
 * The deployment's database name as the release gives it: the host's `names.database`
 * (hosts/<id>/host.ts, which the release carries), the name its Hyperdrive configuration is made
 * under and a deployment's `resourceNames` maps (a staging fleet's, a client product's). Null in a
 * release older than stage 92 step 3.
 */
export function releaseDatabaseName(manifest: Pick<ReleaseManifest, "host">): string | null {
  const host = manifest.host as { names?: { database?: unknown } } | undefined;
  const database = host?.names?.database;
  return typeof database === "string" && database ? database : null;
}

const FUNCTION_PLACEHOLDERS = [
  "SECRET",
  "WORKER_NAME",
  "KV_ID",
  "R2_NAME",
  "QUEUE_NAME",
  "VECTORIZE_NAME",
] as const;
export type PlaceholderFunction = (typeof FUNCTION_PLACEHOLDERS)[number];
const BARE_PLACEHOLDERS = ["ACCOUNT_ID", "HOSTNAME"] as const;
export type BarePlaceholder = (typeof BARE_PLACEHOLDERS)[number];

export function placeholder(kind: PlaceholderFunction, arg: string): string {
  return `$${kind}(${arg})`;
}

const TOKEN_RE = /\$([A-Z][A-Z0-9_]*)(?:\(([^()\s]*)\))?/g;

/** Every placeholder token in a string, e.g. `[{ kind: "KV_ID", arg: "oauth" }]`. */
export function placeholdersIn(value: string): { kind: string; arg: string | null }[] {
  return [...value.matchAll(TOKEN_RE)].map((m) => ({ kind: m[1] as string, arg: m[2] ?? null }));
}

export interface PlaceholderValues {
  accountId: string;
  hostname: string;
  workerName: (name: string) => string;
  resource: (kind: "KV_ID" | "R2_NAME" | "QUEUE_NAME" | "VECTORIZE_NAME", name: string) => string;
  /** A secret's value, or undefined when it is not being set in this deploy (kept as is). */
  secret: (name: string) => string | undefined;
}

export class UnresolvedSecret extends Error {
  readonly secretName: string;
  constructor(secretName: string) {
    super(`secret ${secretName} has no value in this deploy`);
    this.secretName = secretName;
  }
}

/** Resolves every placeholder in `value`. Fails on an unknown `$TOKEN` (the list is closed). */
export function renderString(value: string, values: PlaceholderValues): string {
  return value.replace(TOKEN_RE, (whole, kind: string, arg: string | undefined) => {
    if ((BARE_PLACEHOLDERS as readonly string[]).includes(kind)) {
      if (arg !== undefined) throw new Error(`placeholder $${kind} takes no argument: ${whole}`);
      return kind === "ACCOUNT_ID" ? values.accountId : values.hostname;
    }
    if (!(FUNCTION_PLACEHOLDERS as readonly string[]).includes(kind) || !arg) {
      throw new Error(`unknown placeholder ${whole} (manifest version ${MANIFEST_VERSION})`);
    }
    switch (kind as PlaceholderFunction) {
      case "SECRET": {
        const secret = values.secret(arg);
        if (secret === undefined) throw new UnresolvedSecret(arg);
        return secret;
      }
      case "WORKER_NAME":
        return values.workerName(arg);
      default:
        return values.resource(kind as "KV_ID", arg);
    }
  });
}

/** Deep-renders a JSON value's strings. */
export function renderValue<T>(value: T, values: PlaceholderValues): T {
  if (typeof value === "string") return renderString(value, values) as T;
  if (Array.isArray(value)) return value.map((item) => renderValue(item, values)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = renderValue(item, values);
    return out as T;
  }
  return value;
}

/**
 * Renders a Worker's bindings for an upload. secret_text bindings whose value is not being set
 * in this deploy are dropped, and the upload sends `keep_bindings: ["secret_text"]`, so the value
 * already stored on the Worker is kept.
 */
export function renderBindings(
  bindings: ManifestBinding[],
  values: PlaceholderValues,
): ManifestBinding[] {
  const out: ManifestBinding[] = [];
  for (const binding of bindings) {
    try {
      out.push(renderValue(binding, values));
    } catch (error) {
      if (error instanceof UnresolvedSecret && binding.type === "secret_text") continue;
      throw error;
    }
  }
  return out;
}

// ---- Shape checks -------------------------------------------------------------------------------

const ACCOUNT_ID_RE = /\b[0-9a-f]{32}\b/;

/**
 * AC1: placeholders are never resolved inside the bundle. Fails when a binding, var or resource
 * carries something that looks like an account-specific value instead of a placeholder: a
 * 32-hex id, a workers.dev hostname, or a resource reference that is not a placeholder.
 */
export function assertUnresolved(manifest: ReleaseManifest): void {
  const problems: string[] = [];
  const check = (where: string, value: unknown) => {
    const text = JSON.stringify(value);
    if (ACCOUNT_ID_RE.test(text)) problems.push(`${where}: looks like an account or resource id`);
    if (/\.workers\.dev/.test(text)) problems.push(`${where}: contains a workers.dev hostname`);
  };
  const resourceKeys: Record<string, string> = {
    kv_namespace: "namespace_id",
    r2_bucket: "bucket_name",
    queue: "queue_name",
    vectorize: "index_name",
    service: "service",
  };
  for (const worker of manifest.workers) {
    for (const binding of worker.bindings) {
      check(`${worker.name}.${binding.name}`, binding);
      const key = resourceKeys[binding.type];
      const ref = key ? binding[key] : undefined;
      if (key && (typeof ref !== "string" || !ref.startsWith("$"))) {
        problems.push(`${worker.name}.${binding.name}: ${key} is not a placeholder`);
      }
      if (binding.type === "secret_text" && binding.text !== `$SECRET(${binding.name})`) {
        problems.push(`${worker.name}.${binding.name}: secret value is not a placeholder`);
      }
    }
    for (const consumer of worker.queueConsumers) {
      if (consumer.deadLetterQueue && !consumer.deadLetterQueue.startsWith("$QUEUE_NAME(")) {
        problems.push(
          `${worker.name}: dead-letter queue ${consumer.deadLetterQueue} is not a placeholder`,
        );
      }
      if (!consumer.queue.startsWith("$QUEUE_NAME(")) {
        problems.push(`${worker.name}: queue consumer ${consumer.queue} is not a placeholder`);
      }
    }
  }
  for (const resource of manifest.resources) check(`resource ${resource.name}`, resource);
  if (problems.length) throw new Error(`manifest has resolved values:\n- ${problems.join("\n- ")}`);
}

/** Parses and sanity-checks a manifest read from a bundle or a release asset. */
export function parseManifest(text: string): ReleaseManifest {
  const manifest = JSON.parse(text) as ReleaseManifest;
  if (typeof manifest?.product !== "string" || !manifest.product) {
    throw new Error("not a release manifest");
  }
  if (typeof manifest.productLabel !== "string" || !manifest.productLabel) {
    throw new Error("malformed manifest: no product label");
  }
  if (manifest.manifestVersion !== MANIFEST_VERSION) {
    throw new Error(
      `manifest version ${manifest.manifestVersion} is not supported by this tool (expects ${MANIFEST_VERSION}); update create-composable-os`,
    );
  }
  if (!Array.isArray(manifest.workers) || !Array.isArray(manifest.migrations)) {
    throw new Error("malformed manifest");
  }
  const problems = deployableProblems(manifest);
  if (problems.length) throw new Error(`malformed manifest: ${problems.join("; ")}`);
  return manifest;
}

/** Workers in deploy order: dependencies (service-binding targets) first, then by name. */
export function deployOrder(workers: WorkerEntry[]): WorkerEntry[] {
  const byName = new Map(workers.map((w) => [w.name, w]));
  const out: WorkerEntry[] = [];
  const state = new Map<string, "visiting" | "done">();
  const visit = (worker: WorkerEntry) => {
    const seen = state.get(worker.name);
    if (seen === "done") return;
    if (seen === "visiting") return; // a cycle (self-binding): order by name
    state.set(worker.name, "visiting");
    for (const dep of [...worker.dependsOn].sort()) {
      const target = byName.get(dep);
      if (target && target !== worker) visit(target);
    }
    state.set(worker.name, "done");
    out.push(worker);
  };
  for (const worker of [...workers].sort((a, b) => a.name.localeCompare(b.name))) visit(worker);
  return out;
}

/** The binding name a gatekeeper gets on demo-runner: `email-send` → `GATEKEEPER_EMAIL_SEND`. */
export function gatekeeperBindingName(prefix: string, shortName: string): string {
  return `${prefix}${shortName.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
}

/** JSON with sorted keys, so manifests diff cleanly and hash stably. Arrays keep their order. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value), null, 2);
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const item = (value as Record<string, unknown>)[key];
      if (item !== undefined) out[key] = sortKeys(item);
    }
    return out;
  }
  return value;
}
