import type { Migration } from "@composable-os/db";

declare global {
  /** Vite's glob import: the Postgres baseline's files (@composable-os/db/testing/postgres-baseline). */
  interface ImportMeta {
    glob<T = unknown>(
      pattern: string,
      options: { query?: string; import?: string; eager: true },
    ): Record<string, T>;
  }

  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      TEST_MIGRATIONS: Migration[];
      /** The local Postgres, in the Postgres run only (vitest.postgres.config.ts). */
      HYPERDRIVE: Hyperdrive;
    }
  }
}
