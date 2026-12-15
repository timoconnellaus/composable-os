// A product repository's commands (stage 92 Part C, ADR 1180): a repository of a group of products
// deployed together, built like a client repository, that checks and tests its products and
// builds its own host's release from the platform's source at the version it pins.
//
//   cos product check     each product against the pinned release's catalog.json (what a product
//                         may name), products/released.json, its demo's setup keys and its
//                         scenarios: the platform's npm packages and its release only
//   cos product test      the platform's source at the commit the pinned release names, checked
//                         and cached by commit; the runner's products suite run there on this
//                         repository's products (their product tests and scenarios, in workerd)
//   cos release build     the same source; build-release.ts for this repository's one host, with
//                         its catalogue, twice, hashes compared; the manifest names the platform.
//                         With --image ghcr.io/<owner>/<name>, the host image first (build-image.ts,
//                         stage 70 step 2), named in both builds' manifests; pushed only with
//                         --push-image (the repository's release workflow, with its GHCR token)
//
// The repository:
//
//   platform.json           { "version": "0.2.0" }: the platform its host is built from (and, for a
//                           fork, "repository"; "release", the platform host whose kit is read)
//   hosts/<id>/host.ts      its host
//   products/catalogue.ts   export const products = { ... }; export const demos = { ... }
//   products/<id>/          product.ts, setup.ts, demo/, scenarios/
//   products/released.json  its products' history
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type DemoDataset, demoSetupKeys } from "@composable-os/demo-data";
import {
  catalogFromKit,
  catalogueProblems,
  checkHistory,
  checkProduct,
  type KitCatalog,
  type Product,
  type Released,
} from "@composable-os/products";
import { fetchVerifiedManifest, isVersion, parseSums } from "@composable-os/release";
import { CliError, type Deps, type Flags, releaseSource, str } from "./main.ts";

/** The platform's repository: where a product repository's pinned version is released. */
export const PLATFORM_REPOSITORY = "timoconnellaus/composable-os";

/**
 * The platform's own host (stage 92 Part D): every platform release from stage 92 step 3 carries
 * its bundle, whose manifest names the commit and whose kit carries catalog.json.
 */
export const PLATFORM_RELEASE = "fixture";

export const PLATFORM_FILE = "platform.json";
export const CATALOGUE_FILE = join("products", "catalogue.ts");
export const RELEASED_FILE = join("products", "released.json");

/** What `platform.json` pins. */
export interface PlatformPin {
  version: string;
  repository: string;
  release: string;
}

/** A command a product repository's commands run (tests pass their own). */
export type Exec = (
  command: string,
  args: string[],
  options: { cwd: string; env?: Record<string, string> },
) => void;

const realExec: Exec = (command, args, { cwd, env }) => {
  execFileSync(command, args, { cwd, stdio: "inherit", env: { ...process.env, ...env } });
};

/** The repository's root: `--dir`, else the working directory. */
export function repositoryRoot(flags: Flags): string {
  return resolve(str(flags, "dir") ?? process.cwd());
}

/** `platform.json`, read and checked. */
export function readPlatformPin(root: string): PlatformPin {
  const file = join(root, PLATFORM_FILE);
  if (!existsSync(file)) {
    throw new CliError(
      `No ${PLATFORM_FILE} here (${root}): a product repository pins its platform version there, { "version": "x.y.z" }.`,
    );
  }
  let raw: Partial<PlatformPin>;
  try {
    raw = JSON.parse(readFileSync(file, "utf8")) as Partial<PlatformPin>;
  } catch (error) {
    throw new CliError(`${PLATFORM_FILE}: ${(error as Error).message}`);
  }
  if (typeof raw.version !== "string" || !isVersion(raw.version)) {
    throw new CliError(`${PLATFORM_FILE}: "version" must be x.y.z or x.y.z-beta.n`);
  }
  return {
    version: raw.version,
    repository: typeof raw.repository === "string" ? raw.repository : PLATFORM_REPOSITORY,
    release: typeof raw.release === "string" ? raw.release : PLATFORM_RELEASE,
  };
}

/** The repository's catalogue, as a build reads it. */
export interface RepositoryCatalogue {
  products: Readonly<Record<string, Product>>;
  demos: Readonly<Record<string, DemoDataset>>;
}

/**
 * `products/catalogue.ts`, loaded: bundled with esbuild (its products import the product
 * framework and the demo data's from the repository's packages), then imported.
 */
