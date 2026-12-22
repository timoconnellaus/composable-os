import type { Migration } from "@composable-os/db";

declare global {
  namespace Cloudflare {
    interface Env {
      TEST_MIGRATIONS: Migration[];
      /** The fake SES behind the email-send module (test/fake-ses.ts, test/node/setup.ts). */
      TEST_EMAIL_OUTBOX: {
        list(): Promise<{ from: string; to: string[]; subject: string; text?: string }[]>;
        failNext(code: string, status?: number): void;
      };
    }
  }
  // Vite's glob import, as same-issues.test.ts uses it (source text of the fixture extensions).
  interface ImportMeta {
    glob<T>(
      pattern: string,
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, T>;
  }
}
