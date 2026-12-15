#!/usr/bin/env node
// Builds the host image (stage 70 step 2, ADR 1310 decision 24): apps/app/Dockerfile, one image for
// `linux/arm64` (the box, a Graviton instance) and `linux/amd64` (local development elsewhere),
// built for one host and catalogue (COS_HOST, COS_PRODUCTS, as the bundle is), and writes its
// record, which build-release.ts reads with --image-file:
//
//   { "registry": "ghcr.io", "repository": "<owner>/<name>",
//     "digest": "sha256:…",                    the image index's: what the box pulls
//     "platforms": { "linux/arm64": "sha256:…", "linux/amd64": "sha256:…" } }
//
// With --push the image is pushed to <registry>/<repository> under the version's tag and its
// digests read back from the registry (release.yml and `cos release build --push-image`, in CI with
// the registry's token; never from a developer's machine by default). Without it the image is
// built into an OCI layout under --out and its digests read from there: what a dry run and the
// tests check, nothing leaving the machine.
//
// Usage: node scripts/release/build-image.ts --image ghcr.io/<owner>/<name> --version 1.2.3
//          [--host <id|file>] [--platforms linux/arm64,linux/amd64] [--push] [--out <dir>]
//          [--record <image.json>] [--skip-build]
//
// It first builds the app for the host (`pnpm turbo run build --filter @composable-os/app...`, with
// COS_HOST and COS_PRODUCTS as the bundle's build has them) unless --skip-build: the Dockerfile
// copies that build, so a product repository's products, which are outside this checkout, are in
// the image without being in Docker's context.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BOX_PLATFORM,
  deployableProblems,
  type ManifestImage,
  type ReleaseManifest,
} from "@composable-os/release";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The Dockerfile of the host image, built with the repository's root as its context. */
export const HOST_DOCKERFILE = "apps/app/Dockerfile";

/** The platforms built unless --platforms says otherwise. */
export const DEFAULT_PLATFORMS = [BOX_PLATFORM, "linux/amd64"] as const;

/** One build of the image: what the builder is asked for. */
export interface ImageBuild {
  /** `ghcr.io/<owner>/<name>` */
  image: string;
  version: string;
  platforms: readonly string[];
  /** Build arguments (COS_HOST, COS_PRODUCTS, GIT_COMMIT). */
  args: Record<string, string>;
  push: boolean;
  /** Where an unpushed build writes its OCI layout. */
  layoutDir: string;
}

/** What a build gives back: the index's digest and each platform's. */
export interface BuiltImage {
  digest: string;
  platforms: Record<string, string>;
}

/** Builds (and pushes) the image. The real one runs docker buildx; tests pass a fake registry. */
export type ImageBuilder = (build: ImageBuild) => BuiltImage | Promise<BuiltImage>;

interface OciDescriptor {
  mediaType?: string;
  digest: string;
  platform?: { os?: string; architecture?: string; variant?: string };
  annotations?: Record<string, string>;
}

/** Each platform's digest in an image index, attestation manifests left out. */
export function platformsOfIndex(index: { manifests?: OciDescriptor[] }): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of index.manifests ?? []) {
    const { os, architecture, variant } = entry.platform ?? {};
    if (!os || !architecture || os === "unknown") continue;
    if (entry.annotations?.["vnd.docker.reference.type"] === "attestation-manifest") continue;
    out[`${os}/${architecture}${variant && architecture !== "arm64" ? `/${variant}` : ""}`] =
      entry.digest;
  }
  return out;
}

/** Reads an OCI layout (buildx's `type=oci,tar=false`): the index's digest and its platforms. */
export function readOciLayout(dir: string): BuiltImage {
  const top = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as {
    manifests?: OciDescriptor[];
  };
  const [entry] = top.manifests ?? [];
  if (!entry) throw new Error(`${dir}: the OCI layout holds no image`);
  const blob = (digest: string) =>
    JSON.parse(readFileSync(join(dir, "blobs", ...digest.split(":")), "utf8")) as {
      manifests?: OciDescriptor[];
    };
  return { digest: entry.digest, platforms: platformsOfIndex(blob(entry.digest)) };
}

/**
 * The files' times in the image: the commit's, so two builds of one commit give one digest where
 * the builder allows (`rewrite-timestamp`); release.yml compares a second build's.
 */
function sourceDateEpoch(): string {
  try {
    return execFileSync("git", ["log", "-1", "--format=%ct"], {
      cwd: ROOT,
      encoding: "utf8",
    }).trim();
  } catch {
    return "0";
  }
}

function docker(args: string[], capture = false): string {
  console.log(`$ docker ${args.join(" ")}`);
  const out = execFileSync("docker", args, {
    cwd: ROOT,
    env: { ...process.env, SOURCE_DATE_EPOCH: process.env.SOURCE_DATE_EPOCH ?? sourceDateEpoch() },
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    encoding: "utf8",
  });
  return capture ? out : "";
}

