import type { CrmDb, Migration } from "@composable-os/db";

declare global {
  /**
   * Vite's glob import: the test that reads the source (visibility-one-seam), and every pack the
   * release carries (release-packs.ts).
   */
  interface ImportMeta {
    glob<T = unknown>(
      pattern: string,
      options: { query?: string; import?: string; eager: true },
    ): Record<string, T>;
  }

  namespace Cloudflare {
    interface Env {
      /** The test file's schema's handle (@composable-os/db/testing postgres-env-db.ts). */
      DB: CrmDb;
      TEST_MIGRATIONS: Migration[];
      /** The local Postgres. */
      HYPERDRIVE: Hyperdrive;
    }
  }
}
