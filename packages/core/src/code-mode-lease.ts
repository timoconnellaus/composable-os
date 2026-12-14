// Code Mode's one script per user at a time (ADR 0042, ADR 0043; ADR 1310 decision 20): a lease
// row in the client's schema (`core_code_mode_lease`, migration 1920), in place of the
// CodeModeGate Durable Object (stage 68 step 4). A user holds at most one lease. Acquiring is one
// statement: insert the lease, or replace it once it has expired, and return its token or nothing.
// No lock is held between statements. A lease ends on its own at its expiry (the script's timeout
// plus a margin), so a run that crashed locks nobody out. The per-user rate limit is separate
// (CODE_MODE_RATE_LIMIT).
import type { CrmDb } from "@composable-os/db";
import { sql } from "kysely";

/** A lease token for `userId`, or null while another of their runs holds an unexpired lease. */
export async function acquireCodeModeLease(
  db: CrmDb,
  userId: string,
  ttlMs: number,
  now: number = Date.now(),
): Promise<string | null> {
  const token = crypto.randomUUID();
  const at = new Date(now).toISOString();
  const until = new Date(now + ttlMs).toISOString();
  const { rows } = await sql<{ token: string }>`
    INSERT INTO core_code_mode_lease (user_id, token, expires_at)
    VALUES (${userId}, ${token}, ${until}::timestamptz)
    ON CONFLICT (user_id) DO UPDATE SET token = excluded.token, expires_at = excluded.expires_at
    WHERE core_code_mode_lease.expires_at <= ${at}::timestamptz
    RETURNING token`.execute(db.query);
  return rows[0]?.token === token ? token : null;
}

/** Ends `userId`'s lease if it is still `token`'s (an expired one replaced since is left alone). */
export async function releaseCodeModeLease(
  db: CrmDb,
  userId: string,
  token: string,
): Promise<void> {
  await db.query
    .deleteFrom("core_code_mode_lease")
    .where("user_id", "=", userId)
    .where("token", "=", token)
    .execute();
}
