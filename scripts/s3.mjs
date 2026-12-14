#!/usr/bin/env node
// The local S3 for development and tests (stage 68 step 9, ADR 1310 decision 25): an S3 server in
// one container, the same one compose.yaml's `s3` service makes (cos-s3 on 127.0.0.1:9000), with
// the fleet's bucket `cos-blobs` in it. The spec named MinIO; its images are no longer published
// (Docker Hub and quay.io refuse them), so the image is IMAGE below. A second run starts the same
// container again, or leaves it running; its files stay in its volume.
//
//   node scripts/s3.mjs          start it (or keep it), wait until it answers, make the bucket
//   node scripts/s3.mjs --env    print the host's bucket settings (COS_BUCKET_*) and nothing else
//   node scripts/s3.mjs --stop   stop it (the files are kept)
//
// The tests read COS_S3_ENDPOINT and use LOCAL_S3's defaults when it is unset.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CONTAINER = "cos-s3";
/** Versity Gateway (Apache-2.0): an S3 server over a plain directory (`posix`). */
export const IMAGE = "versity/versitygw:v1.12.0";
export const LOCAL_S3 = Object.freeze({
  endpoint: "http://127.0.0.1:9000",
  region: "us-east-1",
  accessKeyId: "cos-local",
  secretAccessKey: "cos-local-secret",
  bucket: "cos-blobs",
});

/** The Node host's settings for the local bucket (apps/app/src/node/settings.ts). */
export function localBucketSettings() {
  return {
    COS_BUCKET: LOCAL_S3.bucket,
    COS_BUCKET_REGION: LOCAL_S3.region,
    COS_BUCKET_ENDPOINT: LOCAL_S3.endpoint,
    COS_BUCKET_ACCESS_KEY_ID: LOCAL_S3.accessKeyId,
    COS_BUCKET_SECRET_ACCESS_KEY: LOCAL_S3.secretAccessKey,
  };
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function docker(args, { quiet = false } = {}) {
  const result = spawnSync("docker", args, { encoding: "utf8" });
  if (result.error) {
    throw new Error(
      `docker is not available (${result.error.message}); install Docker to run the local S3`,
    );
  }
  if (result.status !== 0 && !quiet) {
    throw new Error(`docker ${args.join(" ")} failed:\n${result.stderr || result.stdout}`);
  }
  return result;
}

function state() {
  const inspect = docker(["inspect", "--format", "{{.State.Running}}", CONTAINER], { quiet: true });
  if (inspect.status !== 0) return "absent";
  return inspect.stdout.trim() === "true" ? "running" : "stopped";
}

/** Whether the server answers HTTP at all (any status). */
async function answers() {
  try {
    await fetch(LOCAL_S3.endpoint, { signal: AbortSignal.timeout(1_000) });
    return true;
  } catch {
    return false;
  }
}

const sdk = () => createRequire(join(root, "packages/db/package.json"))("@aws-sdk/client-s3");

function localClient() {
  const { S3Client } = sdk();
  return new S3Client({
    region: LOCAL_S3.region,
    endpoint: LOCAL_S3.endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: LOCAL_S3.accessKeyId, secretAccessKey: LOCAL_S3.secretAccessKey },
  });
}

/** The local bucket, for a script that writes a file into it (`put` only). */
export function localS3Bucket() {
  const { PutObjectCommand } = sdk();
  const s3 = localClient();
  return {
    put: (key, body) =>
      s3.send(new PutObjectCommand({ Bucket: LOCAL_S3.bucket, Key: key, Body: body })),
  };
}

/** Makes the bucket, if it is not there. */
async function makeBucket() {
  const { CreateBucketCommand } = sdk();
  const s3 = localClient();
  try {
    await s3.send(new CreateBucketCommand({ Bucket: LOCAL_S3.bucket }));
  } catch (error) {
    if (!["BucketAlreadyOwnedByYou", "BucketAlreadyExists"].includes(error?.name)) throw error;
  }
}

/** Starts the local S3 (or keeps it) and makes the bucket. */
export async function startLocalS3() {
  const now = state();
  if (now === "absent") {
    docker([
      "run",
      "--detach",
      "--name",
      CONTAINER,
      "--publish",
      "127.0.0.1:9000:7070",
      "--volume",
      "cos-s3:/data",
      IMAGE,
      "--access",
      LOCAL_S3.accessKeyId,
      "--secret",
      LOCAL_S3.secretAccessKey,
      "--region",
      LOCAL_S3.region,
      "--port",
      ":7070",
      "posix",
      "/data",
    ]);
  } else if (now === "stopped") {
    docker(["start", CONTAINER]);
  }
  const deadline = Date.now() + 60_000;
  while (!(await answers())) {
    if (Date.now() > deadline) throw new Error(`${CONTAINER} did not answer within 60 s`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  await makeBucket();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  if (args.includes("--env")) {
    for (const [name, value] of Object.entries(localBucketSettings())) {
      console.log(`${name}=${value}`);
    }
  } else if (args.includes("--stop")) {
    if (state() === "running") docker(["stop", CONTAINER]);
    console.log(`${CONTAINER} is stopped`);
  } else {
    await startLocalS3();
    console.log(
      `${CONTAINER} (${IMAGE}) is running: ${LOCAL_S3.endpoint}, bucket ${LOCAL_S3.bucket}`,
    );
  }
}
