// The host's file store (stage 68 step 9, ADR 1310 decision 9): what the code reads as `BLOBS` and
// the operator's `EXPORTS`. It is the part of a bucket the code uses, in the shapes Cloudflare's
// R2 binding gave, so every caller is unchanged: on the Node host it is S3 (s3-bucket.ts, MinIO
// locally), one bucket per fleet with a key prefix per client (client-bindings.ts). Until stage 68
// step 11 moves the last suites off the Workers pool, the pool's R2 binding is one of these too.

/** What a stored file says about itself. */
export interface BucketObject {
  key: string;
  size: number;
  etag: string;
  uploaded: Date;
  httpMetadata?: { contentType?: string } | undefined;
  customMetadata?: Record<string, string> | undefined;
}

/** A stored file with its bytes, read once. */
export interface BucketObjectBody extends BucketObject {
  readonly body: ReadableStream;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
  json<T>(): Promise<T>;
}

/** What a file is written from. */
export type BucketValue = ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob | null;

export interface BucketPutOptions {
  httpMetadata?: { contentType?: string };
  customMetadata?: Record<string, string>;
}

export interface BucketListOptions {
  prefix?: string;
  cursor?: string;
  /** At most 1,000. */
  limit?: number;
  delimiter?: string;
  startAfter?: string;
  /** Asks for each object's metadata, which the S3 store always returns. */
  include?: ("httpMetadata" | "customMetadata")[];
}

/** A page of a listing: `cursor` asks for the next while `truncated`. */
export interface BucketListing {
  objects: BucketObject[];
  delimitedPrefixes: string[];
  truncated: boolean;
  cursor?: string;
}

export interface Bucket {
  head(key: string): Promise<BucketObject | null>;
  get(key: string): Promise<BucketObjectBody | null>;
  put(key: string, value: BucketValue, options?: BucketPutOptions): Promise<BucketObject | null>;
  /** Deletes the keys; a key that is not there is no error. */
  delete(keys: string | string[]): Promise<void>;
  list(options?: BucketListOptions): Promise<BucketListing>;
}