/** The real builder: docker buildx, with the registry's login already done by the caller. */
export const dockerBuildx: ImageBuilder = (build) => {
  const tag = `${build.image}:${build.version}`;
  const common = [
    "buildx",
    "build",
    "--file",
    HOST_DOCKERFILE,
    "--platform",
    build.platforms.join(","),
    // No provenance or SBOM manifests in the index: its digest is then the images' alone.
    "--provenance=false",
    "--sbom=false",
    ...Object.entries(build.args).flatMap(([k, v]) => ["--build-arg", `${k}=${v}`]),
  ];
  if (build.push) {
    const scratch = mkdtempSync(join(tmpdir(), "cos-image-"));
    try {
      const metadata = join(scratch, "metadata.json");
      docker([
        ...common,
        "--output",
        `type=image,name=${tag},push=true,rewrite-timestamp=true`,
        "--metadata-file",
        metadata,
        ".",
      ]);
      const digest = (JSON.parse(readFileSync(metadata, "utf8")) as Record<string, string>)[
        "containerimage.digest"
      ];
      if (!digest) throw new Error("docker buildx wrote no image digest");
      const raw = docker(
        ["buildx", "imagetools", "inspect", "--raw", `${build.image}@${digest}`],
        true,
      );
      return { digest, platforms: platformsOfIndex(JSON.parse(raw)) };
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
  rmSync(build.layoutDir, { recursive: true, force: true });
  docker([
    ...common,
    "--output",
    `type=oci,dest=${build.layoutDir},tar=false,rewrite-timestamp=true`,
    ".",
  ]);
  return readOciLayout(build.layoutDir);
};

/** `ghcr.io/<owner>/<name>` split, refused unless it is a registry and a lower-case repository. */
export function splitImage(image: string): { registry: string; repository: string } {
  const [registry, ...rest] = image.split("/");
  const repository = rest.join("/");
  if (!registry?.includes(".") || rest.length < 2 || repository !== repository.toLowerCase()) {
    throw new Error(`--image ${image} must be <registry>/<owner>/<name>, lower case (ghcr.io/…)`);
  }
  return { registry, repository };
}

/** Builds the image and returns its record, checked as the manifest checks it. */
export async function buildImage(
  input: Omit<ImageBuild, "layoutDir"> & { layoutDir?: string },
  builder: ImageBuilder = dockerBuildx,
): Promise<ManifestImage> {
  const { registry, repository } = splitImage(input.image);
  if (!input.platforms.includes(BOX_PLATFORM)) {
    throw new Error(`the image must be built for ${BOX_PLATFORM}, the box's platform`);
  }
  const layoutDir = input.layoutDir ?? join(ROOT, "release-out", "image-layout");
  mkdirSync(dirname(layoutDir), { recursive: true });
  const built = await builder({ ...input, layoutDir });
  const missing = input.platforms.filter((p) => !built.platforms[p]);
  if (missing.length) throw new Error(`the built image has no ${missing.join(", ")} image`);
  const image: ManifestImage = {
    registry,
    repository,
    digest: built.digest,
    platforms: built.platforms,
  };
  const problems = deployableProblems({ image } as ReleaseManifest);
  if (problems.length) throw new Error(`the built image's record: ${problems.join("; ")}`);
  return image;
}

function parseFlags(argv: string[]): Record<string, string | true> {
  const out: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i] as string;
    if (!flag.startsWith("--")) throw new Error(`unexpected argument ${flag}`);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[flag.slice(2)] = true;
    else {
      out[flag.slice(2)] = next;
      i++;
    }
  }
  return out;
}

async function main() {
  const flags = parseFlags(process.argv.slice(2));
  const image = flags.image;
  const version = typeof flags.version === "string" ? flags.version.replace(/^v/, "") : "";
  if (typeof image !== "string" || !version) throw new Error("--image and --version are needed");
  const host = typeof flags.host === "string" ? flags.host : process.env.COS_HOST;
  const products = process.env.COS_PRODUCTS;
  if (flags["skip-build"] !== true) {
    console.log("$ pnpm turbo run build --filter @composable-os/app...");
    execFileSync("pnpm", ["turbo", "run", "build", "--filter", "@composable-os/app..."], {
      cwd: ROOT,
      stdio: "inherit",
      env: { ...process.env, ...(host ? { COS_HOST: host } : {}) },
    });
  }
  const commit =
    process.env.GIT_COMMIT ??
    process.env.GITHUB_SHA ??
    execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const record = await buildImage({
    image,
    version,
    platforms:
      typeof flags.platforms === "string" ? flags.platforms.split(",") : [...DEFAULT_PLATFORMS],
    args: {
      GIT_COMMIT: commit,
      ...(host ? { COS_HOST: host } : {}),
      ...(products ? { COS_PRODUCTS: products } : {}),
    },
    push: flags.push === true,
    ...(typeof flags.out === "string" ? { layoutDir: resolve(flags.out) } : {}),
  });
  const out = resolve(typeof flags.record === "string" ? flags.record : "release-out/image.json");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`${image}@${record.digest} (${Object.keys(record.platforms).join(", ")}) -> ${out}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(`image build failed: ${(error as Error).message}`);
    process.exitCode = 1;
  });
}
