// Generates the release manifest from the repository's own configuration (ADR 0053, ADR 0160),
// following Cloudflare OS's scripts/release/manifest-lib.ts:
//
// - Workers: every `apps/*/wrangler.jsonc` and `packages/*/wrangler.jsonc`. Bindings, resources,
//   crons and Durable Object migrations come from those files, so a binding added there (a queue
//   in stage 5, a Vectorize index in stage 7a) reaches the manifest with no change here.
// - Secrets: `secrets.required` in wrangler.jsonc, the Deploy-button descriptions in
//   package.json (`cloudflare.bindings`), and `deploy-inputs.json` `secrets`.
// - Feature bindings: `deploy-inputs.json` `features`, bindings that the committed wrangler.jsonc
//   leaves out because they only work remotely (stage 7a's `ai` and `vectorize`, ADR 0156) and
//   that an installer can turn off (`--ai off`). scripts/deploy.mjs reads the same file.
// - Core migrations and CORE_SCHEMA_VERSION from packages/db; the extension contract from
//   packages/sdk.
//
// Every account-specific value becomes a placeholder (see packages/release/src/manifest.ts). A
// config key this generator does not know fails the build: a new kind of setting needs a decision
// about how installed deployments get it.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { deployedName, deployedNameList, type HostDefinition } from "@composable-os/product";
import {
  type AiGatewayConfig,
  channelOf,
  type DurableObjectMigration,
  FEATURES,
  type Feature,
  MANIFEST_VERSION,
  type ManifestBinding,
  type ManifestContainer,
  type ManifestInput,
  type ManifestModule,
  type ManifestSecret,
  placeholder,
  type ReleaseManifest,
  type ResourceEntry,
  type SecretSource,
  sha256Hex,
  type WorkerEntry,
  type WorkerRole,
} from "@composable-os/release";

