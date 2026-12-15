// Stage 70 step 2: what a release carries for a fleet on AWS. The host image is built by
// build-image.ts (here with a fake registry: no Docker, nothing pushed), its record read into the
// manifest's `image`; the sandbox package comes from the package that declares it (here a
// placeholder zip), and a bundle carries and verifies it.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BOX_PLATFORM,
  BundleError,
  DEPLOYMENT_CONTRACT,
  deployableProblems,
  imageReference,
  openBundle,
  parseManifest,
  type ReleaseManifest,
  sandboxEntry,
  stableStringify,
  writeBundle,
} from "@composable-os/release";
import { describe, expect, it } from "vitest";
import {
  buildImage,
  HOST_DOCKERFILE,
  type ImageBuild,
  platformsOfIndex,
  readOciLayout,
} from "../build-image.ts";
import { declaredSandboxPackages, findSandboxPackage, readImageRecord } from "../deployables.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const digest = (c: string) => `sha256:${c.repeat(64)}`;

describe("the host image", () => {
  it("is built for the box's platform and named by its index's digest, through the registry it is given", async () => {
    const builds: ImageBuild[] = [];
    // A fake registry: answers with the digests a push would have.
    const record = await buildImage(
      {
        image: "ghcr.io/composable-os/fixture-host",
        version: "1.2.3",
        platforms: [BOX_PLATFORM, "linux/amd64"],
        args: { GIT_COMMIT: "c0ffee" },
        push: true,
        layoutDir: join(tmpdir(), "unused"),
      },
      (build) => {
        builds.push(build);
        return {
          digest: digest("a"),
          platforms: { "linux/arm64": digest("b"), "linux/amd64": digest("c") },
        };
      },
    );
    expect(builds).toHaveLength(1);
    expect(builds[0]?.push).toBe(true);
    expect(record).toEqual({
      registry: "ghcr.io",
      repository: "composable-os/fixture-host",
      digest: digest("a"),
      platforms: { "linux/arm64": digest("b"), "linux/amd64": digest("c") },
    });
    expect(imageReference(record)).toBe(`ghcr.io/composable-os/fixture-host@${digest("a")}`);
  });

  it("refuses a build without the box's platform, and an image name that is not a registry's", async () => {
    const fake = () => ({ digest: digest("a"), platforms: { "linux/amd64": digest("c") } });
    const base = { version: "1.0.0", args: {}, push: false };
    await expect(
      buildImage({ ...base, image: "ghcr.io/o/n", platforms: ["linux/amd64"] }, fake),
    ).rejects.toThrow(/linux\/arm64/);
    await expect(
      buildImage({ ...base, image: "ghcr.io/o/n", platforms: [BOX_PLATFORM] }, fake),
    ).rejects.toThrow(/no linux\/arm64 image/);
    await expect(
      buildImage({ ...base, image: "Fixture-Host", platforms: [BOX_PLATFORM] }, fake),
    ).rejects.toThrow(/<registry>\/<owner>\/<name>/);
  });

  it("reads an unpushed build's digests from its OCI layout, attestations left out", () => {
    const dir = mkdtempSync(join(tmpdir(), "cos-oci-"));
    mkdirSync(join(dir, "blobs", "sha256"), { recursive: true });
    const index = {
      manifests: [
        { digest: digest("b"), platform: { os: "linux", architecture: "arm64", variant: "v8" } },
        { digest: digest("c"), platform: { os: "linux", architecture: "amd64" } },
        {
          digest: digest("d"),
          platform: { os: "unknown", architecture: "unknown" },
          annotations: { "vnd.docker.reference.type": "attestation-manifest" },
        },
      ],
    };
    writeFileSync(join(dir, "blobs", "sha256", "a".repeat(64)), JSON.stringify(index));
    writeFileSync(
      join(dir, "index.json"),
      JSON.stringify({ manifests: [{ digest: digest("a") }] }),
    );
    expect(readOciLayout(dir)).toEqual({
      digest: digest("a"),
      platforms: { "linux/arm64": digest("b"), "linux/amd64": digest("c") },
    });
    expect(platformsOfIndex({})).toEqual({});
  });

  it("is built from a Dockerfile that copies the build's output and nothing of the source", () => {
    const dockerfile = readFileSync(join(ROOT, HOST_DOCKERFILE), "utf8");
    expect(dockerfile).toMatch(/^FROM node:24[^\s]*@sha256:[0-9a-f]{64}$/m);
    const ignore = readFileSync(join(ROOT, `${HOST_DOCKERFILE}.dockerignore`), "utf8");
    expect(ignore.split("\n").filter((l) => l && !l.startsWith("#"))).toEqual([
      "*",
      "!packages/db/postgres/",
      "!apps/app/node/main.mjs",
      "!apps/app/node/cos.mjs",
      "!apps/app/dist/",
    ]);
    // No build argument (a secret could ride in one) and no copy of the whole context.
    expect(dockerfile).not.toMatch(/^\s*ARG\b|^\s*COPY \.\s/m);
  });

  it("is read into a manifest only when its record is whole", () => {
    const dir = mkdtempSync(join(tmpdir(), "cos-image-"));
    const file = join(dir, "image.json");
    writeFileSync(
      file,
      JSON.stringify({
        registry: "ghcr.io",
        repository: "o/n",
        digest: digest("a"),
        platforms: { [BOX_PLATFORM]: digest("b") },
      }),
    );
    expect(readImageRecord(file).digest).toBe(digest("a"));
    writeFileSync(
      file,
      JSON.stringify({ registry: "ghcr.io", repository: "o/n", digest: "latest" }),
    );
    expect(() => readImageRecord(file)).toThrow(/image.digest is not a sha256 digest/);
  });
});

