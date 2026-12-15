#!/usr/bin/env node
// Builds a release (ADR 0053, ADR 0160): every Worker bundled exactly as `wrangler deploy` would
// upload it (`wrangler deploy --dry-run --outdir`, the repository's pinned wrangler), the Postgres
// files, the client kit and the manifest, packed into one deterministic tar.gz. The app and the
// runner are not among its Workers since stage 68 (ADR 1310): they run on Node, and stage 70
// builds and deploys them on AWS.
//
//   <out>/<prefix>-<version>.tar.gz          the bundle (manifest.json, modules/, assets/, migrations/)
//   <out>/<prefix>-<version>.manifest.json   the manifest alone, for preflight without the bundle
//   <out>/deployment-contract.schema.json    the deployment contract's JSON Schema (stage 70)
//
// The bundle also carries, for a fleet on AWS (stage 70 step 2, deployables.ts): the host image's
// record (--image-file, written by build-image.ts after it pushed the image; the manifest's
// `image`), the sandbox function's package (`sandbox/sandbox.zip`, the manifest's `sandbox`) and
// the lowest deployment contract the release runs on (the manifest's `contract`).
//   <out>/SHA256SUMS                         sha256 of the three
//
// <prefix> comes from the product (releaseFilePrefix in packages/product).
//
// Two builds of the same commit produce the same bytes (reproducibility is checked in CI by
// building twice). Nothing about the output depends on time, the machine or build order.
//
// Usage: node scripts/release/build-release.ts --version 1.2.3 [--host crm] [--out release-out]
//          [--repository owner/repo] [--skip-build]
//          [--image-file <image.json> [--image-host <id>]] [--sandbox-package <zip>]
//          [--checks-file <checks.json>]
//        node scripts/release/build-release.ts --version 1.2.3 --hosts all [--out release-out]
//
// --checks-file: the checks image's record (stage 69 step 8), which release.yml's checks-image job
// wrote after it pushed the image (apps/checks/scripts/build-image.mjs --record): the manifest's
// `checks`, which a fleet's deploy copies into its ECR repository and points its checks function at.
// Without it the release names none, and a fleet's checks function is left as it is.
//
// --commit and --platform-version (stage 92 Part C, what `cos release build` gives in a product
// repository): the commit the manifest names (the product repository's) and the platform version
// its host is built from. The manifest's `platform` names that version and this checkout's commit;
// without them, the release names itself (its version and commit, GITHUB_SHA else git's HEAD).
//
// --host is a product id (hosts/<id>/host.ts) or the path of a product.ts; the default is
// the repository's default product. The Workers, their resources, the release files and the
// strings the UI shows are named from it, and nothing else about the build changes.
//
// --hosts all (what a tag's release builds) builds every product in hosts/index.ts, each
// into a folder of its own exactly as --host would, then merges them into <out> with one
// SHA256SUMS listing every file (merge.ts). The default product is built as it is with neither
// flag (no COS_HOST set), so its bundle is the same bytes either way.
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { BUILD_HOST, hosts } from "@composable-os/hosts";
import {
  chosenCatalogueFile,
  chosenHost,
  defaultProductProblem,
  HOST_ENV,
  hostFile,
  loadCatalogue,
  loadHost,
  PRODUCTS_ENV,
} from "@composable-os/product/node";
import { repositoryPackIds } from "@composable-os/product/packs";
import { type KitCatalog, kitProducts, type Product } from "@composable-os/products";
import {
  assertUnresolved,
  clientKitEntry,
  DEPLOYMENT_CONTRACT_SCHEMA_FILE,
  deploymentContractSchemaText,
  formatSums,
  isVersion,
  type ManifestModule,
  normaliseGzipHeader,
  postgresEntry,
  RELEASE_CONTRACT,
  releaseAssetNames,
  sandboxEntry,
  sandboxPath,
  sha256Hex,
  stableStringify,
  writeTar,
} from "@composable-os/release";
import { collectClientKit } from "./client-kit.ts";
import { findSandboxPackage, readChecksRecord, readImageRecord } from "./deployables.ts";
import {
  generateManifest,
  readDeployablePackages,
  readPostgresFiles,
  type WorkerBuild,
} from "./manifest-lib.ts";
import { mergeReleaseParts } from "./merge.ts";
import { MODULE_TYPES, moduleImportProblems } from "./module-imports.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

const posix = (path: string) => path.split(sep).join("/");

