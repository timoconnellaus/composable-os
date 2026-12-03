#!/usr/bin/env node
// Builds the checks image (stage 87 step 4, ADR 1092) from the checkout's tracked files only: the
// build context is a tar of `git ls-files`, less what Dockerfile.dockerignore leaves out. A file
// git does not track (a local settings file, an .npmrc, a key, a .dev.vars) never reaches an image
// that runs a business's tests. A new file is built in once it is added (`git add`).
//
//   node apps/checks/scripts/build-image.mjs [tag] [--platform linux/amd64]   (default cos-checks:test)
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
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
 * Builds the image as `tag`; resolves with docker's exit code. `platform` is the one Containers
 * runs (linux/amd64) when the image is to be pushed; a local test builds for the machine's own.
 */
export function buildImage(tag, { platform } = {}) {
  const files = contextFiles();
  return new Promise((done, fail) => {
    const tar = spawn("tar", ["-cf", "-", "--null", "-T", "-"], {
      cwd: root,
      stdio: ["pipe", "pipe", "inherit"],
    });
    const args = ["build", "-f", "apps/checks/Dockerfile", "-t", tag];
    if (platform) args.push("--platform", platform);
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--platform");
  const platform = at >= 0 ? args.splice(at, 2)[1] : undefined;
  process.exit(await buildImage(args[0] ?? "cos-checks:test", { platform }));
}
