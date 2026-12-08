// Local development and the e2e suite on Postgres (stage 67 step 12), behind a switch until the
// switch to Postgres (step 14): `COS_DEV_DATABASE=postgres pnpm dev`. Unset (or "d1"), nothing here
// changes anything and local dev runs on the local D1 as before.
//
// On Postgres the app and the runner are a single-client host told so by plain vars
// (COS_DATABASE = "postgres", COS_SCHEMA = the client's schema) with a Hyperdrive binding named
// HYPERDRIVE, whose local connection string is the shared local container (scripts/postgres.mjs).
// Only `vite dev` adds them (vite.config.ts): the committed wrangler.jsonc, which the release
// manifest is built from, is unchanged. scripts/dev-postgres.mjs makes the schema.
import { createHash } from "node:crypto";
import { basename, resolve } from "node:path";

/** The switch: "postgres" runs local dev and the e2e suite on Postgres; unset or "d1", on D1. */
export const DEV_DATABASE_SWITCH = "COS_DEV_DATABASE";

/** The schema a dev server uses, when set (the e2e server sets its own; scripts/dev-postgres.mjs). */
export const DEV_SCHEMA_VARIABLE = "COS_DEV_SCHEMA";

/** The e2e dev server's port: E2E_PORT, else 5179 (playwright.config.ts; its schema is named for it). */
export function e2ePort(env: Env): number {
  return Number(env.E2E_PORT ?? 5179);
}

/** The local container's database (scripts/postgres.mjs; packages/db/testing/postgres-url.ts). */
export const LOCAL_POSTGRES_URL = "postgres://postgres:postgres@127.0.0.1:54329/cos";

type Env = Readonly<Record<string, string | undefined>>;

/** Which database local dev runs on, from the switch; anything but "postgres", "d1" or unset fails. */
export function devDatabase(env: Env): "d1" | "postgres" {
  const value = (env[DEV_DATABASE_SWITCH] ?? "").trim().toLowerCase();
  if (value === "" || value === "d1") return "d1";
  if (value === "postgres") return "postgres";
  throw new Error(`${DEV_DATABASE_SWITCH} is "${value}": use "postgres", or leave it unset for D1`);
}

/** Where local dev's Postgres is: COS_POSTGRES_URL (CI's service container), else the container. */
export function devPostgresUrl(env: Env): string {
  return env.COS_POSTGRES_URL || LOCAL_POSTGRES_URL;
}

/**
 * The schema of one checkout's local dev ("dev") or e2e run ("e2e", with its port), in the
 * container every worktree on the machine shares: named after the checkout's folder and a hash of
 * its whole path, so two worktrees (or two e2e runs on different ports) never meet, and never a
 * test file's schema or a fleet client's (`c_…`). At most 63 characters, a plain identifier.
 */
export function devSchemaName(checkout: string, purpose: "dev" | "e2e", port?: number): string {
  const path = resolve(checkout);
  const hash = createHash("sha256").update(path).digest("hex").slice(0, 8);
  const tail = `_${hash}${purpose === "e2e" && port !== undefined ? `_${Math.trunc(port)}` : ""}`;
  const folder =
    basename(path)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "checkout";
  return `cos_${purpose}_${folder.slice(0, 63 - `cos_${purpose}_`.length - tail.length)}${tail}`;
}

/** The part of a Worker's config this changes (the Vite plugin's resolved config). */
interface WorkerConfig {
  vars?: Record<string, unknown>;
  d1_databases?: { binding: string }[];
  hyperdrive?: { binding: string; id: string; localConnectionString?: string }[];
}

/**
 * Makes a Worker's dev config a single-client host on Postgres, in place: the Hyperdrive binding
 * to `url`, COS_DATABASE and COS_SCHEMA, and no D1 `DB` (so nothing reads the local D1 by
 * mistake; the builder's preview copy, DRAFT_DB, stays D1 until step 11 gives Postgres one).
 * In place, because the plugin merges a returned config into the file's with arrays added together.
 */
export function applyDevPostgres(config: WorkerConfig, target: { url: string; schema: string }) {
  config.d1_databases = (config.d1_databases ?? []).filter((d1) => d1.binding !== "DB");
  config.hyperdrive = [
    ...(config.hyperdrive ?? []).filter((binding) => binding.binding !== "HYPERDRIVE"),
    { binding: "HYPERDRIVE", id: "local-dev", localConnectionString: target.url },
  ];
  config.vars = { ...config.vars, COS_DATABASE: "postgres", COS_SCHEMA: target.schema };
}

/** Local dev's Postgres target from the environment, or null on D1 (the switch off). */
export function devPostgresTarget(
  env: Env,
  checkout: string,
): { url: string; schema: string } | null {
  if (devDatabase(env) !== "postgres") return null;
  return {
    url: devPostgresUrl(env),
    schema: env[DEV_SCHEMA_VARIABLE] || devSchemaName(checkout, "dev"),
  };
}
