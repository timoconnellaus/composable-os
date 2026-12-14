// The file store on S3 (stage 68 step 9, ADR 1310 decision 9): one bucket per fleet, reached with
// the AWS SDK, its credentials the box's role (the SDK's default chain; locally MinIO's keys from
// the environment), the region a setting. A client's files are a key prefix in it
// (client-bindings.ts keeps them apart), as they were in R2. Deletes go 1,000 keys a call. No
// signed links: files and media are served through the host.
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  type GetObjectCommandOutput,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type {
  Bucket,
  BucketListing,
  BucketObject,
  BucketObjectBody,
  BucketPutOptions,
  BucketValue,
} from "./bucket.ts";

export interface S3BucketSettings {
  /** The fleet's bucket. */
  bucket: string;
  region: string;
  /** Another S3 than AWS's (MinIO locally), addressed by path. */
  endpoint?: string | undefined;
  /** Keys of the store's own, for MinIO; unset, the SDK's chain (the box's role). */
  credentials?: { accessKeyId: string; secretAccessKey: string } | undefined;
}

/** The most keys S3 deletes in one call. */
export const S3_DELETE_BATCH = 1000;

function notFound(error: unknown): boolean {
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e?.name === "NotFound" || e?.name === "NoSuchKey" || e?.$metadata?.httpStatusCode === 404;
}

/** An ETag as R2 gave it: without S3's quotes. */
function bareEtag(etag: string | undefined): string {
  return (etag ?? "").replace(/^"|"$/g, "");
}

async function bytesOf(value: BucketValue): Promise<Uint8Array | string> {
  if (value === null) return new Uint8Array();
  if (typeof value === "string") return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (value instanceof Blob) return new Uint8Array(await value.arrayBuffer());
  // A stream of unknown length: S3 needs the length, and the host's files are bounded.
  return new Uint8Array(await new Response(value).arrayBuffer());
}

/** The fleet's bucket on S3. */
export function s3Bucket(settings: S3BucketSettings, client?: S3Client): Bucket {
  const s3 =
    client ??
    new S3Client({
      region: settings.region,
      ...(settings.endpoint ? { endpoint: settings.endpoint, forcePathStyle: true } : {}),
      ...(settings.credentials ? { credentials: settings.credentials } : {}),
    });
  const Bucket = settings.bucket;

  const described = (
    key: string,
    head: {
      ContentLength?: number | undefined;
      ETag?: string | undefined;
      LastModified?: Date | undefined;
      ContentType?: string | undefined;
      Metadata?: Record<string, string> | undefined;
    },
  ): BucketObject => ({
    key,
    size: head.ContentLength ?? 0,
    etag: bareEtag(head.ETag),
    uploaded: head.LastModified ?? new Date(0),
    httpMetadata: head.ContentType ? { contentType: head.ContentType } : {},
    customMetadata: head.Metadata ?? {},
  });

  return {
    async head(key) {
      try {
        return described(key, await s3.send(new HeadObjectCommand({ Bucket, Key: key })));
      } catch (error) {
        if (notFound(error)) return null;
        throw error;
      }
    },

    async get(key) {
      let got: GetObjectCommandOutput;
      try {
        got = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
      } catch (error) {
        if (notFound(error)) return null;
        throw error;
      }
      const source = got.Body;
      if (!source) throw new Error(`S3 returned no body for ${key}`);
      let used = false;
      const take = () => {
        if (used) throw new TypeError("The file's body has been read already");
        used = true;
      };
      const bytes = async () => {
        take();
        return source.transformToByteArray();
      };
      const object: BucketObjectBody = {
        ...described(key, got),
        get body() {
          take();
          return source.transformToWebStream() as ReadableStream;
        },
        arrayBuffer: async () => {
          const b = await bytes();
          return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
        },
        text: async () => new TextDecoder().decode(await bytes()),
        json: async <T>() => JSON.parse(new TextDecoder().decode(await bytes())) as T,
      };
      return object;
    },

    async put(key, value, options?: BucketPutOptions) {
      const body = await bytesOf(value);
      const contentType = options?.httpMetadata?.contentType;
      const put = await s3.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body: body,
          ...(contentType ? { ContentType: contentType } : {}),
          ...(options?.customMetadata ? { Metadata: options.customMetadata } : {}),
        }),
      );
      const size =
        typeof body === "string" ? new TextEncoder().encode(body).byteLength : body.byteLength;
      return {
        key,
        size,
        etag: bareEtag(put.ETag),
        uploaded: new Date(),
        httpMetadata: contentType ? { contentType } : {},
        customMetadata: options?.customMetadata ?? {},
      };
    },

    async delete(keys) {
      const all = [...new Set(Array.isArray(keys) ? keys : [keys])];
      for (let at = 0; at < all.length; at += S3_DELETE_BATCH) {
        const batch = all.slice(at, at + S3_DELETE_BATCH);
        const done = await s3.send(
          new DeleteObjectsCommand({
            Bucket,
            Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
          }),
        );
        const failed = done.Errors?.filter((e) => e.Code !== "NoSuchKey") ?? [];
        if (failed.length) {
          throw new Error(
            `S3 refused to delete ${failed.length} of ${batch.length} files: ${failed[0]?.Code} ${failed[0]?.Message ?? ""}`.trim(),
          );
        }
      }
    },

    async list(options = {}): Promise<BucketListing> {
      const listed = await s3.send(
        new ListObjectsV2Command({
          Bucket,
          ...(options.prefix ? { Prefix: options.prefix } : {}),
          ...(options.cursor ? { ContinuationToken: options.cursor } : {}),
          ...(options.limit !== undefined ? { MaxKeys: Math.min(options.limit, 1000) } : {}),
          ...(options.delimiter ? { Delimiter: options.delimiter } : {}),
          ...(options.startAfter ? { StartAfter: options.startAfter } : {}),
        }),
      );
      const objects = (listed.Contents ?? []).flatMap((o) =>
        o.Key
          ? [
              {
                key: o.Key,
                size: o.Size ?? 0,
                etag: bareEtag(o.ETag),
                uploaded: o.LastModified ?? new Date(0),
              },
            ]
          : [],
      );
      const delimitedPrefixes = (listed.CommonPrefixes ?? []).flatMap((p) =>
        p.Prefix ? [p.Prefix] : [],
      );
      return listed.IsTruncated && listed.NextContinuationToken
        ? { objects, delimitedPrefixes, truncated: true, cursor: listed.NextContinuationToken }
        : { objects, delimitedPrefixes, truncated: false };
    },
  };
}
