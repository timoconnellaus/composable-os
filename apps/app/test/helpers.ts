// Small helpers several app tests share.
import type { Principal } from "@composable-os/auth";
import type { Tokens } from "@composable-os/client";
import { rawSql } from "./database.ts";

/** The staff user `principal` signs in as, made an admin (once, however many tests ask). */
export async function ensureAdmin(principal: Principal) {
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, TRUE, ?, ?) ON CONFLICT (id) DO NOTHING",
    principal.userId,
    principal.name,
    principal.email,
    now,
    now,
  );
  await rawSql.run("UPDATE core_user SET role = 'admin' WHERE id = ?", principal.userId);
}

/** A token store held in memory, as an app's secure storage would hold it; `peek` reads it. */
export function memoryStore() {
  let saved: Tokens | null = null;
  return {
    load: async () => saved,
    save: async (tokens: Tokens | null) => {
      saved = tokens;
    },
    peek: () => saved,
  };
}
