// Whether a ticket's caller still stands (stage 83 step 1, ADR 1030): the live room asks before it
// tells a socket anything, so a signed-out session, a deactivated account or a revoked device
// stops hearing "changed" at the next message, not when its ticket lapses.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { LiveCaller } from "./ticket.ts";

/** A native app's session id (`core_device_session`), as `origin.sessionId` carries it. */
const DEVICE_SESSION = /^dvs_/;

export async function liveCallerStands(
  db: Kysely<CoreDatabase>,
  caller: LiveCaller,
): Promise<boolean> {
  if (caller.kind === "device") {
    const device = await db
      .selectFrom("core_device")
      .select(["revoked_at", "claimed_at"])
      .where("id", "=", caller.id)
      .executeTakeFirst();
    return Boolean(device?.claimed_at) && !device?.revoked_at;
  }
  if (caller.kind === "staff") {
    const user = await db
      .selectFrom("core_user")
      .select(["deactivated_at"])
      .where("id", "=", caller.id)
      .executeTakeFirst();
    if (!user || user.deactivated_at) return false;
    if (caller.session && DEVICE_SESSION.test(caller.session)) {
      const session = await db
        .selectFrom("core_device_session")
        .select("id")
        .where("id", "=", caller.session)
        .where("user_id", "=", caller.id)
        .executeTakeFirst();
      return Boolean(session);
    }
    return true;
  }
  const account = await db
    .selectFrom("core_customer")
    .select(["status"])
    .where("id", "=", caller.id)
    .executeTakeFirst();
  if (account?.status !== "active") return false;
  if (!caller.session) return true;
  const session = DEVICE_SESSION.test(caller.session)
    ? await db
        .selectFrom("core_device_session")
        .select("id")
        .where("id", "=", caller.session)
        .where("customer_id", "=", caller.id)
        .executeTakeFirst()
    : await db
        .selectFrom("core_customer_session")
        .select("id")
        .where("id", "=", caller.session)
        .where("customer_id", "=", caller.id)
        .executeTakeFirst();
  return Boolean(session);
}
