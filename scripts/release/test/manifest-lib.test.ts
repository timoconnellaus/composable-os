// Golden test for the release manifest (AC1), run against the repository's REAL wrangler.jsonc
// files, package.json binding docs, deploy-inputs.json files and migrations, with one fixture
// module per Worker and a fixture asset directory standing in for real builds. So changing any
// Worker's config (a new binding, a new secret) fails this test until the golden file is
// regenerated, which forces a look at how the change reaches installed deployments.
//
// The core migrations and coreSchemaVersion are left out of the golden (it holds placeholders for
// them) and checked against packages/db/migrations instead, so adding a migration is only adding
// its file: parallel PRs that each add one do not all edit the golden (CONTRIBUTING.md, Working in
// parallel).
//
// Regenerate: UPDATE_GOLDEN=1 pnpm --filter @composable-os/release-scripts test
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILD_HOST, hosts } from "@composable-os/hosts";
import type { HostDefinition } from "@composable-os/product";
import { loadHost } from "@composable-os/product/node";
import {
  assertUnresolved,
  deployOrder,
  placeholdersIn,
  type ReleaseManifest,
  sha256Hex,
  stableStringify,
} from "@composable-os/release";
import { describe, expect, it } from "vitest";
import { collectAssets } from "../build-release.ts";
import {
  checkAiGateway,
  generateManifest,
  parseJsonc,
  readDeployablePackages,
  readMigrations,
  type WorkerBuild,
} from "../manifest-lib.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..", "..");
const GOLDEN = join(HERE, "testdata", "golden-manifest.json");

// The fixture host, the build's own (stage 92 Part D).
const PRODUCT = hosts[BUILD_HOST] as HostDefinition;
const APP = PRODUCT.names.app;
const RUNNER = PRODUCT.names.runner;
const RECORDS = `${PRODUCT.names.resourcePrefix}records`;
const DEMO = join(HERE, "testdata", "products", "demo", "product.ts");

async function fixtureManifest(version = "1.0.0", product = PRODUCT): Promise<ReleaseManifest> {
  const packages = readDeployablePackages(ROOT);
  const assets = await collectAssets(join(HERE, "testdata", "fixture-assets"));
  const builds: WorkerBuild[] = [];
  for (const pkg of packages) {
    const body = `// fixture module for ${pkg.dir}\nexport default {};\n`;
    builds.push({
      pkg,
      mainModule: "index.js",
      modules: [
        { name: "index.js", type: "esm", sha256: await sha256Hex(body), size: body.length },
      ],
      ...(pkg.role === "app" ? { assets: { config: {}, files: assets.files } } : {}),
    });
  }
  return generateManifest(
    {
      root: ROOT,
      product,
      version,
      commit: "0123456789abcdef0123456789abcdef01234567",
      repository: product.updateRepository,
      wranglerVersion: "0.0.0-fixture",
    },
    builds,
    readMigrations(ROOT),
  );
}

