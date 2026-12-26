// The phones the business's own app is signed in on (stage 148, ADR 2080). One row per device
// session: the session says whose phone it is, so signing out, ending the session, an idle one
// running out, erasing the account and merging two people each decide who is told, with no second
// rule here. A token names one app on one phone: registering it again moves it to the session that
// asked, so a phone handed to someone else stops showing the last person's alerts.
//
// The token is read here and by the senders only. It is never in an answer, an export, the audit,
// a log or anything an AI reads.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { sha256Hex } from "@composable-os/db/digest";
import type { Kysely } from "kysely";
import { loadDeviceSessionIdleDays } from "../http/tokens.ts";
import { newId } from "../ids.ts";

type Db = Kysely<CoreDatabase>;

/** The push gatekeeper's one resource: the business's own app. */
export const PUSH_APP_URL = "push://app";
/** The most phones one account is told on, the most lately used first. */
const PHONES_MAX = 20;

export type PhonePlatform = "ios" | "android";

/** One phone to send to. `token` goes to the gatekeeper and nowhere else. */
export interface Phone {
  id: string;
  platform: PhonePlatform;
  token: string;
}

export type PhoneOwner = { person: string } | { user: string };

/** The org push connection and its bound app, or null when alerts are not set up here. */
export async function pushTarget(
  db: Db,
): Promise<{ connectionId: string; resource: string } | null> {
  const rows = await db
    .selectFrom("core_integration_connection")
    .select(["id", "resources"])
    .where("vendor", "=", "push")
    .where("scope", "=", "org")
    .where("status", "=", "active")
    .orderBy("created_at")
    .limit(5)
    .execute();
  for (const row of rows) {
    try {
      const resources = jsonColumn(row.resources) as { key?: unknown; pattern?: unknown }[];
      const bound = Array.isArray(resources)
        ? resources.find((r) => r.pattern === PUSH_APP_URL && typeof r.key === "string")
        : undefined;
      if (bound) return { connectionId: row.id, resource: bound.key as string };
    } catch {}
  }
  return null;
}

/** The phones `owner` is signed in on now: an active account, a session still in its idle period. */
export async function phonesOf(db: Db, owner: PhoneOwner, now: string): Promise<Phone[]> {
  const idleDays = await loadDeviceSessionIdleDays(db);
  const since = new Date(Date.parse(now) - idleDays * 86_400_000).toISOString();
  const phones = db
    .selectFrom("core_push_device as d")
    .innerJoin("core_device_session as s", "s.id", "d.session_id")
    .where("s.last_used_at", ">", since)
    .orderBy("s.last_used_at", "desc")
    .orderBy("d.id")
    .limit(PHONES_MAX);
  const rows =
    "person" in owner
      ? await phones
          .innerJoin("core_customer as c", "c.id", "s.customer_id")
          .where("c.person_id", "=", owner.person)
          .where("c.status", "=", "active")
          .select(["d.id", "d.platform", "d.token"])
          .execute()
      : await phones
          .innerJoin("core_user as u", "u.id", "s.user_id")
          .where("u.id", "=", owner.user)
          .where("u.deactivated_at", "is", null)
          .select(["d.id", "d.platform", "d.token"])
          .execute();
  return rows;
}

const hashOf = (platform: PhonePlatform, token: string) => sha256Hex(`${platform}:${token}`);

/**
 * The statements that remember the phone `session` is on, for the operation's batch: the session's
 * old token goes, and so does the token's old session (a phone now signed in as someone else).
 */
export async function registerPhoneStatements(
  db: Db,
  input: { session: string; platform: PhonePlatform; token: string; appVersion: string | null },
  now: string,
) {
  const token_hash = await hashOf(input.platform, input.token);
  const values = {
    session_id: input.session,
    platform: input.platform,
    token: input.token,
    token_hash,
    app_version: input.appVersion,
    seen_at: now,
  };
  return [
    db
      .deleteFrom("core_push_device")
      .where("token_hash", "=", token_hash)
      .where("session_id", "!=", input.session),
    db
      .insertInto("core_push_device")
      .values({ id: newId("pushDevice"), created_at: now, ...values })
      .onConflict((oc) => oc.column("session_id").doUpdateSet(values)),
  ] as const;
}

/** Forgets phones the provider says no longer have the app, unless they registered again since. */
export async function forgetPhones(db: Db, phones: readonly Phone[]): Promise<void> {
  for (const phone of phones) {
    await db
      .deleteFrom("core_push_device")
      .where("id", "=", phone.id)
      .where("token", "=", phone.token)
      .execute();
  }
}
