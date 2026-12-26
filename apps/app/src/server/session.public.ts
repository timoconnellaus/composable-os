// Server functions anonymous callers may use (see PUBLIC_SERVER_FN_FILE in identity.ts).

import {
  awaitingFirstUser,
  createIdentityProvider,
  firstAdminByLink,
  signInMethods,
} from "@composable-os/auth";
import {
  aiOff,
  holdsPermission,
  loadStaffRights,
  loadSupportGrant,
  productHasBuild,
  resolveActingUser,
  SUPPORT_EMAIL_DOMAIN,
  setupGate,
  sideMenuOn,
} from "@composable-os/core";
import type { CrmDb } from "@composable-os/db";
import { createServerFn } from "@tanstack/react-start";
import { NAV_PERMISSIONS } from "../lib/nav-permissions.ts";
import { requestEnv } from "./request-env.ts";

/**
 * The signed-in Principal (or null), the CRM user it acts as (id and role, so the UI can hide
 * admin-only screens; operations still enforce permissions) and how to sign out. The identity
 * middleware has already resolved the Principal for this request; route guards call this on
 * every navigation.
 */
export const getSession = createServerFn({ method: "GET" }).handler(async ({ context }) => {
  const provider = createIdentityProvider(requestEnv());
  const principal = context.principal ?? null;
  const db = requestEnv().DB;
  const user = principal ? await resolveActingUser(db, principal) : null;
  // A fixed-role account (ADR 0436) gets the admin's small shell: its screens, its account, sign
  // out (stage 47, ADR 0660). Read from the account here, by the host, on every navigation; a
  // page that showed the full shell anyway would have every call it made refused by the host.
  const rights = user ? await loadStaffRights(db.query, user.id) : null;
  const packRole = rights?.packRole ?? null;
  const ai = !aiOff(requestEnv() as { COS_AI?: string });
  const setup = user?.role === "admin" ? await setupFor(db) : { open: false, screen: false };
  return {
    principal,
    user: user ? { id: user.id, role: user.role } : null,
    packRole: packRole ? { name: packRole.name, label: packRole.label } : null,
    // The nav items' permissions (NAV_PERMISSIONS) the account holds, so the shell offers only the
    // sections it may open (the Inbox needs `inbox:read`). A pack role replaces the account's role
    // and grants (ADR 0436): it holds none of them.
    navPermissions:
      user && rights && !packRole
        ? NAV_PERMISSIONS.filter((p) => holdsPermission(user, rights.grants, p))
        : [],
    // Build (ADR 1090) is for the owner and admins of a business whose product has it (ADR 1420):
    // the frame draws its Build link from this, and `/build` is not found without it. Decided
    // here, by the host; the `build.*` operations refuse the same.
    // The builder is a chat with a model: without AI there is no Build.
    build: user?.role === "admin" && !packRole && productHasBuild() && ai,
    // Whether AI is on here (ADR 1800): the shell hides every way into it when not. The server
    // refuses the same, whatever a page shows.
    ai,
    // Whether the staff app has the one side menu here (ADR 2700): which frame is drawn, before the
    // menu itself is read. It opens nothing: what a person may reach is `places.mine`'s either way.
    sideMenu: user !== null && sideMenuOn(),
    // A support session (ADR 0212): the app shows a banner with when access ends.
    support: user ? await supportSession(db, user) : null,
    signOutUrl: provider.signOutUrl,
    identityProvider: provider.kind,
    // Setup (ADR 0167) opens for admins until it is completed or skipped; a product with a setup
    // screen of its own (the gym's) also while something it requires is not chosen.
    setupOpen: setup.open,
    // That screen takes the whole page, without the menu (routes/_app.tsx).
    setupScreen: setup.screen,
  };
});

/** When the user is a support user: its grant's staff email and expiry. No read for anyone else. */
async function supportSession(
  db: CrmDb,
  user: { id: string; email: string },
): Promise<{ staffEmail: string; expiresAt: string } | null> {
  if (!user.email.endsWith(`@${SUPPORT_EMAIL_DOMAIN}`)) return null;
  const userId = user.id;
  const row = await db.query
    .selectFrom("core_user")
    .select("support_grant_id")
    .where("id", "=", userId)
    .executeTakeFirst();
  if (!row?.support_grant_id) return null;
  const grant = await loadSupportGrant(db.query, row.support_grant_id);
  if (!grant?.expires_at) return null;
  return { staffEmail: grant.staff_email, expiresAt: grant.expires_at };
}

async function setupFor(db: CrmDb): Promise<{ open: boolean; screen: boolean }> {
  try {
    return await setupGate({ db: db.query });
  } catch {
    // Before migration 0161 there is no wizard.
    return { open: false, screen: false };
  }
}

/** Which sign-in methods the sign-in page should offer, and whether to create the first account. */
export const getSignInMethods = createServerFn({ method: "GET" }).handler(async () => {
  const methods = signInMethods(requestEnv());
  return {
    ...methods,
    firstAccount: methods.email && (await awaitingFirstUser(requestEnv().DB)),
    // On a host of many clients the first account is made only by the operator's setup link
    // (stage 66 step 9): the page asks for it rather than offering the form to anyone.
    firstAdminByLink: firstAdminByLink(requestEnv()),
  };
});