describe("the sandbox package", () => {
  it("comes from the one package that declares it, or none (stage 69 has not built it yet)", () => {
    const root = mkdtempSync(join(tmpdir(), "cos-sandbox-"));
    mkdirSync(join(root, "packages", "sandbox", "dist"), { recursive: true });
    mkdirSync(join(root, "apps", "app"), { recursive: true });
    writeFileSync(join(root, "apps", "app", "package.json"), JSON.stringify({ name: "app" }));
    expect(findSandboxPackage(root)).toBeNull();
    writeFileSync(
      join(root, "packages", "sandbox", "package.json"),
      JSON.stringify({ name: "sandbox", cos: { sandboxPackage: "dist/function.zip" } }),
    );
    expect(declaredSandboxPackages(root)).toEqual([["packages/sandbox", "dist/function.zip"]]);
    expect(() => findSandboxPackage(root)).toThrow(/the build made no such file/);
    // A placeholder package: any bytes; stage 69's is the function's entry and the SDK.
    writeFileSync(join(root, "packages", "sandbox", "dist", "function.zip"), "PK placeholder");
    const found = findSandboxPackage(root);
    expect(found?.file).toBe("sandbox.zip");
    expect(new TextDecoder().decode(found?.bytes)).toBe("PK placeholder");
  });

  it("is apps/sandbox's zip in this repository: the release carries the stage 69 function", () => {
    expect(declaredSandboxPackages(ROOT)).toEqual([["apps/sandbox", "dist/sandbox.zip"]]);
  });

  it("is carried in the bundle, verified against the manifest, and refused when changed", async () => {
    const bytes = new TextEncoder().encode("PK placeholder sandbox");
    const manifest = {
      manifestVersion: 1,
      product: "fixture",
      productLabel: "Fixture",
      version: "1.0.0",
      channel: "stable",
      commit: "c0ffee",
      repository: "o/r",
      wranglerVersion: "0",
      extensionContract: { version: 1, supported: [1] },
      coreSchemaVersion: 1,
      migrations: [],
      workers: [],
      resources: [],
      inputs: [],
      assets: {},
      contract: DEPLOYMENT_CONTRACT,
      sandbox: await sandboxEntry("sandbox.zip", bytes),
    } as unknown as ReleaseManifest;
    const { bytes: bundle } = await writeBundle({
      manifest,
      modules: new Map(),
      assets: new Map(),
      migrations: new Map(),
      sandbox: bytes,
    });
    const opened = await openBundle(bundle);
    expect(opened.sandboxPackage).toEqual(bytes);
    expect(opened.manifest.contract).toBe(DEPLOYMENT_CONTRACT);
    const changed = await writeBundle({
      manifest,
      modules: new Map(),
      assets: new Map(),
      migrations: new Map(),
      sandbox: new TextEncoder().encode("PK something else!!!!"),
    });
    await expect(openBundle(changed.bytes)).rejects.toBeInstanceOf(BundleError);
    // A manifest naming a malformed image is not a manifest.
    expect(() =>
      parseManifest(
        stableStringify({
          ...manifest,
          image: { registry: "ghcr.io", repository: "o/n", digest: "x", platforms: {} },
        }),
      ),
    ).toThrow(/image.digest is not a sha256 digest; image has no linux\/arm64 image/);
    expect(deployableProblems({ ...manifest, contract: 0 })).toEqual([
      "contract is not a whole number, 1 or more",
    ]);
  });
});