/** Strips // and /* comments and trailing commas from JSONC. Strings are left alone. */
export function parseJsonc(text: string): unknown {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    const next = text[i + 1];
    if (inString) {
      out += c;
      if (c === "\\") {
        out += next ?? "";
        i++;
      } else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      out += c;
    } else if (c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && next === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i++;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

// biome-ignore lint/suspicious/noExplicitAny: wrangler.jsonc is untyped JSON; keys are checked below.
export type WranglerConfig = Record<string, any>;

export interface DeployablePackage {
  /** Repository-relative directory, e.g. `apps/app`. */
  dir: string;
  role: WorkerRole;
  config: WranglerConfig;
  /** package.json's Deploy-button binding descriptions (`cloudflare.bindings`). */
  bindingDocs: Record<string, { description?: string }>;
  /** deploy-inputs.json secrets, if any. */
  inputSecrets: { name: string; required: boolean; description?: string }[];
  /**
   * deploy-inputs.json `vectorize`: how each index is created (wrangler.jsonc cannot say), e.g.
   * `{ "cos-records": { "dimensions": 384, "metric": "cosine", "metadataIndexes":
   * [{ "propertyName": "object", "indexType": "string" }] } }`.
   */
  vectorize: Record<string, Record<string, unknown>>;
  /**
   * deploy-inputs.json `features`: bindings added only when the feature is on, e.g.
   * `{ "ai": { "ai": { "binding": "AI" }, "vectorize": [{ "binding": "VECTORIZE",
   * "index_name": "cos-records" }] } }`.
   */
  features: Partial<Record<Feature, WranglerConfig>>;
  /** deploy-inputs.json `aiGateway` (ADR 0180): the app's AI Gateway settings and custom providers. */
  aiGateway?: AiGatewayConfig;
}

/**
 * Workers with a wrangler.jsonc that are not part of a deployment: the landing page
 * (the Composable OS site, ADR 0191) is deployed on its own by .github/workflows/marketing.yml, the
 * docs site (ADR 0930) by .github/workflows/docs.yml. The proof Worker
 * of a client's database (apps/client-db-proof, stage 66 step 1, ADR 0612) is a measurement,
 * deployed only by hand by .github/workflows/client-db-proof.yml, and so is the proof of the Postgres
 * handle through Hyperdrive (apps/pg-proof, stage 67), by its own scripts/deploy.mjs. The Worker that holds clients'
 * databases (apps/client-db, stage 66 step 2, ADR 0614), the operator's Worker (apps/operator,
 * step 7, ADR 0618) and cos-front (apps/front, step 8, ADR 0619) are released as `fleet` Workers: optional, and deployed only on a deployment
 * whose state is a fleet's (packages/release fleet.ts), never on a single-client one, as is the checks
 * sandbox (apps/checks, stage 87 step 4, ADR 1092): cos-checks and its container, whose image
 * release.yml pushes to the fleet's account.
 */
const NOT_RELEASED = new Set([
  "apps/marketing",
  "apps/docs",
  "apps/client-db-proof",
  "apps/pg-proof",
]);

/** Every wrangler.jsonc under apps/ and packages/, sorted by directory. */
export function readDeployablePackages(root: string): DeployablePackage[] {
  const out: DeployablePackage[] = [];
  for (const parent of ["apps", "packages"]) {
    for (const name of readdirSync(join(root, parent)).sort()) {
      const dir = `${parent}/${name}`;
      if (NOT_RELEASED.has(dir)) continue;
      const configPath = join(root, dir, "wrangler.jsonc");
      try {
        if (!statSync(configPath).isFile()) continue;
      } catch {
        continue;
      }
      const config = parseJsonc(readFileSync(configPath, "utf8")) as WranglerConfig;
      const pkg = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));
      let inputSecrets: DeployablePackage["inputSecrets"] = [];
      let vectorize: DeployablePackage["vectorize"] = {};
      let features: DeployablePackage["features"] = {};
      let aiGateway: AiGatewayConfig | undefined;
      let inputsText: string | null = null;
      try {
        inputsText = readFileSync(join(root, dir, "deploy-inputs.json"), "utf8");
      } catch {
        inputsText = null;
      }
      if (inputsText !== null) {
        const inputs = JSON.parse(inputsText);
        // Bindings for local development only (scripts/deploy.mjs leaves them out too).
        const devOnly = new Set<string>(inputs.devOnly?.services ?? []);
        if (config.services) {
          config.services = config.services.filter(
            (service: { binding: string }) => !devOnly.has(service.binding),
          );
        }
        inputSecrets = inputs.secrets ?? [];
        vectorize = inputs.vectorize ?? {};
        features = inputs.features ?? {};
        if (inputs.aiGateway !== undefined) aiGateway = checkAiGateway(dir, inputs.aiGateway);
      }
      out.push({
        dir,
        role: roleOf(dir),
        config,
        bindingDocs: pkg.cloudflare?.bindings ?? {},
        inputSecrets,
        vectorize,
        features,
        ...(aiGateway ? { aiGateway } : {}),
      });
    }
  }
  return out;
}

