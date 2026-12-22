#!/usr/bin/env node
// Builds the checks image (stage 87 step 4, ADR 1092; stage 69 step 8) from the checkout's tracked
// files only: the build context is a tar of `git ls-files`, less what Dockerfile.dockerignore
// leaves out. A file git does not track (a local settings file, an .npmrc, a key, a .dev.vars)
// never reaches an image that runs a business's tests. A new file is built in once it is added
// (`git add`).
//
//   node apps/checks/scripts/build-image.mjs [tag] [--platform linux/arm64]
//        (default cos-checks:test, loaded into the local Docker)
//   node apps/checks/scripts/build-image.mjs ghcr.io/<owner>/<name>:<version> --platform linux/arm64
//        --push --record checks.json
//
// With --push the image is pushed (release.yml, with the registry's token) as one image for one
// platform, with no attestations beside it (Lambda takes an image, not an index of them), and its
// record written for build-release.ts (--checks-file), the manifest's `checks`:
//   { "repository": "ghcr.io/<owner>/<name>", "digest": "sha256:…" }
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** The tracked files the image is built from. */
export function contextFiles() {
  const ignore = readFileSync(join(root, "apps/checks/Dockerfile.dockerignore"), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  const excludes = ignore.flatMap((p) => [`:(exclude,glob)${p}`, `:(exclude,glob)${p}/**`]);
  return execFileSync("git", ["ls-files", "-z", "--cached", "--", ".", ...excludes], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\0")
    .filter((f) => f && existsSync(join(root, f)));
}

/**
 * Builds the image as `tag`; resolves with docker's exit code. `platform` is the function's
 * (linux/arm64) for a release; a local test builds for the machine's own unless told. With `push`
 * the image goes to its registry and `metadataFile` gets buildx's record of it; else it is loaded
 * into the local Docker.
 */
export function buildImage(tag, { platform, push = false, metadataFile } = {}) {
  const files = contextFiles();
  return new Promise((done, fail) => {
    const tar = spawn("tar", ["-cf", "-", "--null", "-T", "-"], {
      cwd: root,
      stdio: ["pipe", "pipe", "inherit"],
    });
    const args = ["buildx", "build", "-f", "apps/checks/Dockerfile", "-t", tag];
    if (platform) args.push("--platform", platform);
    if (push) {
      args.push("--push", "--provenance=false", "--sbom=false");
      if (metadataFile) args.push("--metadata-file", metadataFile);
    } else {
      args.push("--load");
    }
    const docker = spawn("docker", [...args, "-"], {
      cwd: root,
      stdio: ["pipe", "inherit", "inherit"],
    });
    tar.stdout.pipe(docker.stdin);
    tar.stdin.end(`${files.join("\0")}\0`);
    tar.on("error", fail);
    docker.on("error", fail);
    docker.on("exit", (code) => done(code ?? 1));
  });
}

/** The manifest's `checks` from a pushed image's name and buildx's metadata. */
export function checksRecord(tag, metadata) {
  const digest = metadata["containerimage.digest"];
  if (!/^sha256:[0-9a-f]{64}$/.test(String(digest))) {
    throw new Error("docker buildx wrote no image digest");
  }
  const at = tag.lastIndexOf(":");
  const repository = at > tag.lastIndexOf("/") ? tag.slice(0, at) : tag;
  return { repository, digest };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const take = (flag) => {
    const at = args.indexOf(flag);
    return at >= 0 ? args.splice(at, 2)[1] : undefined;
  };
  const platform = take("--platform");
  const record = take("--record");
  const push = args.includes("--push");
  const tag = args.filter((a) => a !== "--push")[0] ?? "cos-checks:test";
  if (record && !push) {
    console.error("--record needs --push: only a pushed image has a digest a fleet can pull");
    process.exit(2);
  }
  const scratch = mkdtempSync(join(tmpdir(), "cos-checks-image-"));
  const metadataFile = join(scratch, "metadata.json");
  try {
    const code = await buildImage(tag, { platform, push, metadataFile });
    if (code !== 0) process.exit(code);
    if (record) {
      const out = checksRecord(tag, JSON.parse(readFileSync(metadataFile, "utf8")));
      mkdirSync(dirname(record), { recursive: true });
      writeFileSync(record, `${JSON.stringify(out, null, 2)}\n`);
      console.log(`${out.repository}@${out.digest} -> ${record}`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
