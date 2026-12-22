// Golden test for the release manifest (AC1), run against the repository's REAL wrangler.jsonc
// files, package.json binding docs, deploy-inputs.json files and migrations, with one fixture
// module per Worker standing in for real builds. So changing any Worker's config (a new binding, a
// new secret) fails this test until the golden file is regenerated, which forces a look at how the
// change reaches installed deployments.
//
// The app and the runner are not in it since stage 68 (ADR 1310): they run on Node and stage 70
// deploys them on AWS. No package has a released Worker since stage 73 step 9 deleted the unused
// gatekeepers (decision 29), so the Workers come from a fixture package (testdata/fixture-root)
// until stage 97 step 4 deletes this tooling; the rest (Postgres files, contract) is the repo's.
//
// coreSchemaVersion is left out of the golden (it holds a placeholder for it) and checked against
// the Postgres baseline instead, so adding a migration is only adding its file: parallel PRs that
// each add one do not all edit the golden (CONTRIBUTING.md, Working in parallel).
//
// Regenerate: UPDATE_GOLDEN=1 pnpm --filter @composable-os/release-scripts test
import { readFileSync, writeFileSync } from "node:fs";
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
import {
  checkAiGateway,
  generateManifest,
  parseJsonc,
  readDeployablePackages,
  type WorkerBuild,
} from "../manifest-lib.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..", "..");
const GOLDEN = join(HERE, "testdata", "golden-manifest.json");

// The fixture host, the build's own (stage 92 Part D).
const PRODUCT = hosts[BUILD_HOST] as HostDefinition;
// Where the fixture Worker package lives, laid out as a repository's apps/ and packages/ are.
const FIXTURE_ROOT = join(HERE, "testdata", "fixture-root");
// The Worker the generator tests change: the fixture gatekeeper.
const OPERATOR_DIR = "packages/gatekeeper-fixture";
const OPERATOR = `${PRODUCT.names.resourcePrefix}gatekeeper-fixture`;
const DEMO = join(HERE, "testdata", "products", "demo", "product.ts");

