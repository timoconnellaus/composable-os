declare global {
  /** Vite's glob import: the test that reads the Workers' source (secrets-unreachable). */
  interface ImportMeta {
    glob<T = unknown>(
      pattern: string,
      options: { query?: string; import?: string; eager: true },
    ): Record<string, T>;
  }

  namespace Cloudflare {
    interface Env {
      BLOBS: R2Bucket;
      EXPORTS: R2Bucket;
      OAUTH_KV: KVNamespace;
      WORKER_ENV_NAMES: string[];
      TEST_PROPS_KEY: string;
      /** Empty Durable Objects, for what a client may reach of a namespace (testing/vitest.ts). */
      PROBE: DurableObjectNamespace;
      /** The local Postgres (testing/postgres-url.ts). */
      HYPERDRIVE: Hyperdrive;
    }
  }
}

declare module "vitest" {
  interface ProvidedContext {
    /** The Postgres suites' database through a slow proxy (testing/postgres-global-setup.ts). */
    slowPostgresUrl: string;
  }
}

export {};
