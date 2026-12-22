// Where the tests find S3 (stage 68 step 9, ADR 1310 decision 25): COS_S3_ENDPOINT, or the local
// container's (scripts/s3.mjs, cos-s3 on 127.0.0.1:9000, bucket cos-blobs). A suite that hands a
// bucket to the code under test takes `testBucket()`: the real store, under a part of the bucket of
// its own, so test files never see each other's files and nothing is shared between runs.
import type { Bucket } from "../src/bucket.ts";
import { keepBucketApart } from "../src/client-bindings.ts";
import type { ClientId } from "../src/registry.ts";
import { type S3BucketSettings, s3Bucket } from "../src/s3-bucket.ts";

/** The local S3's settings, as scripts/s3.mjs makes it. */
export function testS3Settings(): S3BucketSettings {
  return {
    bucket: process.env.COS_S3_BUCKET || "cos-blobs",
    region: process.env.COS_S3_REGION || "us-east-1",
    endpoint: process.env.COS_S3_ENDPOINT || "http://127.0.0.1:9000",
    credentials: {
      accessKeyId: process.env.COS_S3_ACCESS_KEY_ID || "cos-local",
      secretAccessKey: process.env.COS_S3_SECRET_ACCESS_KEY || "cos-local-secret",
    },
  };
}

/** The whole test bucket: for the store's own suite, which makes its own prefixes. */
export function testS3Bucket(): Bucket {
  return s3Bucket(testS3Settings());
}

/** A fresh part of the test bucket (`clients/test-<random>/`), as a client's files are kept. */
export function testBucket(): Bucket {
  const part = `test-${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}` as ClientId;
  return keepBucketApart(testS3Bucket(), part);
}