async function fixtureManifest(version = "1.0.0", product = PRODUCT): Promise<ReleaseManifest> {
  const packages = readDeployablePackages(FIXTURE_ROOT);
  const builds: WorkerBuild[] = [];
  for (const pkg of packages) {
    const body = `// fixture module for ${pkg.dir}\nexport default {};\n`;
    builds.push({
      pkg,
      mainModule: "index.js",
      modules: [
        { name: "index.js", type: "esm", sha256: await sha256Hex(body), size: body.length },
      ],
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
  );
}

describe("release manifest", () => {
  it("names every Worker and resource from the product definition", async () => {
    const demo = await loadHost(DEMO);
    const manifest = await fixtureManifest("1.0.0", demo);
    expect(manifest.product).toBe("demo");
    expect(manifest.productLabel).toBe("Demo");
    const names = manifest.workers.map((w) => w.name);
    expect(names).toContain("demo-gatekeeper-fixture");
    expect(names).not.toContain("demo-checks");
    expect(names.filter((n) => !n.startsWith("demo-"))).toEqual([]);
    expect(names.filter((n) => n.startsWith("demo-gatekeeper-")).length).toBeGreaterThan(0);
    // No app or runner Worker: they run on Node since stage 68.
    expect(names).not.toContain("demo-app");
    expect(names).not.toContain("demo-runner");
    expect(manifest.workers.filter((w) => w.role === "app" || w.role === "runner")).toEqual([]);
    // Nothing in the manifest still carries the default product's names.
    const text = stableStringify(manifest);
    for (const name of [PRODUCT.names.app, PRODUCT.names.runner, PRODUCT.names.resourcePrefix]) {
      expect(text).not.toContain(`"${name}`);
      expect(text).not.toContain(`(${name}`);
    }
  });

  it("matches the golden file (all but the migrations)", async () => {
    const manifest = await fixtureManifest();
    const text = `${stableStringify({
      ...manifest,
      coreSchemaVersion: "<from packages/db/postgres>",
    })}\n`;
    if (process.env.UPDATE_GOLDEN) writeFileSync(GOLDEN, text);
    expect(text).toBe(readFileSync(GOLDEN, "utf8"));
  });

  it("ships no SQLite migration, and the Postgres files' schema version (stage 67 step 14)", async () => {
    const manifest = await fixtureManifest();
    expect(manifest.migrations).toEqual([]);
    const { postgresSchemaVersion } = (await import(
      join(ROOT, "packages/db/scripts/schema-version.mjs")
    )) as { postgresSchemaVersion: () => number };
    expect(manifest.coreSchemaVersion).toBe(postgresSchemaVersion());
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
    // The gatekeepers' BASE_URL and secrets. No ACCOUNT_ID, R2_NAME, KV_ID or WORKER_NAME since
    // stage 68: the app's and the runner's bindings were the ones that named them.
    expect([...kinds].sort()).toEqual(expect.arrayContaining(["HOSTNAME", "SECRET"]));
  });

  it("is generated from the wrangler configs: every binding there is in the manifest", async () => {
    const manifest = await fixtureManifest();
    for (const pkg of readDeployablePackages(FIXTURE_ROOT)) {
      const worker = manifest.workers.find((w) => w.package === pkg.dir);
      expect(worker, pkg.dir).toBeDefined();
      const names = new Set(worker?.bindings.map((b) => b.name));
      const declared = [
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
    const packages = readDeployablePackages(FIXTURE_ROOT);
    const operator = packages.find((p) => p.dir === OPERATOR_DIR);
    if (!operator) throw new Error("no operator");
    operator.config = {
      ...operator.config,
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
    );
    const entry = manifest.workers.find((w) => w.name === OPERATOR);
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

  it("carries a feature's bindings from deploy-inputs.json, tagged with the feature", async () => {
    // No released Worker declares one since stage 68 (the app's and the runner's Workers AI and
    // Vectorize, stage 7a): the fixture's stands in, as a Worker's deploy-inputs.json would give it.
    const packages = readDeployablePackages(FIXTURE_ROOT);
    const operator = packages.find((p) => p.dir === OPERATOR_DIR);
    if (!operator) throw new Error("no operator");
    operator.features = {
      ai: {
        ai: { binding: "AI" },
        vectorize: [{ binding: "VECTORIZE", index_name: "fixture-vectors" }],
      },
    };
    operator.vectorize = { "fixture-vectors": { dimensions: 384, metric: "cosine" } };
    const manifest = await generateManifest(
      {
        root: ROOT,
        product: PRODUCT,
        version: "1.0.0",
        commit: "c",
        repository: "r/r",
        wranglerVersion: "x",
      },
      packages.map((pkg) => ({ pkg, mainModule: "index.js", modules: [] })),
    );
    const worker = manifest.workers.find((w) => w.name === OPERATOR);
    expect(worker?.bindings).toContainEqual({ type: "ai", name: "AI", feature: "ai" });
    expect(worker?.bindings).toContainEqual({
      type: "vectorize",
      name: "VECTORIZE",
      index_name: "$VECTORIZE_NAME(fixture-vectors)",
      feature: "ai",
    });
    expect(manifest.resources.find((r) => r.name === "fixture-vectors")).toMatchObject({
      type: "vectorize",
      feature: "ai",
      usedBy: [OPERATOR],
      config: { dimensions: 384, metric: "cosine" },
    });
  });

  it("fails on a feature binding kind it does not understand", async () => {
    const packages = readDeployablePackages(FIXTURE_ROOT);
    const operator = packages.find((p) => p.dir === OPERATOR_DIR);
    if (!operator) throw new Error("no operator");
    operator.features = { ai: { ai: { binding: "AI" }, browser: { binding: "BROWSER" } } };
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
      ),
    ).rejects.toThrow(/feature ai has key\(s\).*browser/);
  });

  it("fails on a wrangler key it does not understand", async () => {
    const packages = readDeployablePackages(FIXTURE_ROOT);
    const operator = packages.find((p) => p.dir === OPERATOR_DIR);
    if (!operator) throw new Error("no operator");
    operator.config = { ...operator.config, hyperdrive: [{ binding: "HD", id: "x" }] };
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
      ),
    ).rejects.toThrow(/hyperdrive/);
  });

  it("deploys every Worker, each optional: a gatekeeper or a fleet Worker", async () => {
    const manifest = await fixtureManifest();
    expect(
      deployOrder(manifest.workers)
        .map((w) => w.name)
        .sort(),
    ).toEqual(manifest.workers.map((w) => w.name).sort());
    // Optional: gatekeepers, and the fleet Workers only a host of many clients deploys (stage 66
    // step 7, ADR 0618). With no app or runner (stage 68), that is every Worker.
    for (const w of manifest.workers) {
      expect(w.optional, w.name).toBe(true);
      expect(["gatekeeper", "fleet"], w.name).toContain(w.role);
    }
  });

  it("carries no AI Gateway set-up and asks for no var: both were the app's and the runner's", async () => {
    const manifest = await fixtureManifest();
    expect(manifest.aiGateway).toBeUndefined();
    expect(manifest.inputs.map((i) => i.name)).toEqual(["HOSTNAME"]);
  });

  it("carries the AI Gateway set-up a Worker's deploy-inputs.json gives (ADR 0180)", async () => {
    const packages = readDeployablePackages(FIXTURE_ROOT);
    const operator = packages.find((p) => p.dir === OPERATOR_DIR);
    if (!operator) throw new Error("no operator");
    operator.aiGateway = checkAiGateway(OPERATOR_DIR, {
      settings: { collect_logs: true },
      customProviders: [{ slug: "typesafe", name: "TypeSafe", baseUrl: "https://api.typesafe.ai" }],
    });
    const manifest = await generateManifest(
      {
        root: ROOT,
        product: PRODUCT,
        version: "1.0.0",
        commit: "c",
        repository: "r/r",
        wranglerVersion: "x",
      },
      packages.map((pkg) => ({ pkg, mainModule: "index.js", modules: [] })),
    );
    expect(manifest.aiGateway?.settings).toMatchObject({ collect_logs: true });
    expect(manifest.aiGateway?.customProviders).toEqual([
      expect.objectContaining({ slug: "typesafe", baseUrl: "https://api.typesafe.ai" }),
    ]);
  });

  it("refuses a bad AI Gateway set-up", () => {
    const provider = {
      slug: "example-llm",
      name: "Example LLM",
      baseUrl: "https://llm.example.com",
    };
    expect(() => checkAiGateway(OPERATOR_DIR, { customProviders: [provider] })).not.toThrow();
    expect(() =>
      checkAiGateway(OPERATOR_DIR, { customProviders: [{ ...provider, baseUrl: "http://x" }] }),
    ).toThrow(/https/);
    expect(() =>
      checkAiGateway(OPERATOR_DIR, {
        customProviders: [{ ...provider, slug: "custom-example-llm" }],
      }),
    ).toThrow(/bad slug/);
    expect(() => checkAiGateway(OPERATOR_DIR, { customProviders: [provider, provider] })).toThrow(
      /twice/,
    );
    expect(() => checkAiGateway(OPERATOR_DIR, { settings: { authentication: false } })).toThrow(
      /always on/,
    );
    expect(() => checkAiGateway(OPERATOR_DIR, { other: 1 })).toThrow(/unknown key/);
  });

  it("parses JSONC with comments and trailing commas but leaves strings alone", () => {
    expect(parseJsonc('{ "a": "// not a comment", /* c */ "b": [1, 2,], }')).toEqual({
      a: "// not a comment",
      b: [1, 2],
    });
  });
});
