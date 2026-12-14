// The file store on S3 (stage 68 step 9): the bucket the host reads as BLOBS, on the local S3
// (scripts/s3.mjs) as on AWS. Writes, reads, metadata, listing a page at a time, deletes of more
// than one call's worth, and a client's part kept apart. In Node; no mock.
import { beforeAll, describe, expect, it } from "vitest";
import { keepBucketApart } from "../src/client-bindings.ts";
import type { ClientId } from "../src/registry.ts";
import { S3_DELETE_BATCH } from "../src/s3-bucket.ts";
import { testS3Bucket } from "../testing/s3.ts";

const bucket = testS3Bucket();
const run = `s3-suite/${crypto.randomUUID()}/`;

async function keysUnder(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, ...(cursor ? { cursor } : {}) });
    keys.push(...page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys;
}

describe("the file store on S3", () => {
  beforeAll(async () => {
    // The store answers before any test reads it, or says how to start it.
    await bucket.list({ prefix: run, limit: 1 }).catch((error) => {
      throw new Error(`no local S3: run node scripts/s3.mjs (${(error as Error).message})`);
    });
  });

  it("writes a file and reads it back, its type and metadata with it", async () => {
    const key = `${run}a/picture.png`;
    const bytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
    const put = await bucket.put(key, bytes, {
      httpMetadata: { contentType: "image/png" },
      customMetadata: { by: "suite" },
    });
    expect(put).toMatchObject({ key, size: 7 });
    expect(put?.etag).not.toMatch(/"/);
    const head = await bucket.head(key);
    expect(head).toMatchObject({ key, size: 7, httpMetadata: { contentType: "image/png" } });
    expect(head?.customMetadata).toEqual({ by: "suite" });
    const got = await bucket.get(key);
    expect(new Uint8Array((await got?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(bytes);
    const streamed = await bucket.get(key);
    const body = await new Response(streamed?.body).arrayBuffer();
    expect(body.byteLength).toBe(7);
    // A body is read once.
    await expect(streamed?.text()).rejects.toThrow(/read already/);
  });

  it("writes text, JSON, a stream and a Blob", async () => {
    await bucket.put(`${run}t.txt`, "héllo");
    expect(await (await bucket.get(`${run}t.txt`))?.text()).toBe("héllo");
    await bucket.put(`${run}j.json`, JSON.stringify({ a: 1 }));
    expect(await (await bucket.get(`${run}j.json`))?.json()).toEqual({ a: 1 });
    await bucket.put(`${run}s.bin`, new Blob(["blob"]).stream());
    expect(await (await bucket.get(`${run}s.bin`))?.text()).toBe("blob");
    await bucket.put(`${run}b.bin`, new Blob(["two"]));
    expect((await bucket.head(`${run}b.bin`))?.size).toBe(3);
  });

  it("answers null for a file that is not there, and deleting one is no error", async () => {
    expect(await bucket.get(`${run}missing`)).toBeNull();
    expect(await bucket.head(`${run}missing`)).toBeNull();
    await expect(bucket.delete(`${run}missing`)).resolves.toBeUndefined();
  });

  it("lists a page at a time, in key order, with prefixes by a delimiter and a start", async () => {
    const dir = `${run}list/`;
    await Promise.all(["a/1", "a/2", "b/1", "c", "d", "e"].map((k) => bucket.put(`${dir}${k}`, k)));
    const first = await bucket.list({ prefix: dir, limit: 4 });
    expect(first.objects.map((o) => o.key)).toEqual(
      ["a/1", "a/2", "b/1", "c"].map((k) => `${dir}${k}`),
    );
    expect(first.truncated).toBe(true);
    const second = await bucket.list({ prefix: dir, limit: 4, cursor: first.cursor });
    expect(second.objects.map((o) => o.key)).toEqual([`${dir}d`, `${dir}e`]);
    expect(second.truncated).toBe(false);
    const folders = await bucket.list({ prefix: dir, delimiter: "/" });
    expect(folders.delimitedPrefixes).toEqual([`${dir}a/`, `${dir}b/`]);
    expect(folders.objects.map((o) => o.key)).toEqual([`${dir}c`, `${dir}d`, `${dir}e`]);
    const after = await bucket.list({ prefix: dir, startAfter: `${dir}c` });
    expect(after.objects.map((o) => o.key)).toEqual([`${dir}d`, `${dir}e`]);
  });

  it(`deletes more than ${S3_DELETE_BATCH} files, a call per ${S3_DELETE_BATCH}`, async () => {
    const dir = `${run}many/`;
    const keys = Array.from({ length: S3_DELETE_BATCH + 5 }, (_, i) => `${dir}${i}`);
    for (let at = 0; at < keys.length; at += 100) {
      await Promise.all(keys.slice(at, at + 100).map((k) => bucket.put(k, "x")));
    }
    expect(await keysUnder(dir)).toHaveLength(keys.length);
    await bucket.delete(keys);
    expect(await keysUnder(dir)).toEqual([]);
  });

  it("keeps a client's files apart: its keys under its prefix, and nobody else's in its lists", async () => {
    const a = keepBucketApart(bucket, `${run.replaceAll("/", "")}-a` as ClientId);
    const b = keepBucketApart(bucket, `${run.replaceAll("/", "")}-b` as ClientId);
    await a.put("media/one", "A");
    await b.put("media/one", "B");
    expect(await (await a.get("media/one"))?.text()).toBe("A");
    expect(await (await b.get("media/one"))?.text()).toBe("B");
    const listed = await a.list({ prefix: "media/" });
    expect(listed.objects.map((o) => o.key)).toEqual(["media/one"]);
    await a.delete(["media/one"]);
    expect(await a.head("media/one")).toBeNull();
    expect(await b.head("media/one")).not.toBeNull();
    await b.delete("media/one");
  });
});
