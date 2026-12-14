// A bucket in memory with R2's interface, as these tests read it (put, get, head, delete, list by
// prefix a page of 1,000 at a time, keys in order), for the suites that hand a bucket to the code
// under test (media, record files, screens and their versions, video, a deployed product's
// definition). The suites moved to Node in stage 68 step 2 with no local R2; stage 68 step 9 puts
// files on S3 and gives these suites the S3 store on MinIO in its place. What is under test here is
// what core does with its files, not the bucket.

interface Kept {
  bytes: Uint8Array;
  contentType?: string;
  uploaded: Date;
}

const LIST_LIMIT = 1000;

async function bytesOf(value: unknown): Promise<Uint8Array> {
  if (value === null || value === undefined) return new Uint8Array();
  if (typeof value === "string") return new TextEncoder().encode(value);
  if (value instanceof Uint8Array) return value.slice();
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(
      value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength),
    );
  }
  return new Uint8Array(await new Response(value as BodyInit).arrayBuffer());
}

function objectOf(key: string, kept: Kept) {
  return {
    key,
    size: kept.bytes.byteLength,
    uploaded: kept.uploaded,
    httpMetadata: kept.contentType ? { contentType: kept.contentType } : {},
    customMetadata: {},
  };
}

function bodyOf(key: string, kept: Kept) {
  const bytes = kept.bytes.slice();
  return {
    ...objectOf(key, kept),
    get body() {
      return new Response(bytes).body as ReadableStream;
    },
    bodyUsed: false,
    arrayBuffer: async () => bytes.buffer.slice(0) as ArrayBuffer,
    bytes: async () => bytes.slice(),
    text: async () => new TextDecoder().decode(bytes),
    json: async () => JSON.parse(new TextDecoder().decode(bytes)),
    blob: async () => new Blob([bytes]),
  };
}

/** An empty bucket. */
export function localBucket(): R2Bucket {
  const objects = new Map<string, Kept>();
  const bucket = {
    async put(
      key: string,
      value: unknown,
      options?: { httpMetadata?: { contentType?: string } | Headers },
    ) {
      const meta = options?.httpMetadata;
      const contentType = meta instanceof Headers ? meta.get("content-type") : meta?.contentType;
      const kept: Kept = {
        bytes: await bytesOf(value),
        ...(contentType ? { contentType } : {}),
        uploaded: new Date(),
      };
      objects.set(key, kept);
      return objectOf(key, kept);
    },
    async get(key: string) {
      const kept = objects.get(key);
      return kept ? bodyOf(key, kept) : null;
    },
    async head(key: string) {
      const kept = objects.get(key);
      return kept ? objectOf(key, kept) : null;
    },
    async delete(keys: string | string[]) {
      for (const key of Array.isArray(keys) ? keys : [keys]) objects.delete(key);
    },
    async list(options: { prefix?: string; cursor?: string; limit?: number } = {}) {
      const prefix = options.prefix ?? "";
      const limit = Math.min(options.limit ?? LIST_LIMIT, LIST_LIMIT);
      const after = options.cursor ?? "";
      const keys = [...objects.keys()]
        .filter((key) => key.startsWith(prefix) && key > after)
        .sort();
      const page = keys.slice(0, limit);
      const truncated = keys.length > limit;
      return {
        objects: page.map((key) => objectOf(key, objects.get(key) as Kept)),
        truncated,
        ...(truncated ? { cursor: page[page.length - 1] } : {}),
        delimitedPrefixes: [],
      };
    },
  };
  return bucket as unknown as R2Bucket;
}