/** Checks deploy-inputs.json `aiGateway`: a custom provider needs a slug, a name and an https URL. */
export function checkAiGateway(dir: string, value: unknown): AiGatewayConfig {
  const where = `${dir}/deploy-inputs.json aiGateway`;
  const config = value as Partial<AiGatewayConfig>;
  if (!config || typeof config !== "object") throw new Error(`${where}: expected an object`);
  const unknown = Object.keys(config).filter((k) => k !== "settings" && k !== "customProviders");
  if (unknown.length) throw new Error(`${where}: unknown key(s) ${unknown.join(", ")}`);
  const settings = config.settings ?? {};
  if ("authentication" in settings && settings.authentication !== true) {
    throw new Error(`${where}: authentication is always on (ADR 0180)`);
  }
  const slugs = new Set<string>();
  const customProviders = (config.customProviders ?? []).map((p) => {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(p.slug ?? "") || p.slug.startsWith("custom-")) {
      throw new Error(`${where}: bad slug ${p.slug} (lowercase, digits and -; no custom- prefix)`);
    }
    if (slugs.has(p.slug)) throw new Error(`${where}: slug ${p.slug} twice`);
    slugs.add(p.slug);
    if (!p.name) throw new Error(`${where}: ${p.slug} has no name`);
    if (!/^https:\/\/[^/\s]+/.test(p.baseUrl ?? "")) {
      throw new Error(`${where}: ${p.slug} baseUrl must be an https:// URL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      baseUrl: p.baseUrl,
      ...(p.description ? { description: p.description } : {}),
      ...(p.link ? { link: p.link } : {}),
    };
  });
  return { settings, customProviders };
}

function roleOf(dir: string): WorkerRole {
  if (dir === "apps/app") return "app";
  if (dir === "apps/runner") return "runner";
  if (
    dir === "apps/client-db" ||
    dir === "apps/operator" ||
    dir === "apps/front" ||
    dir === "apps/checks"
  ) {
    return "fleet";
  }
  if (dir.startsWith("packages/gatekeeper-")) return "gatekeeper";
  throw new Error(`cannot classify deployable package ${dir}: decide its role in manifest-lib.ts`);
}

// Keys this generator understands. Anything else fails the release build.
/** Binding kinds a feature may add (deploy-inputs.json `features`). */
const FEATURE_KEYS = new Set(["ai", "vectorize"]);

const HANDLED_KEYS = new Set([
  "$schema",
  "name",
  "main",
  "build",
  "rules",
  // Build-time, like `rules`: the modules it finds are in the dry-run output, which the release
  // carries whole (build-release.ts reads it recursively). cos-runner's sucrase.js (ADR 0043).
  "find_additional_modules",
  "compatibility_date",
  "compatibility_flags",
  "observability",
  "upload_source_maps",
  "workers_dev",
  "preview_urls",
  "triggers",
  "d1_databases",
  "r2_buckets",
  "kv_namespaces",
  "services",
  "durable_objects",
  "migrations",
  "workflows",
  "queues",
  "vectorize",
  "ai",
  "ratelimits",
  "worker_loaders",
  "send_email",
  "version_metadata",
  "browser",
  "analytics_engine_datasets",
  // A container (cos-checks): its class, instance type and instance cap. The image is built and
  // pushed by release.yml, named for the product and tagged with the version (containerEntries).
  "containers",
  "secrets",
  "vars",
]);

/** Where a secret's value comes from at install (see SecretSource). */
const SECRET_SOURCES: Record<string, SecretSource> = {
  BETTER_AUTH_SECRET: "generated",
  BETTER_AUTH_URL: "installer",
  COS_UPDATE_TOKEN: "installer",
  // The desk origin's secret (ADR 0649): made by the installer on a custom domain, which has a
  // desk hostname.
  DESK_SECRET: "installer",
  CF_ACCESS_TEAM_DOMAIN: "installer",
  CF_ACCESS_AUD: "installer",
  // Settings → AI's token (deploy.mjs and create-composable-os read it from COS_AI_ADMIN_TOKEN).
  CLOUDFLARE_API_TOKEN: "installer",
  // Generated by the installer and the updater with AI Gateway (ADR 0180).
  AI_GATEWAY_TOKEN: "installer",
  // Generated by the installer and cos deploy when the fake payment provider is on (issue #217).
  FAKE_WEBHOOK_SECRET: "generated",
};

/** Vars an installer asks about, when a Worker declares them. */
const INPUT_VARS: Record<string, { description: string; options?: string[] }> = {
  IDENTITY_PROVIDER: {
    description: "Identity adapter: Better Auth (email and password) or Cloudflare Access",
    options: ["better-auth", "cloudflare-access"],
  },
  AUTH_ALLOW_SIGNUP: {
    description: "Let anyone sign up (true), or only the first user (false)",
    options: ["false", "true"],
  },
  APPROVAL_FLOOR: { description: "Approval-policy floor no preset can loosen (JSON, ADR 0011)" },
  COS_PACKS: {
    description:
      'The packs this deployment installs: "*" the release product\'s own packs, a comma-separated list of packs the release carries, or "" for none (set by cos deploy, ADR 0422)',
  },
  COS_ORG_EXTENSIONS: {
    description:
      "sha256 of the org's own extensions in the BLOBS bucket, installed as shipped (set by cos deploy, ADR 0422)",
  },
  AI_GATEWAY_ID: {
    description: "AI Gateway every model call goes through (usage and spend per role, BYOK)",
  },
  AI_MODEL_ROLES: {
    description:
      "Deploy-config layer of the model registry: a preset (create-composable-os --model-roles) or JSON (ADR 0150, ADR 0192)",
  },
  AI_GATEWAY_REST: {
    description:
      "true when AI_GATEWAY_TOKEN can call Workers AI: Workers AI then goes over REST through the gateway with payload logging off (set by the installer, ADR 0330)",
  },
  AI_GATEWAY_BYOK: {
    description: "Providers whose key AI Gateway holds as BYOK, comma-separated (ADR 0192)",
  },
  JUDGE_BYOK: {
    description:
      "true when AI Gateway holds the judge's TypeSafe key as BYOK under custom-typesafe (create-composable-os --provider-key typesafe=…, ADR 0230)",
  },
  JUDGE_PLACEMENTS: {
    description:
      'Deploy layer of the judge\'s placement switches, JSON { "<placement>": true | false } (ADR 0230, ADR 0232)',
  },
  COS_SUPPORT_PUBLIC_KEY: {
    description:
      "Hosted SaaS only: the control plane's Ed25519 public key (raw, base64url) for support-access tokens; empty means no support access (ADR 0212)",
  },
};

const kebab = (s: string) => s.toLowerCase().replace(/_/g, "-");

export interface WorkerBuild {
  pkg: DeployablePackage;
  mainModule: string;
  modules: ManifestModule[];
  /** Static assets (cos-app): upload-session manifest and serving config. */
  assets?: WorkerEntry["assets"];
}

/** Vars whose value is a comma-separated list of Worker names. */
const WORKER_LIST_VARS = new Set(["AI_SECRET_SCRIPTS"]);

interface Context {
  /** The product the release is of: every Worker and resource is named from it. */
  product: HostDefinition;
  version: string;
  /** Whether the release's container images were pushed (`ReleaseSources.imagesPushed`). */
  imagesPushed: boolean;
  resources: Map<string, ResourceEntry>;
}

function addResource(
  ctx: Context,
  resource: Omit<ResourceEntry, "usedBy" | "optional">,
  worker: string,
  optional: boolean,
) {
  const key = `${resource.type}:${resource.name}`;
  const existing = ctx.resources.get(key);
  if (existing) {
    if (!existing.usedBy.includes(worker)) existing.usedBy.push(worker);
    existing.optional = existing.optional && optional;
    // Needed whatever the feature, once any Worker binds it unconditionally.
    if (existing.feature !== resource.feature) delete existing.feature;
    return;
  }
  ctx.resources.set(key, { ...resource, usedBy: [worker], optional });
}

/** Builds one Worker's manifest entry from its wrangler.jsonc and its built modules. */
export async function buildWorkerEntry(build: WorkerBuild, ctx: Context): Promise<WorkerEntry> {
  const { pkg } = build;
  const config = pkg.config;
  // wrangler.jsonc names Workers and resources with the platform's prefix; a release names them
  // for the product (packages/product).
  const named = (local: unknown) => deployedName(ctx.product, String(local));
  const name = named(config.name);
  const unknown = Object.keys(config).filter((key) => !HANDLED_KEYS.has(key));
  if (unknown.length) {
    throw new Error(
      `${pkg.dir}/wrangler.jsonc has key(s) the release manifest does not handle: ${unknown.join(", ")}. ` +
        "Decide how installed deployments get them in scripts/release/manifest-lib.ts.",
    );
  }
  const optional = pkg.role === "gatekeeper" || pkg.role === "fleet";
  const shortName =
    pkg.role === "gatekeeper" ? pkg.dir.slice("packages/gatekeeper-".length) : undefined;
  const bindings: ManifestBinding[] = [];
  const dependsOn = new Set<string>();

  for (const db of config.d1_databases ?? []) {
    const dbName = named(db.database_name);
    const ref = placeholder("D1_ID", dbName);
    bindings.push({ type: "d1", name: db.binding, database_id: ref });
    addResource(
      ctx,
      { type: "d1", name: dbName, placeholder: ref, implicit: false },
      name,
      optional,
    );
  }
  for (const bucket of config.r2_buckets ?? []) {
    const bucketName = named(bucket.bucket_name);
    const ref = placeholder("R2_NAME", bucketName);
    bindings.push({ type: "r2_bucket", name: bucket.binding, bucket_name: ref });
    addResource(
      ctx,
      { type: "r2", name: bucketName, placeholder: ref, implicit: false },
      name,
      optional,
    );
  }
  for (const kv of config.kv_namespaces ?? []) {
    // wrangler provisions these by binding; releases name them after the Worker and binding.
    const title = `${name}-${kebab(kv.binding)}`;
    const ref = placeholder("KV_ID", title);
    bindings.push({ type: "kv_namespace", name: kv.binding, namespace_id: ref });
    addResource(
      ctx,
      { type: "kv", name: title, placeholder: ref, implicit: false },
      name,
      optional,
    );
  }
  for (const service of config.services ?? []) {
    bindings.push({
      type: "service",
      name: service.binding,
      service: placeholder("WORKER_NAME", named(service.service)),
      ...(service.entrypoint ? { entrypoint: service.entrypoint } : {}),
    });
    if (named(service.service) !== name) dependsOn.add(named(service.service));
  }
  for (const ns of config.durable_objects?.bindings ?? []) {
    bindings.push({
      type: "durable_object_namespace",
      name: ns.name,
      class_name: ns.class_name,
      ...(ns.script_name ? { script_name: placeholder("WORKER_NAME", named(ns.script_name)) } : {}),
    });
    if (!ns.script_name) {
      addResource(
        ctx,
        { type: "durable_object", name: `${name}:${ns.class_name}`, implicit: true },
        name,
        optional,
      );
    }
  }
  for (const workflow of config.workflows ?? []) {
    bindings.push({
      type: "workflow",
      name: workflow.binding,
      workflow_name: named(workflow.name),
      class_name: workflow.class_name,
      ...(workflow.script_name
        ? { script_name: placeholder("WORKER_NAME", named(workflow.script_name)) }
        : {}),
    });
    if (!workflow.script_name) {
      addResource(
        ctx,
        { type: "workflow", name: named(workflow.name), implicit: true },
        name,
        optional,
      );
    }
  }
  for (const producer of config.queues?.producers ?? []) {
    const queue = named(producer.queue);
    const ref = placeholder("QUEUE_NAME", queue);
    bindings.push({
      type: "queue",
      name: producer.binding,
      queue_name: ref,
      ...(producer.delivery_delay !== undefined ? { delivery_delay: producer.delivery_delay } : {}),
    });
    addResource(
      ctx,
      { type: "queue", name: queue, placeholder: ref, implicit: false },
      name,
      optional,
    );
  }
  const queueConsumers: WorkerEntry["queueConsumers"] = [];
  for (const consumer of config.queues?.consumers ?? []) {
    const queue = named(consumer.queue);
    const deadLetter = consumer.dead_letter_queue ? named(consumer.dead_letter_queue) : undefined;
    const ref = placeholder("QUEUE_NAME", queue);
    addResource(
      ctx,
      { type: "queue", name: queue, placeholder: ref, implicit: false },
      name,
      optional,
    );
    if (deadLetter) {
      addResource(
        ctx,
        {
          type: "queue",
          name: deadLetter,
          placeholder: placeholder("QUEUE_NAME", deadLetter),
          implicit: false,
        },
        name,
        optional,
      );
    }
    const settings: Record<string, unknown> = {};
    if (consumer.max_batch_size !== undefined) settings.batch_size = consumer.max_batch_size;
    if (consumer.max_batch_timeout !== undefined)
      settings.max_wait_time_ms = consumer.max_batch_timeout * 1000;
    if (consumer.max_retries !== undefined) settings.max_retries = consumer.max_retries;
    if (consumer.max_concurrency !== undefined) settings.max_concurrency = consumer.max_concurrency;
    if (consumer.retry_delay !== undefined) settings.retry_delay = consumer.retry_delay;
    queueConsumers.push({
      queue: ref,
      settings,
      ...(deadLetter ? { deadLetterQueue: placeholder("QUEUE_NAME", deadLetter) } : {}),
    });
  }
  // Vectorize and Workers AI, from wrangler.jsonc and from the package's feature bindings.
  const sources: [WranglerConfig, Feature | undefined][] = [[config, undefined]];
  for (const [feature, extra] of Object.entries(pkg.features)) {
    if (!(FEATURES as readonly string[]).includes(feature)) {
      throw new Error(`${pkg.dir}/deploy-inputs.json: unknown feature ${feature}`);
    }
    const bad = Object.keys(extra ?? {}).filter((key) => !FEATURE_KEYS.has(key));
    if (bad.length) {
      throw new Error(
        `${pkg.dir}/deploy-inputs.json feature ${feature} has key(s) the release manifest does not handle: ${bad.join(", ")}`,
      );
    }
    sources.push([extra as WranglerConfig, feature as Feature]);
  }
  for (const [source, feature] of sources) {
    const tag = feature ? { feature } : {};
    for (const index of source.vectorize ?? []) {
      const indexName = named(index.index_name);
      const ref = placeholder("VECTORIZE_NAME", indexName);
      bindings.push({ type: "vectorize", name: index.binding, index_name: ref, ...tag });
      addResource(
        ctx,
        {
          type: "vectorize",
          name: indexName,
          placeholder: ref,
          implicit: false,
          // wrangler.jsonc does not say how an index was created: deploy-inputs.json `vectorize`
          // does, else the binding's dimensions/metric, else the default embedding model's preset.
          config:
            pkg.vectorize[index.index_name] ??
            (index.dimensions && index.metric
              ? { dimensions: index.dimensions, metric: index.metric }
              : { preset: index.preset ?? "@cf/baai/bge-small-en-v1.5" }),
          ...tag,
        },
        name,
        optional,
      );
    }
    if (source.ai) bindings.push({ type: "ai", name: source.ai.binding, ...tag });
  }
  for (const limit of config.ratelimits ?? []) {
    bindings.push({
      type: "ratelimit",
      name: limit.name,
      namespace_id: String(limit.namespace_id),
      simple: limit.simple,
    });
  }
  for (const loader of config.worker_loaders ?? []) {
    bindings.push({ type: "worker_loader", name: loader.binding });
  }
  for (const email of config.send_email ?? []) {
    const { name: binding, ...rest } = email;
    bindings.push({ type: "send_email", name: binding, ...rest });
  }
  if (config.version_metadata) {
    bindings.push({ type: "version_metadata", name: config.version_metadata.binding });
  }
  if (config.browser) bindings.push({ type: "browser", name: config.browser.binding });
  for (const dataset of config.analytics_engine_datasets ?? []) {
    bindings.push({
      type: "analytics_engine",
      name: dataset.binding,
      dataset: dataset.dataset ?? dataset.binding,
    });
  }

  // Vars, with the per-role values a release templates.
  const vars: Record<string, unknown> = { ...(config.vars ?? {}) };
  if (pkg.role === "app") {
    vars.COS_RELEASE_VERSION = ctx.version;
    vars.COS_ACCOUNT_ID = "$ACCOUNT_ID";
  }
  // Stage 7a: AI Gateway URLs and Settings → AI's API calls need the account id.
  if ("CLOUDFLARE_ACCOUNT_ID" in vars) vars.CLOUDFLARE_ACCOUNT_ID = "$ACCOUNT_ID";
  if (pkg.role === "runner" && "APP_ORIGIN" in vars) vars.APP_ORIGIN = "https://$HOSTNAME";
  if (pkg.role === "gatekeeper" && "BASE_URL" in vars) {
    vars.BASE_URL = `https://$HOSTNAME/gatekeeper/${shortName}`;
  }
  for (const key of WORKER_LIST_VARS) {
    if (typeof vars[key] === "string") vars[key] = deployedNameList(ctx.product, vars[key]);
  }
  for (const [key, value] of Object.entries(vars).sort(([a], [b]) => a.localeCompare(b))) {
    bindings.push(
      typeof value === "string"
        ? { type: "plain_text", name: key, text: value }
        : { type: "json", name: key, json: value },
    );
  }

  // Secrets.
  const secrets = new Map<string, ManifestSecret>();
  for (const secret of config.secrets?.required ?? []) {
    secrets.set(secret, {
      name: secret,
      required: true,
      source: SECRET_SOURCES[secret] ?? "user",
      ...(pkg.bindingDocs[secret]?.description
        ? { description: pkg.bindingDocs[secret].description }
        : {}),
    });
  }
  for (const [secret, doc] of Object.entries(pkg.bindingDocs)) {
    if (secrets.has(secret) || secret in vars) continue;
    secrets.set(secret, {
      name: secret,
      required: false,
      source: SECRET_SOURCES[secret] ?? "user",
      ...(doc.description ? { description: doc.description } : {}),
    });
  }
  for (const input of pkg.inputSecrets) {
    secrets.set(input.name, {
      name: input.name,
      required: input.required,
      source: SECRET_SOURCES[input.name] ?? "user",
      ...(input.description ? { description: input.description } : {}),
    });
  }
  const secretList = [...secrets.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const secret of secretList) {
    bindings.push({ type: "secret_text", name: secret.name, text: `$SECRET(${secret.name})` });
  }

  const containers = containerEntries(config, name, ctx.version, ctx.imagesPushed);
  const entry: Omit<WorkerEntry, "sha256"> = {
    name,
    package: pkg.dir,
    role: pkg.role,
    optional,
    ...(shortName ? { shortName } : {}),
    mainModule: build.mainModule,
    modules: build.modules,
    compatibilityDate: String(config.compatibility_date),
    compatibilityFlags: config.compatibility_flags ?? [],
    durableObjectMigrations: (config.migrations ?? []) as DurableObjectMigration[],
    bindings,
    secrets: secretList,
    crons: config.triggers?.crons ?? [],
    public: pkg.role === "app" ? true : config.workers_dev !== false,
    ...(config.observability ? { observability: config.observability } : {}),
    ...(build.assets ? { assets: build.assets } : {}),
    queueConsumers,
    dependsOn: [...dependsOn].sort(),
    ...(pkg.role === "runner"
      ? { gatekeeperBindings: { prefix: "GATEKEEPER_", entrypoint: "GatekeeperVendor" } }
      : {}),
    ...(containers.length ? { containers } : {}),
  };
  return { ...entry, sha256: await sha256Hex(JSON.stringify(entry)) };
}

/**
 * A Worker's containers, as a release ships them: the class, the instance type and cap from
 * wrangler.jsonc, and, when release.yml pushed it (`imagesPushed`), the image named for the
 * product's Worker (`composable-checks`) and tagged with the version
 * (scripts/release/push-checks-image.ts). Without it the manifest names no image, and the engine
 * makes no container application. wrangler.jsonc's own `image` (a Dockerfile) is for a
 * developer's `wrangler deploy` only.
 */
export function containerEntries(
  config: WranglerConfig,
  workerName: string,
  version: string,
  imagesPushed: boolean,
): ManifestContainer[] {
  const list = (config.containers ?? []) as {
    class_name?: string;
    instance_type?: string;
    max_instances?: number;
  }[];
  return list.map((c, i) => {
    if (!c.class_name) throw new Error(`${workerName}: containers[${i}] has no class_name`);
    return {
      className: c.class_name,
      ...(imagesPushed
        ? { image: { name: imageName(workerName, list.length, i), tag: version } }
        : {}),
      instanceType: c.instance_type ?? "standard-1",
      maxInstances: c.max_instances ?? 1,
    };
  });
}

/** The image's name: the Worker's name, with the container's index when it has several. */
function imageName(workerName: string, count: number, index: number): string {
  return count === 1 ? workerName : `${workerName}-${index}`;
}

export interface ReleaseSources {
  root: string;
  /** The product the release is of (`--host`). */
  product: HostDefinition;
  version: string;
  commit: string;
  repository: string;
  wranglerVersion: string;
  /**
   * Whether release.yml pushed the release's container images (the checks sandbox's) to the
   * fleet's registry before building it. Only then does the manifest name them.
   */
  imagesPushed?: boolean;
}

/** Core migrations, in order, with their SQL. */
export function readMigrations(root: string): [string, string][] {
  const dir = join(root, "packages/db/migrations");
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => [name, readFileSync(join(dir, name), "utf8")]);
}

/**
 * The Postgres files a deployment on Postgres is made from (stage 67 step 12), by their path
 * inside packages/db/postgres: the baseline and its seeds, search, views and triggers, the
 * registry, and any migration after the baseline (`migrations/*.sql`). The README and the type
 * map are the generator's, not a deployment's. Sorted by path.
 */
export function readPostgresFiles(root: string): Map<string, string> {
  const dir = join(root, "packages/db/postgres");
  const out = new Map<string, string>();
  const walk = (sub: string) => {
    for (const entry of readdirSync(join(dir, sub), { withFileTypes: true })) {
      const path = sub ? `${sub}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith(".sql")) out.set(path, readFileSync(join(dir, path), "utf8"));
    }
  };
  walk("");
  return new Map([...out].sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * CORE_SCHEMA_VERSION as the Workers were built with it: packages/db's generated module, which
 * packages/db/scripts/schema-version.mjs writes from the migration files (on install and in
 * `pnpm build`). generateManifest checks it against the migrations it ships.
 */
export function readCoreSchemaVersion(root: string): number {
  const file = "packages/db/src/generated/schema-version.ts";
  const text = readFileSync(join(root, file), "utf8");
  const match = /export const CORE_SCHEMA_VERSION = (\d+);/.exec(text);
  if (!match) throw new Error(`CORE_SCHEMA_VERSION not found in ${file}`);
  return Number(match[1]);
}

export async function readExtensionContract(root: string) {
  const contract = (await import(join(root, "packages/sdk/src/contract.ts"))) as {
    CONTRACT_VERSION: number;
    SUPPORTED_CONTRACT_VERSIONS: readonly number[];
  };
  return {
    version: contract.CONTRACT_VERSION,
    supported: [...contract.SUPPORTED_CONTRACT_VERSIONS].sort((a, b) => a - b),
  };
}

/** Assembles the manifest from the configs, the built Workers and the migrations. */
export async function generateManifest(
  sources: ReleaseSources,
  builds: WorkerBuild[],
  migrations: [string, string][],
): Promise<ReleaseManifest> {
  const ctx: Context = {
    product: sources.product,
    version: sources.version,
    imagesPushed: sources.imagesPushed ?? false,
    resources: new Map(),
  };
  const workers: WorkerEntry[] = [];
  for (const build of [...builds].sort((a, b) => a.pkg.dir.localeCompare(b.pkg.dir))) {
    workers.push(await buildWorkerEntry(build, ctx));
  }
  const names = new Set<string>();
  for (const worker of workers) {
    if (names.has(worker.name)) throw new Error(`two Workers are named ${worker.name}`);
    names.add(worker.name);
  }
  const schemaVersion = readCoreSchemaVersion(sources.root);
  const last = Number(migrations.at(-1)?.[0].slice(0, 4));
  if (last !== schemaVersion) {
    throw new Error(`CORE_SCHEMA_VERSION is ${schemaVersion} but the last migration is ${last}`);
  }

  const inputs: ManifestInput[] = [
    {
      name: "HOSTNAME",
      kind: "placeholder",
      description: `Public hostname: ${sources.product.names.app}.<subdomain>.workers.dev or a hostname on your zone`,
    },
  ];
  for (const [varName, info] of Object.entries(INPUT_VARS)) {
    const users = workers.filter((w) =>
      w.bindings.some((b) => b.type === "plain_text" && b.name === varName),
    );
    if (!users.length) continue;
    const appDefault = users[0]?.bindings.find((b) => b.name === varName)?.text;
    inputs.push({
      name: varName,
      kind: "var",
      workers: users.map((w) => w.name),
      description: info.description,
      ...(info.options ? { options: info.options } : {}),
      ...(typeof appDefault === "string" ? { default: appDefault } : {}),
    });
  }

  // AI Gateway set-up comes from the app's deploy-inputs.json (ADR 0180).
  const aiGateway = builds.find((b) => b.pkg.role === "app")?.pkg.aiGateway;

  const assets: Record<string, { size: number }> = {};
  for (const worker of workers) {
    for (const file of Object.values(worker.assets?.files ?? {}))
      assets[file.hash] = { size: file.size };
  }
  const migrationEntries = [];
  for (const [name, sql] of migrations)
    migrationEntries.push({ name, sha256: await sha256Hex(sql) });

  return {
    manifestVersion: MANIFEST_VERSION,
    product: sources.product.id,
    productLabel: sources.product.label,
    version: sources.version,
    channel: channelOf(sources.version),
    commit: sources.commit,
    repository: sources.repository,
    wranglerVersion: sources.wranglerVersion,
    extensionContract: await readExtensionContract(sources.root),
    coreSchemaVersion: schemaVersion,
    migrations: migrationEntries,
    workers,
    resources: [...ctx.resources.values()]
      .map((r) => ({ ...r, usedBy: [...r.usedBy].sort() }))
      .sort((a, b) => `${a.type}:${a.name}`.localeCompare(`${b.type}:${b.name}`)),
    inputs,
    assets,
    ...(aiGateway ? { aiGateway } : {}),
  };
}