describe("release manifest", () => {
  it("names every Worker and resource from the product definition", async () => {
    const demo = await loadHost(DEMO);
    const manifest = await fixtureManifest("1.0.0", demo);
    expect(manifest.product).toBe("demo");
    expect(manifest.productLabel).toBe("Demo");
    const names = manifest.workers.map((w) => w.name);
    expect(names).toContain("demo-app");
    expect(names).toContain("demo-runner");
    expect(names.filter((n) => !n.startsWith("demo-"))).toEqual([]);
    expect(names.filter((n) => n.startsWith("demo-gatekeeper-")).length).toBeGreaterThan(0);
    expect(manifest.resources.find((r) => r.type === "d1")?.name).toBe("demo");
    // Nothing in the manifest still carries the default product's names.
    const text = stableStringify(manifest);
    for (const name of [PRODUCT.names.app, PRODUCT.names.runner, PRODUCT.names.resourcePrefix]) {
      expect(text).not.toContain(`"${name}`);
      expect(text).not.toContain(`(${name}`);
    }
    const app = manifest.workers.find((w) => w.role === "app");
    expect(app?.bindings).toContainEqual({
      type: "plain_text",
      name: "AI_SECRET_SCRIPTS",
      text: "demo-app,demo-runner",
    });
    expect(app?.dependsOn).toEqual(["demo-runner"]);
  });

  it("matches the golden file (all but the migrations)", async () => {
    const manifest = await fixtureManifest();
    const text = `${stableStringify({
      ...manifest,
      coreSchemaVersion: "<from packages/db/migrations>",
      migrations: "<from packages/db/migrations>",
    })}\n`;
    if (process.env.UPDATE_GOLDEN) writeFileSync(GOLDEN, text);
    expect(text).toBe(readFileSync(GOLDEN, "utf8"));
  });

  it("ships every core migration, sorted, with its hash, and the highest as the schema version", async () => {
    const manifest = await fixtureManifest();
    const files = readdirSync(join(ROOT, "packages/db/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .sort();
    const expected = await Promise.all(
      files.map(async (name) => ({
        name,
        sha256: await sha256Hex(readFileSync(join(ROOT, "packages/db/migrations", name), "utf8")),
      })),
    );
    expect(manifest.migrations).toEqual(expected);
    expect(manifest.coreSchemaVersion).toBe(
      Math.max(...files.map((name) => Number.parseInt(name, 10))),
    );
  });

  it("never carries a resolved account value (placeholders only)", async () => {
    const manifest = await fixtureManifest();
    expect(() => assertUnresolved(manifest)).not.toThrow();
    const kinds = new Set<string>();
    for (const worker of manifest.workers) {
      for (const binding of worker.bindings) {
        for (const p of placeholdersIn(JSON.stringify(binding))) kinds.add(p.kind);
      }
    }
    expect([...kinds].sort()).toEqual(
      expect.arrayContaining([
        "ACCOUNT_ID",
        "D1_ID",
        "HOSTNAME",
        "KV_ID",
        "R2_NAME",
        "SECRET",
        "WORKER_NAME",
      ]),
    );
  });

  it("is generated from the wrangler configs: every binding there is in the manifest", async () => {
    const manifest = await fixtureManifest();
    for (const pkg of readDeployablePackages(ROOT)) {
      const worker = manifest.workers.find((w) => w.package === pkg.dir);
      expect(worker, pkg.dir).toBeDefined();
      const names = new Set(worker?.bindings.map((b) => b.name));
      const declared = [
        ...(pkg.config.d1_databases ?? []).map((b: { binding: string }) => b.binding),
        ...(pkg.config.r2_buckets ?? []).map((b: { binding: string }) => b.binding),
        ...(pkg.config.kv_namespaces ?? []).map((b: { binding: string }) => b.binding),
        ...(pkg.config.services ?? []).map((b: { binding: string }) => b.binding),
        ...(pkg.config.durable_objects?.bindings ?? []).map((b: { name: string }) => b.name),
        ...(pkg.config.workflows ?? []).map((b: { binding: string }) => b.binding),
        ...(pkg.config.queues?.producers ?? []).map((b: { binding: string }) => b.binding),
        ...(pkg.config.vectorize ?? []).map((b: { binding: string }) => b.binding),
        ...(pkg.config.ratelimits ?? []).map((b: { name: string }) => b.name),
        ...(pkg.config.worker_loaders ?? []).map((b: { binding: string }) => b.binding),
        ...Object.keys(pkg.config.vars ?? {}),
        ...(pkg.config.ai ? [pkg.config.ai.binding] : []),
      ];
      for (const name of declared) expect(names.has(name), `${pkg.dir} ${name}`).toBe(true);
    }
  });

  it("picks up a new binding kind with no change to the generator (a queue and an index)", async () => {
    const packages = readDeployablePackages(ROOT);
    const runner = packages.find((p) => p.role === "runner");
    if (!runner) throw new Error("no runner");
    runner.config = {
      ...runner.config,
      queues: {
        producers: [{ binding: "EVENTS", queue: "fixture-events" }],
        consumers: [{ queue: "fixture-events", max_batch_size: 10, max_batch_timeout: 5 }],
      },
      vectorize: [{ binding: "VECTORS", index_name: "fixture-vectors" }],
    };
    const builds: WorkerBuild[] = packages.map((pkg) => ({
      pkg,
      mainModule: "index.js",
      modules: [{ name: "index.js", type: "esm", sha256: "0".repeat(64), size: 1 }],
    }));
    const manifest = await generateManifest(
      {
        root: ROOT,
        product: PRODUCT,
        version: "1.0.0",
        commit: "c",
        repository: "r/r",
        wranglerVersion: "x",
      },
      builds,
      readMigrations(ROOT),
    );
    const entry = manifest.workers.find((w) => w.name === RUNNER);
    expect(entry?.bindings).toContainEqual({
      type: "queue",
      name: "EVENTS",
      queue_name: "$QUEUE_NAME(fixture-events)",
    });
    expect(entry?.queueConsumers).toEqual([
      {
        queue: "$QUEUE_NAME(fixture-events)",
        settings: { batch_size: 10, max_wait_time_ms: 5000 },
      },
    ]);
    expect(manifest.resources.map((r) => `${r.type}:${r.name}`)).toEqual(
      expect.arrayContaining(["queue:fixture-events", "vectorize:fixture-vectors"]),
    );
  });

  it("carries stage 7a's AI and Vectorize bindings from deploy-inputs.json, behind the ai feature", async () => {
    const manifest = await fixtureManifest();
    for (const name of [APP, RUNNER]) {
      const worker = manifest.workers.find((w) => w.name === name);
      expect(worker?.bindings, name).toContainEqual({ type: "ai", name: "AI", feature: "ai" });
      expect(worker?.bindings, name).toContainEqual({
        type: "vectorize",
        name: "VECTORIZE",
        index_name: `$VECTORIZE_NAME(${RECORDS})`,
        feature: "ai",
      });
      // AI Gateway URLs and Settings → AI need the account id; it is never baked in.
      expect(worker?.bindings, name).toContainEqual({
        type: "plain_text",
        name: "CLOUDFLARE_ACCOUNT_ID",
        text: "$ACCOUNT_ID",
      });
    }
    expect(manifest.resources.find((r) => r.name === RECORDS)).toMatchObject({
      type: "vectorize",
      feature: "ai",
      optional: false,
      usedBy: [APP, RUNNER],
      config: {
        dimensions: 384,
        metric: "cosine",
        metadataIndexes: [{ propertyName: "object", indexType: "string" }],
      },
    });
    expect(manifest.inputs.find((i) => i.name === "AI_GATEWAY_ID")?.workers).toEqual([APP, RUNNER]);
    const app = manifest.workers.find((w) => w.name === APP);
    expect(app?.secrets.map((s) => s.name)).toEqual(
      expect.arrayContaining(["AI_GATEWAY_TOKEN", "CLOUDFLARE_API_TOKEN"]),
    );
  });

  it("fails on a feature binding kind it does not understand", async () => {
    const packages = readDeployablePackages(ROOT);
    const app = packages.find((p) => p.role === "app");
    if (!app) throw new Error("no app");
    app.features = { ai: { ...app.features.ai, browser: { binding: "BROWSER" } } };
    const builds: WorkerBuild[] = packages.map((pkg) => ({
      pkg,
      mainModule: "index.js",
      modules: [{ name: "index.js", type: "esm", sha256: "0".repeat(64), size: 1 }],
    }));
    await expect(
      generateManifest(
        {
          root: ROOT,
          product: PRODUCT,
          version: "1.0.0",
          commit: "c",
          repository: "r/r",
          wranglerVersion: "x",
        },
        builds,
        readMigrations(ROOT),
      ),
    ).rejects.toThrow(/feature ai has key\(s\).*browser/);
  });

  it("fails on a wrangler key it does not understand", async () => {
    const packages = readDeployablePackages(ROOT);
    const app = packages.find((p) => p.role === "app");
    if (!app) throw new Error("no app");
    app.config = { ...app.config, hyperdrive: [{ binding: "HD", id: "x" }] };
    await expect(
      generateManifest(
        {
          root: ROOT,
          product: PRODUCT,
          version: "1.0.0",
          commit: "c",
          repository: "r/r",
          wranglerVersion: "x",
        },
        packages.map((pkg) => ({ pkg, mainModule: "index.js", modules: [] })),
        readMigrations(ROOT),
      ),
    ).rejects.toThrow(/hyperdrive/);
  });

  it("deploys the runner before the app, and gatekeepers are optional", async () => {
    const manifest = await fixtureManifest();
    const order = deployOrder(manifest.workers).map((w) => w.name);
    expect(order.indexOf(RUNNER)).toBeLessThan(order.indexOf(APP));
    // Optional: gatekeepers, and the fleet Workers only a host of many clients deploys (stage 66
    // step 7, ADR 0618).
    expect(
      manifest.workers
        .filter((w) => w.optional)
        .every((w) => w.role === "gatekeeper" || w.role === "fleet"),
    ).toBe(true);
  });

  it("carries the AI Gateway set-up from deploy-inputs.json (ADR 0180)", async () => {
    const manifest = await fixtureManifest();
    expect(manifest.aiGateway?.settings).toMatchObject({ collect_logs: true });
    // One custom provider ships, the judge's (ADR 0230); DeepSeek is built in to AI Gateway
    // (ADR 0192). It is inert in an account with no TypeSafe key.
    expect(manifest.aiGateway?.customProviders).toEqual([
      expect.objectContaining({ slug: "typesafe", baseUrl: "https://api.typesafe.ai" }),
    ]);
    // Per-deployment AI vars the installer sets (create-composable-os --model-roles,
    // --provider-key; typesafe=… sets JUDGE_BYOK), and the judge's placement switches.
    for (const name of ["AI_MODEL_ROLES", "AI_GATEWAY_BYOK", "JUDGE_BYOK", "JUDGE_PLACEMENTS"]) {
      expect(manifest.inputs.find((i) => i.name === name)).toMatchObject({
        kind: "var",
        workers: [APP, RUNNER],
        default: "",
      });
    }
    const app = manifest.workers.find((w) => w.role === "app");
    expect(app?.secrets.find((s) => s.name === "AI_GATEWAY_TOKEN")?.source).toBe("installer");
  });

  it("carries COS_SUPPORT_PUBLIC_KEY as an empty app Worker var (hosted support access, ADR 0212)", async () => {
    const manifest = await fixtureManifest();
    expect(manifest.inputs.find((i) => i.name === "COS_SUPPORT_PUBLIC_KEY")).toMatchObject({
      kind: "var",
      workers: [APP],
      default: "",
    });
  });

  it("refuses a bad AI Gateway set-up", () => {
    const provider = {
      slug: "example-llm",
      name: "Example LLM",
      baseUrl: "https://llm.example.com",
    };
    expect(() => checkAiGateway("apps/app", { customProviders: [provider] })).not.toThrow();
    expect(() =>
      checkAiGateway("apps/app", { customProviders: [{ ...provider, baseUrl: "http://x" }] }),
    ).toThrow(/https/);
    expect(() =>
      checkAiGateway("apps/app", {
        customProviders: [{ ...provider, slug: "custom-example-llm" }],
      }),
    ).toThrow(/bad slug/);
    expect(() => checkAiGateway("apps/app", { customProviders: [provider, provider] })).toThrow(
      /twice/,
    );
    expect(() => checkAiGateway("apps/app", { settings: { authentication: false } })).toThrow(
      /always on/,
    );
    expect(() => checkAiGateway("apps/app", { other: 1 })).toThrow(/unknown key/);
  });

  it("parses JSONC with comments and trailing commas but leaves strings alone", () => {
    expect(parseJsonc('{ "a": "// not a comment", /* c */ "b": [1, 2,], }')).toEqual({
      a: "// not a comment",
      b: [1, 2],
    });
  });
});