export async function loadRepositoryCatalogue(root: string): Promise<RepositoryCatalogue> {
  const file = join(root, CATALOGUE_FILE);
  if (!existsSync(file)) {
    throw new CliError(
      `No ${CATALOGUE_FILE} here: a product repository lists its products and demos there.`,
    );
  }
  const { build } = await import("esbuild");
  const dir = join(
    tmpdir(),
    `cos-catalogue-${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`,
  );
  mkdirSync(dir, { recursive: true });
  const out = join(dir, "catalogue.mjs");
  try {
    await build({
      entryPoints: [file],
      outfile: out,
      bundle: true,
      platform: "node",
      format: "esm",
      logLevel: "error",
    });
    const module = (await import(pathToFileURL(out).href)) as Partial<RepositoryCatalogue>;
    if (!module.products || typeof module.products !== "object") {
      throw new CliError(`${CATALOGUE_FILE} does not export \`products\``);
    }
    if (!module.demos || typeof module.demos !== "object") {
      throw new CliError(`${CATALOGUE_FILE} does not export \`demos\``);
    }
    return { products: module.products, demos: module.demos };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Each product folder's scenarios (`products/<id>/scenarios/*.test.ts`), by product id. */
export function repositoryScenarios(root: string): Record<string, string[]> {
  const products = join(root, "products");
  const out: Record<string, string[]> = {};
  if (!existsSync(products)) return out;
  for (const id of readdirSync(products)) {
    const dir = join(products, id, "scenarios");
    if (!existsSync(dir)) continue;
    out[id] = readdirSync(dir)
      .filter((f) => f.endsWith(".test.ts"))
      .sort();
  }
  return out;
}

/** `products/released.json`: every product's history. Required, as `checkHistory` reads it. */
export function readReleased(root: string): Released {
  const file = join(root, RELEASED_FILE);
  if (!existsSync(file)) {
    throw new CliError(
      `No ${RELEASED_FILE} here: a product repository keeps its products' history there ({} before a first release, then each product's packs, parts and setup).`,
    );
  }
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Released;
  } catch (error) {
    throw new CliError(`${RELEASED_FILE}: ${(error as Error).message}`);
  }
}

/**
 * Every problem with a repository's products (ADR 1160 decision 7, as the platform's own product
 * test checks its): the catalogue's shape, each product against what a product may name (the
 * kit's catalog.json, with the repository's own demos and scenarios) and against its history.
 */
export function repositoryProblems(input: {
  catalogue: RepositoryCatalogue;
  kit: KitCatalog;
  released: Released;
  scenarios: Readonly<Record<string, readonly string[]>>;
}): string[] {
  const { catalogue, kit, released, scenarios } = input;
  const problems = catalogueProblems(catalogue).map((p) => `catalogue: ${p}`);
  const catalog = catalogFromKit(kit, demoSetupKeys(catalogue.demos), scenarios);
  for (const id of Object.keys(catalogue.products).sort()) {
    const product = catalogue.products[id] as Product;
    for (const issue of [...checkProduct(product, catalog), ...checkHistory(product, released)]) {
      problems.push(`${id}: ${issue.path}: ${issue.message}`);
    }
  }
  return problems;
}

/** The pinned release's catalog.json (its client kit), downloaded and verified. */
async function pinnedKitCatalog(flags: Flags, deps: Deps, pin: PlatformPin): Promise<KitCatalog> {
  const { fetchKit } = await import("./client-repo.ts");
  const { kit } = await fetchKit(flags, deps, pin.release, pin.repository, pin.version);
  const bytes = kit.get("catalog.json");
  if (!bytes) {
    throw new CliError(
      `The platform's ${pin.version} release has no catalog.json: it is older than stage 92 step 3. Pin a newer platform version in ${PLATFORM_FILE}.`,
    );
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as KitCatalog;
}

/** `cos product check`: every product checked; no platform source, no build. */
export async function productCheck(flags: Flags, deps: Deps): Promise<number> {
  const root = repositoryRoot(flags);
  const pin = readPlatformPin(root);
  const catalogue = await loadRepositoryCatalogue(root);
  const released = readReleased(root);
  const kit = await pinnedKitCatalog(flags, deps, pin);
  const problems = repositoryProblems({
    catalogue,
    kit,
    released,
    scenarios: repositoryScenarios(root),
  });
  const ids = Object.keys(catalogue.products).sort();
  if (problems.length) {
    deps.io.err(
      `${problems.length} problem${problems.length === 1 ? "" : "s"} with ${ids.join(", ")}:`,
    );
    for (const p of problems) deps.io.err(`  ${p}`);
    return 1;
  }
  deps.io.out(
    `${ids.join(", ") || "No product"}: checked against platform ${pin.version}'s catalog.json and ${RELEASED_FILE}; no problem.`,
  );
  return 0;
}

/** The folder the platform's source is cached in, by commit. */
export function platformCacheDir(env: Record<string, string | undefined> = process.env): string {
  return resolve(
    env.COS_PLATFORM_CACHE ??
      join(env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "composable-os", "platform"),
  );
}

const READY = ".cos-platform-ready";

/**
 * The platform's source this repository's products are tested and built with: `--platform-source`
 * (the platform's own CI, or an unreleased platform), else the commit the pinned release's
 * manifest names, the manifest checked against SHA256SUMS and its build attestation as an install
 * checks a bundle, fetched by that commit (git checks the commit's hash) and installed once.
 */
export async function platformSource(
  flags: Flags,
  deps: Deps,
  pin: PlatformPin,
  exec: Exec = realExec,
): Promise<{ dir: string; commit: string | null }> {
  const given = str(flags, "platform-source");
  if (given) {
    const dir = resolve(given);
    if (!existsSync(join(dir, "scripts", "release", "build-release.ts"))) {
      throw new CliError(`--platform-source ${dir} is not a checkout of the platform`);
    }
    deps.io.out(`Platform: the source at ${dir} (--platform-source), not a release.`);
    return { dir, commit: null };
  }
  const source = releaseSource(
    { ...flags, repo: pin.repository },
    deps,
    await platformHost(deps, pin.release),
  );
  deps.io.out(`Verifying the platform's ${pin.version} release (${pin.repository})…`);
  const { manifest, digest } = await fetchVerifiedManifest(pin.version, {
    ...source.github,
    ...(source.extra ? { extra: source.extra } : {}),
  });
  const commit = manifest.platform?.commit ?? manifest.commit;
  deps.io.out(
    `  manifest sha256 ${digest} matches SHA256SUMS and its build attestation; commit ${commit}`,
  );
  const dir = join(platformCacheDir(deps.env as Record<string, string | undefined>), commit);
  if (existsSync(join(dir, READY))) return { dir, commit };
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const url = `https://github.com/${pin.repository}.git`;
  exec("git", ["init", "--quiet"], { cwd: dir });
  exec("git", ["fetch", "--quiet", "--depth", "1", url, commit], { cwd: dir });
  exec("git", ["checkout", "--quiet", "--detach", "FETCH_HEAD"], { cwd: dir });
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  if (head !== commit) {
    throw new CliError(`The platform's source checked out ${head}, not the release's ${commit}`);
  }
  exec("pnpm", ["install", "--frozen-lockfile"], { cwd: dir });
  writeFileSync(join(dir, READY), `${commit}\n`);
  return { dir, commit };
}

async function platformHost(deps: Deps, id: string) {
  const { hosts } = await import("@composable-os/hosts");
  const known = deps.products?.all ?? hosts;
  const host = known[id];
  if (!host) throw new CliError(`No platform host ${id}. Known: ${Object.keys(known).join(", ")}.`);
  return host;
}

/** The repository's one host (`hosts/<id>/host.ts`), or `--host`'s. Null when it has none. */
export function repositoryHost(root: string, flags: Flags): string | null {
  const named = str(flags, "host");
  const dir = join(root, "hosts");
  if (named) {
    const file = join(dir, named, "host.ts");
    if (!existsSync(file)) throw new CliError(`No hosts/${named}/host.ts here`);
    return file;
  }
  const ids = existsSync(dir)
    ? readdirSync(dir).filter((id) => existsSync(join(dir, id, "host.ts")))
    : [];
  if (ids.length > 1) {
    throw new CliError(`This repository has hosts ${ids.join(", ")}: name one with --host <id>`);
  }
  return ids[0] ? join(dir, ids[0], "host.ts") : null;
}

/** What the platform's build and test steps are given: this repository's catalogue and host. */
function repositoryEnv(root: string, host: string | null): Record<string, string> {
  return {
    COS_PRODUCTS: join(root, CATALOGUE_FILE),
    ...(host ? { COS_HOST: host } : {}),
  };
}

/** `cos product test`: every product's product test and scenarios, in workerd. */
export async function productTest(
  flags: Flags,
  deps: Deps,
  exec: Exec = realExec,
): Promise<number> {
  const root = repositoryRoot(flags);
  const pin = readPlatformPin(root);
  if (!existsSync(join(root, CATALOGUE_FILE))) {
    throw new CliError(`No ${CATALOGUE_FILE} here: a product repository lists its products there.`);
  }
  const host = repositoryHost(root, flags);
  const { dir } = await platformSource(flags, deps, pin, exec);
  deps.io.out(`Testing this repository's products on the platform's runner (${dir})…`);
  exec("pnpm", ["--filter", "@composable-os/runner", "test:products"], {
    cwd: dir,
    env: { ...repositoryEnv(root, host), COS_PRODUCT_REPOSITORY: root },
  });
  deps.io.out("Every product test and scenario passed.");
  return 0;
}

/** The repository's commit: GITHUB_SHA in its own workflow, else git's HEAD. */
function repositoryCommit(root: string, deps: Deps): string {
  const fromEnv = (deps.env as Record<string, string | undefined>).GITHUB_SHA;
  if (fromEnv) return fromEnv;
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    throw new CliError(
      "This repository's commit is unknown: run in a git checkout, or give --commit",
    );
  }
}

/**
 * `cos release build --version <v>`: this repository's host built from the platform's source
 * with its products, twice, the two SHA256SUMS compared, into `--out` (release-out).
 */
export async function releaseBuild(
  flags: Flags,
  deps: Deps,
  exec: Exec = realExec,
): Promise<number> {
  const root = repositoryRoot(flags);
  const version = str(flags, "version")?.replace(/^v/, "");
  if (!version || !isVersion(version)) {
    throw new CliError("--version x.y.z (or x.y.z-beta.n) is needed: the release's own version");
  }
  const image = str(flags, "image");
  const push = flags["push-image"] === true;
  if (push && !image) throw new CliError("--push-image needs --image ghcr.io/<owner>/<name>");
  const pin = readPlatformPin(root);
  const host = repositoryHost(root, flags);
  if (!host) throw new CliError("No hosts/<id>/host.ts here: a release is of a host");
  if (!existsSync(join(root, CATALOGUE_FILE))) {
    throw new CliError(`No ${CATALOGUE_FILE} here: a product repository lists its products there.`);
  }
  const { dir } = await platformSource(flags, deps, pin, exec);
  const commit = str(flags, "commit") ?? repositoryCommit(root, deps);
  const repository =
    str(flags, "repository") ?? (deps.env as Record<string, string | undefined>).GITHUB_REPOSITORY;
  const out = resolve(root, str(flags, "out") ?? "release-out");
  const scratch = join(tmpdir(), `cos-release-build-${Date.now().toString(36)}`);
  const builds = [join(scratch, "first"), join(scratch, "second")];
  const imageFile = join(scratch, "image.json");
  try {
    mkdirSync(scratch, { recursive: true });
    if (image) {
      // The image first (stage 70 step 2): built once, its record given to both builds, so the two
      // bundles compared name the same image and their bytes never depend on a push.
      deps.io.out(`Building the host image ${image} (${push ? "pushed" : "not pushed"})…`);
      exec(
        "node",
        [
          "scripts/release/build-image.ts",
          "--image",
          image,
          "--version",
          version,
          "--host",
          host,
          "--record",
          imageFile,
          ...(push ? ["--push"] : ["--out", join(scratch, "image-layout")]),
        ],
        { cwd: dir, env: { ...repositoryEnv(root, host), GIT_COMMIT: commit } },
      );
    }
    for (const [i, into] of builds.entries()) {
      deps.io.out(`Building ${version} (${i === 0 ? "first" : "second, to compare"})…`);
      exec(
        "node",
        [
          "scripts/release/build-release.ts",
          "--version",
          version,
          "--host",
          host,
          "--out",
          into,
          "--commit",
          commit,
          "--platform-version",
          pin.version,
          ...(repository ? ["--repository", repository] : []),
          ...(flags["images-pushed"] ? ["--images-pushed"] : []),
          ...(image ? ["--image-file", imageFile] : []),
        ],
        // A build's cache knows COS_PRODUCTS's path, not what is in it: every build is a fresh one.
        { cwd: dir, env: { ...repositoryEnv(root, host), TURBO_FORCE: "true" } },
      );
    }
    const [first = "", second = ""] = builds.map((b) => readFileSync(join(b, sumsFile(b)), "utf8"));
    if (first !== second) {
      throw new CliError(
        `The two builds differ, so the release is not reproducible:\n${first}\n---\n${second}`,
      );
    }
    rmSync(out, { recursive: true, force: true });
    cpSync(builds[0] as string, out, { recursive: true });
    deps.io.out(`${version}, built twice with the same hashes, in ${out}:\n${first}`);
    deps.io.out(
      `  ${[...parseSums(first).keys()].join(", ")}; platform ${pin.version}, commit ${commit}`,
    );
    if (image) {
      const record = JSON.parse(readFileSync(imageFile, "utf8")) as { digest: string };
      deps.io.out(`  image ${image}@${record.digest}${push ? "" : " (built, not pushed)"}`);
    }
    return 0;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** The SHA256SUMS a build wrote. */
function sumsFile(dir: string): string {
  if (!existsSync(join(dir, "SHA256SUMS"))) {
    throw new CliError(`The build in ${dir} wrote no SHA256SUMS`);
  }
  return "SHA256SUMS";
}
