// The backup bucket's listing for `cos fleet status` (stage 70 step 5): when the last base backup
// and the last nightly dump were written. Keys and times only; nothing is read.
import { type AwsApiOptions, awsCall, xmlValue, xmlValues } from "./api.ts";

const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

/** The newest object's time under `prefix` in `bucket`, or null when there is none. */
export async function newestUnder(
  options: AwsApiOptions,
  bucket: string,
  prefix: string,
): Promise<string | null> {
  let newest: string | null = null;
  let token: string | null = null;
  do {
    const query = new URLSearchParams({ "list-type": "2", prefix, "max-keys": "1000" });
    if (token) query.set("continuation-token", token);
    const got = await awsCall(options, {
      service: "s3",
      origin: `https://${bucket}.s3.${options.region}.amazonaws.com`,
      method: "GET",
      // Path-style only where every service is one address (a fake AWS).
      path: options.endpoint ? `/${bucket}/?${query.toString()}` : `/?${query.toString()}`,
      // S3 signs the body's hash; a GET has none.
      headers: { "x-amz-content-sha256": EMPTY_SHA256 },
    });
    for (const item of xmlValues(got.text, "Contents")) {
      const at = xmlValue(item, "LastModified");
      if (at && (!newest || at > newest)) newest = at;
    }
    token =
      xmlValue(got.text, "IsTruncated") === "true"
        ? xmlValue(got.text, "NextContinuationToken")
        : null;
  } while (token);
  return newest;
}
