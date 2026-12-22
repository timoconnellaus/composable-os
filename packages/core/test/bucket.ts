// The bucket the suites that hand one to the code under test use (media, record files, screens and
// their versions, video, a deployed product's definition): the real S3 store on the local S3
// (stage 68 step 9, scripts/s3.mjs), a fresh part of it per call. What is under test here is what
// core does with its files; the store's own suite is packages/db/test/s3-bucket.test.ts.
import type { Bucket } from "@composable-os/db/bucket";
import { testBucket } from "@composable-os/db/testing/s3";

export function localBucket(): Bucket {
  return testBucket();
}
