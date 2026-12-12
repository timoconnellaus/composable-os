// Resolving the authenticated Principal to the CRM user an operation acts for.
import type { CrmDb } from "@composable-os/db";
import { assertUserCapacity } from "./entitlements.ts";
import { ForbiddenError } from "./errors.ts";
import { newId } from "./ids.ts";
import { acceptInvite, inviteColumns, recordInviteAccount } from "./invites.ts";
import type { ActingUser, Role } from "./principals.ts";
import { isGrantActive, loadSupportGrant } from "./support.ts";

/** The parts of an identity-adapter Principal this needs (structurally `@composable-os/auth`'s). */
export interface PrincipalLike {
  userId: string;
  email: string;
  name: string;
}

/**
 * Finds the `core_user` row for a Principal: by id (Better Auth users), then by email
 * (case-insensitive). Cloudflare Access users have no row until their first request; one is
 * created then (`usr_` id, role member, or admin when they are the first user). A pending staff
 * invite for the address (ADR 0455) is accepted then, and the row gets its role, pack role and
 * grants instead: under Access, Access decides who gets in and the invite what they hold.
 */
export async function resolveActingUser(db: CrmDb, principal: PrincipalLike): Promise<ActingUser> {
  const email = principal.email.trim().toLowerCase();
  const columns = ["id", "email", "name", "role", "deactivated_at", "support_grant_id"] as const;
  // By id first, one row of the primary key: the OR below (with lower(email), which no index
  // holds) reads the whole table, and every staff request comes here.
  const find = async () =>
    (await db.query
      .selectFrom("core_user")
      .select(columns)
      // Extension principals (migration 0020) are never a signed-in user.
      .where("kind", "=", "human")
      .where("id", "=", principal.userId)
      .executeTakeFirst()) ??
    db.query
      .selectFrom("core_user")
      .select(columns)
      .where("kind", "=", "human")
      .where((eb) =>
        eb.or([eb("id", "=", principal.userId), eb(eb.fn("lower", ["email"]), "=", email)]),
      )
      .orderBy((eb) => eb.case().when("id", "=", principal.userId).then(0).else(1).end())
      .executeTakeFirst();

  let row = await find();
  if (!row) {
    // A hosted plan's user limit (ADR 0211) applies to Access users' first request too.
    await assertUserCapacity(db.query, 1);
    const at = new Date();
    const now = at.toISOString();
    const grant = await acceptInvite(db.query, email, at);
    const id = newId("user");
    await db.batch([
      db.query
        .insertInto("core_user")
        .values({
          id,
          name: principal.name || email,
          email,
          email_verified: true,
          image: null,
          created_at: now,
          updated_at: now,
          ...(grant ? inviteColumns(grant) : {}),
        })
        .onConflict((oc) => oc.column("email").doNothing()),
    ]);
    row = await find();
    if (grant && row) {
      // A first request racing this one made the row as a member: the invite still decides.
      if (row.id !== id) {
        await db.batch([
          db.query
            .updateTable("core_user")
            .set({ ...inviteColumns(grant), updated_at: now })
            .where("id", "=", row.id),
        ]);
        row = await find();
      }
      if (row) await recordInviteAccount(db.query, grant.inviteId, row.id);
    }
  }
  if (!row) throw new Error(`Could not resolve a user for ${email}`);
  // A deactivated person cannot act (user.deactivate, ADR 0170), whichever identity provider let
  // the request in.
  if (row.deactivated_at) throw new ForbiddenError("This account has been deactivated");
  // A support user (ADR 0212) acts only while its grant is approved and unexpired: one PK read,
  // for support users only, so a revoke or expiry bites on the very next request.
  if (row.support_grant_id) {
    const grant = await loadSupportGrant(db.query, row.support_grant_id);
    if (!isGrantActive(grant)) throw new ForbiddenError("This support access has ended");
  }
  return { id: row.id, email: row.email, name: row.name, role: row.role as Role };
}

/**
 * The user system-run operations act as (the scheduled Trash purge). It is not a `core_user` row,
 * so it never appears in user lists and cannot sign in; the audit log records its id, `system`.
 * Only trusted server code (a Worker's scheduled handler) may use it, always with actor
 * `automation` and origin surface `system`.
 */
export const SYSTEM_USER: ActingUser = Object.freeze({
  id: "system",
  email: "system@crm.invalid",
  name: "System",
  role: "admin",
});

/**
 * The user id a row's `updated_by` (a reference to core_user) keeps for `user`: null for the
 * system user, who has no row (a product's setup sets settings as it, stage 91).
 */
export function rowUserId(user: Pick<ActingUser, "id">): string | null {
  return user.id === SYSTEM_USER.id ? null : user.id;
}