/** Reads a `wrangler deploy --dry-run --outdir` directory into modules (source maps dropped). */
async function collectModules(outDir: string) {
  const modules: (ManifestModule & { bytes: Uint8Array })[] = [];
  for (const file of walk(outDir)) {
    const name = posix(relative(outDir, file));
    if (name.endsWith(".map") || name === "README.md") continue;
    const type = MODULE_TYPES[extname(name)];
    if (!type) throw new Error(`unrecognised module in ${outDir}: ${name}`);
    const bytes = new Uint8Array(readFileSync(file));
    modules.push({ name, type, sha256: await sha256Hex(bytes), size: bytes.length, bytes });
  }
  const main =
    modules.find((m) => m.name === "index.js") ??
    modules.find((m) => m.type === "esm" && !m.name.includes("/"));
  if (!main) throw new Error(`no entry module in ${outDir}`);
  // Every relative import must name a module this Worker uploads, as Cloudflare resolves it.
  const problems = await moduleImportProblems(modules);
  if (problems.length)
    throw new Error(`unresolved module imports in ${outDir}:\n- ${problems.join("\n- ")}`);
  return { mainModule: main.name, modules };
}

function run(cwd: string, command: string, args: string[], env: Record<string, string> = {}) {
  console.log(`$ (${relative(ROOT, cwd) || "."}) ${command} ${args.join(" ")}`);
  execFileSync(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, CI: "true", ...env },
  });
}

/** The commit checked out at `dir`, or null when it is not a git checkout. */
function gitHead(dir: string): string | null {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

/** Flags renamed by stage 81 step 1 (ADR 1002), still read for one release, with a warning. */
const RENAMED_FLAGS: Readonly<Record<string, string>> = { product: "host", products: "hosts" };

export function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i] as string;
    if (!flag.startsWith("--")) throw new Error(`unexpected argument ${flag}`);
    const given = flag.slice(2);
    const renamed = RENAMED_FLAGS[given];
    if (renamed) {
      console.warn(
        `--${given} is now --${renamed}: --${given} is still read for this release only.`,
      );
    }
    const key = renamed ?? given;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) args[key] = true;
    else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

/**
 * The hosts `--hosts` names, in order, each as `--host` would take it: `all` is every
 * product in hosts/index.ts. The default product is given as undefined, so it is built exactly
 * as a build with neither flag builds it (no COS_HOST set).
 */
export function productsToBuild(value: string): (string | undefined)[] {
  const ids = value === "all" ? Object.keys(hosts) : value.split(",").map((id) => id.trim());
  if (!ids.length || ids.some((id) => !id)) throw new Error("--hosts names no product");
  if (new Set(ids).size !== ids.length) throw new Error("--hosts names a product twice");
  for (const id of ids) {
    if (!hosts[id]) {
      throw new Error(`--hosts: no product ${id} (${Object.keys(hosts).join(", ")})`);
    }
  }
  return ids.map((id) => (id === BUILD_HOST ? undefined : id));
}

/** The hosts a `--hosts` build makes (`productsToBuild`), after refusing what cannot go with it. */
export function productsOfArgs(
  args: Record<string, string | boolean>,
  env: Record<string, string | undefined>,
): (string | undefined)[] {
  if (typeof args.hosts !== "string") throw new Error("--hosts needs a value (all)");
  // Each product is built with its own COS_HOST: without a build, every product's bundle
  // would be made from whatever the last build left in dist/ (review of #553).
  if (args["skip-build"]) throw new Error("--hosts builds every product: not with --skip-build");
  if (args.host !== undefined || chosenHost(env)) {
    throw new Error(`--hosts builds each product itself: give neither --host nor ${HOST_ENV}`);
  }
  return productsToBuild(args.hosts);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const version = String(args.version ?? process.env.RELEASE_VERSION ?? "0.0.0-beta.0").replace(
    /^v/,
    "",
  );
  if (!isVersion(version))
    throw new Error(`--version must be X.Y.Z or X.Y.Z-beta.N, got ${version}`);
  const out = resolve(String(args.out ?? "release-out"));
  if (args.hosts !== undefined) {
    const ids = productsOfArgs(args, process.env);
    const partsDir = mkdtempSync(join(tmpdir(), "cos-release-parts-"));
    try {
      const parts = [];
      for (const id of ids) {
        const product = await loadHost(id ?? BUILD_HOST);
        const dir = join(partsDir, product.id);
        await buildOne(args, version, dir, id);
        parts.push({ product: product.id, dir });
      }
      const sums = await mergeReleaseParts(parts, version, out);
      console.log(
        `\n${parts.map((p) => p.product).join(", ")} ${version} -> ${relative(process.cwd(), out)}\n${sums}`,
      );
    } finally {
      rmSync(partsDir, { recursive: true, force: true });
    }
    return;
  }
  const chosen = typeof args.host === "string" ? args.host : chosenHost();
  await buildOne(args, version, out, chosen || undefined);
}

