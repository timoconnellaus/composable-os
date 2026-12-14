// The MCP OAuth provider's store (ADR 0021, ADR 0032; stage 68 step 4): `core_oauth_kv` in the
// client's schema (migration 1920), in place of the OAUTH_KV namespace. The same library
// (`@cloudflare/workers-oauth-provider`) keeps running; it is handed this object, which has the
// methods of a key-value namespace it uses (get, put, delete, list) with their meaning:
// - a key past its expiry reads as absent and is not listed; `sweepOAuthStore` deletes it (daily);
// - `put` takes `expiration` (seconds since the epoch) or `expirationTtl` (seconds from now) and
//   `metadata`, which a listing returns with the key;
// - `list` is in key order (bytes), by prefix, at most `limit` (1,000) a page, with a cursor.
// The client's schema keeps a client's keys apart, so no key carries a client prefix, and a
// builder's draft has its own copy of the table.
import type { CrmDb } from "@composable-os/db";
import { sql } from "kysely";

/** The most keys a page of `list` holds, as a key-value namespace's. */
export const OAUTH_STORE_LIST_LIMIT = 1000;

export interface OAuthStorePutOptions {
  /** When the key expires, in seconds since the epoch. */
  expiration?: number;
  /** How long the key lives, in seconds from now. */
  expirationTtl?: number;
  metadata?: unknown;
}

export interface OAuthStoreListOptions {
  prefix?: string | null;
  limit?: number;
  cursor?: string | null;
}

export interface OAuthStoreKey {
  name: string;
  /** Seconds since the epoch. */
  expiration?: number;
  metadata?: unknown;
}

export type OAuthStoreList =
  | { keys: OAuthStoreKey[]; list_complete: false; cursor: string }
  | { keys: OAuthStoreKey[]; list_complete: true };

type GetType = "text" | "json";

/** The subset of a key-value namespace the OAuth library calls. */
export interface OAuthStore {
  get(key: string, options?: GetType | { type?: GetType }): Promise<unknown>;
  put(key: string, value: string, options?: OAuthStorePutOptions): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: OAuthStoreListOptions): Promise<OAuthStoreList>;
}

const iso = (ms: number) => new Date(ms).toISOString();

/** The OAuth library's store over the client's `core_oauth_kv`. `clock` is milliseconds. */
export function oauthStore(db: CrmDb, clock: () => number = Date.now): OAuthStore {
  return {
    async get(key, options) {
      const type = (typeof options === "string" ? options : options?.type) ?? "text";
      const row = await db.query
        .selectFrom("core_oauth_kv")
        .select("value")
        .where("key", "=", key)
        .where((eb) => eb.or([eb("expires_at", "is", null), eb("expires_at", ">", iso(clock()))]))
        .executeTakeFirst();
      if (!row) return null;
      // The value is text (the library's own JSON), not jsonb.
      const text: string = row.value;
      return type === "json" ? JSON.parse(text) : text;
    },

    async put(key, value, options = {}) {
      if (typeof value !== "string") throw new TypeError("the OAuth store keeps text values");
      const expiresAt =
        options.expiration !== undefined
          ? iso(options.expiration * 1000)
          : options.expirationTtl !== undefined
            ? iso(clock() + options.expirationTtl * 1000)
            : null;
      const metadata = options.metadata === undefined ? null : JSON.stringify(options.metadata);
      await db.query
        .insertInto("core_oauth_kv")
        .values({ key, value, metadata, expires_at: expiresAt })
        .onConflict((oc) =>
          oc.column("key").doUpdateSet({ value, metadata, expires_at: expiresAt }),
        )
        .execute();
    },

    async delete(key) {
      await db.query.deleteFrom("core_oauth_kv").where("key", "=", key).execute();
    },

    async list(options = {}) {
      const prefix = options.prefix ?? "";
      const limit = Math.min(
        Math.max(1, options.limit ?? OAUTH_STORE_LIST_LIMIT),
        OAUTH_STORE_LIST_LIMIT,
      );
      let query = db.query
        .selectFrom("core_oauth_kv")
        .select(["key", "metadata", "expires_at"])
        .where((eb) => eb.or([eb("expires_at", "is", null), eb("expires_at", ">", iso(clock()))]))
        .orderBy("key")
        .limit(limit + 1);
      // Not LIKE, so a `%` or `_` in the prefix is literal.
      if (prefix) query = query.where(sql<boolean>`starts_with(key, ${prefix})`);
      if (options.cursor) query = query.where("key", ">", options.cursor);
      const rows = await query.execute();
      const page = rows.slice(0, limit);
      const keys = page.map((row): OAuthStoreKey => {
        const key: OAuthStoreKey = { name: row.key };
        if (row.expires_at) key.expiration = Math.floor(Date.parse(row.expires_at) / 1000);
        // jsonb: read back as the value it holds.
        if (row.metadata !== null && row.metadata !== undefined) key.metadata = row.metadata;
        return key;
      });
      const last = page[page.length - 1];
      return rows.length > limit && last
        ? { keys, list_complete: false, cursor: last.key }
        : { keys, list_complete: true };
    },
  };
}

/** Deletes the store's expired keys (the daily maintenance). Returns how many. */
export async function sweepOAuthStore(db: CrmDb, now: number = Date.now()): Promise<number> {
  const result = await db.query
    .deleteFrom("core_oauth_kv")
    .where("expires_at", "<=", iso(now))
    .executeTakeFirst();
  return Number(result.numDeletedRows ?? 0n);
}