/**
 * The kit's catalog.json (stage 92 Part B): every carried pack's facts and core's, read where the
 * product check reads them (products/test/kit-catalog.test.ts, under vitest, since the packs and
 * core's registry are TypeScript a plain Node import does not load whole), written to a file.
 */
function kitCatalogOf(): KitCatalog {
  const dir = mkdtempSync(join(tmpdir(), "cos-catalog-"));
  try {
    const file = join(dir, "catalog.json");
    // Read with the platform's own host and catalogue, whatever the build is for: what a product
    // may name is every carried pack and core, and the test checks the platform's fixture with it.
    run(join(ROOT, "products"), "pnpm", ["exec", "vitest", "run", "test/kit-catalog.test.ts"], {
      [HOST_ENV]: "",
      [PRODUCTS_ENV]: "",
      COS_CATALOG_JSON: file,
    });
    return JSON.parse(readFileSync(file, "utf8")) as KitCatalog;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Builds one product's release into `out`: `chosen` as --host takes it, else the default. */
async function buildOne(
  args: Record<string, string | boolean>,
  version: string,
  out: string,
  chosen: string | undefined,
) {
  const product = await loadHost(chosen || BUILD_HOST);
  // The catalogue the host is built with (stage 92 Part A): COS_PRODUCTS, else the platform's own.
  // A host whose default product is not in it is refused before anything is built.
  const catalogue = await loadCatalogue();
  const refused = defaultProductProblem(product, catalogue);
  if (refused) throw new Error(refused);
  const products = chosenCatalogueFile();
  // Every build step below bundles the chosen host's definition and the chosen catalogue
  // (packages/product/src/node.ts), each given as an absolute file.
  const productEnv: Record<string, string> = {
    ...(chosen ? { [HOST_ENV]: hostFile(chosen) } : {}),
    ...(products ? { [PRODUCTS_ENV]: products } : {}),
  };
  const repository = String(
    args.repository ?? process.env.GITHUB_REPOSITORY ?? product.updateRepository,
  );
  // This checkout's commit: the platform's. A product repository's build names its own commit as
  // the release's (--commit); the platform's release is its own commit.
  const platformCommit =
    gitHead(ROOT) ??
    process.env.GITHUB_SHA ??
    (() => {
      throw new Error("the platform's commit is unknown: build from a git checkout");
    })();
  const commit =
    typeof args.commit === "string" ? args.commit : (process.env.GITHUB_SHA ?? platformCommit);
  // The pinned wrangler, as the runner has it: no package has a released Worker since stage 73
  // step 9 (decision 29), and stage 97 step 4 deletes this tooling.
  const wranglerVersion = JSON.parse(
    readFileSync(join(ROOT, "apps/runner/node_modules/wrangler/package.json"), "utf8"),
  ).version as string;

  // 1. Build every package (turbo): each released Worker writes its dry-run bundle to dist/.
  // CORE_SCHEMA_VERSION is written from the migration files first, whatever turbo's cache holds.
  if (!args["skip-build"]) {
    run(ROOT, "node", ["packages/db/scripts/schema-version.mjs"]);
    run(ROOT, "pnpm", ["build"], productEnv);
  }

  const packages = readDeployablePackages(ROOT);
  const builds: WorkerBuild[] = [];
  const moduleBlobs = new Map<string, Uint8Array>();
  // Static assets: none since stage 68 (cos-app's were the only ones), kept as the bundle's format.
  const assetBlobs = new Map<string, Uint8Array>();
  for (const pkg of packages) {
    const { mainModule, modules } = await collectModules(join(ROOT, pkg.dir, "dist"));
    for (const m of modules) moduleBlobs.set(m.sha256, m.bytes);
    builds.push({ pkg, mainModule, modules: modules.map(({ bytes: _bytes, ...m }) => m) });
  }

  const manifest = await generateManifest(
    {
      root: ROOT,
      product,
      version,
      commit,
      repository,
      wranglerVersion,
    },
    builds,
  );
  assertUnresolved(manifest);
  // The client kit (stage 24): template, skills, blocks and the API contract. Its packs.json is
  // every pack the release carries, as the runner's bundle does (ADR 0420 as amended).
  // Its products.json is the catalogue's products, whole, and its catalog.json what a product may
  // name (stage 92 Part B), so the CLI and a product repository read products from the release.
  const kit = collectClientKit(ROOT, repositoryPackIds(ROOT), {
    // The catalogue is loaded by plain import: its `products` are the build's `Product`s.
    products: kitProducts(catalogue.products as Readonly<Record<string, Product>>),
    catalog: kitCatalogOf(),
  });
  manifest.client = await clientKitEntry(kit);
  // The Postgres baseline, registry and migrations (stage 67 step 12): what `cos install` on
  // Postgres makes a deployment's database from.
  const postgres = readPostgresFiles(ROOT);
  manifest.postgres = await postgresEntry(postgres);
  // The platform the host is built from (stage 92 Part C): this checkout's commit, at the version
  // a product repository pins, else the release's own.
  manifest.platform = {
    version: typeof args["platform-version"] === "string" ? args["platform-version"] : version,
    commit: platformCommit,
  };
  // The host it is built for, as data (stage 92 Part B): a CLI that does not carry it reads it here.
  manifest.host = JSON.parse(JSON.stringify(product)) as Record<string, unknown>;
  // What a fleet on AWS deploys (stage 70 step 2): the lowest contract this release's cos reads,
  // the image pushed before this build, and the sandbox function's package.
  manifest.contract = RELEASE_CONTRACT;
  // With --hosts all, the image is one host's (--image-host, release.yml's fixture host).
  const imageHost = typeof args["image-host"] === "string" ? args["image-host"] : null;
  if (typeof args["image-file"] === "string" && (!imageHost || imageHost === product.id)) {
    manifest.image = readImageRecord(args["image-file"]);
  }
  // The checks image (stage 69 step 8): the platform's own, the same for every host's release.
  if (typeof args["checks-file"] === "string") {
    manifest.checks = readChecksRecord(args["checks-file"]);
  }
  const sandbox = findSandboxPackage(
    ROOT,
    typeof args["sandbox-package"] === "string" ? args["sandbox-package"] : undefined,
  );
  if (sandbox) {
    manifest.sandbox = await sandboxEntry(sandbox.file, sandbox.bytes);
    console.log(`sandbox package: ${sandbox.from} (${sandbox.bytes.length} bytes)`);
  } else {
    console.log("sandbox package: none declared (stage 69 builds it); the release carries none");
  }

  const manifestText = `${stableStringify(manifest)}\n`;
  const enc = new TextEncoder();
  const entries: { path: string; bytes: Uint8Array }[] = [
    { path: "manifest.json", bytes: enc.encode(manifestText) },
  ];
  for (const [sha, bytes] of moduleBlobs) entries.push({ path: `modules/${sha}`, bytes });
  for (const [hash, bytes] of assetBlobs) entries.push({ path: `assets/${hash}`, bytes });
  for (const [path, bytes] of kit) entries.push({ path: `client/${path}`, bytes });
  for (const [name, sql] of postgres) {
    entries.push({ path: `postgres/${name}`, bytes: enc.encode(sql) });
  }
  if (sandbox && manifest.sandbox) {
    entries.push({ path: sandboxPath(manifest.sandbox), bytes: sandbox.bytes });
  }
  // node:zlib at a fixed level; the header's time and OS bytes are pinned.
  const bundle = normaliseGzipHeader(new Uint8Array(gzipSync(writeTar(entries), { level: 9 })));

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const names = releaseAssetNames(product.id, version);
  writeFileSync(join(out, names.bundle), bundle);
  writeFileSync(join(out, names.manifest), manifestText);
  // The deployment contract's schema (stage 70 step 3): what the infrastructure's tests check the
  // parameter `/<name>/deployment` against, published with the release whose `cos` reads it.
  const contractSchema = deploymentContractSchemaText();
  writeFileSync(join(out, DEPLOYMENT_CONTRACT_SCHEMA_FILE), contractSchema);
  const sums = formatSums(
    new Map([
      [names.bundle, await sha256Hex(bundle)],
      [names.manifest, await sha256Hex(manifestText)],
      [DEPLOYMENT_CONTRACT_SCHEMA_FILE, await sha256Hex(contractSchema)],
    ]),
  );
  writeFileSync(join(out, names.sums), sums);
  console.log(
    `\n${product.label} ${version}: ${manifest.workers.length} Workers, ${moduleBlobs.size} modules, ` +
      `${assetBlobs.size} assets, ${postgres.size} Postgres files -> ${relative(process.cwd(), out)}\n${sums}`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(`release build failed: ${(error as Error).message}`);
    process.exitCode = 1;
  });
}
