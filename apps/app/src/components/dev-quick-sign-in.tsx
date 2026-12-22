// One-click sign-in for local development (`pnpm dev` only): on the sign-in page, a button per
// staff account a reviewer wants to see the app as, the admin and a coach. The buttons' names say
// "Admin" and "Coach", never "Sign in", which the page's own button is found by.
//
// It is never in a release. The sign-in page imports this module only behind
// `import.meta.env.DEV`, which `vite build` replaces with false, so the build drops the import and
// this file, its accounts and their passwords with it (scripts/check-dev-only-absent.mjs, run by
// `test:built`, fails a build that holds any of them). It shows only on a local hostname too, or on
// a tunnel's hostname the person running `pnpm dev` names in VITE_COS_DEV_QUICK_SIGN_IN_HOSTS
// (comma-separated), to reach their own dev server from a phone.
//
// It holds no authority of its own: no server route, no cookie of its own making. Each account is
// made and signed in exactly as the e2e suite makes and signs in its own (e2e/global-setup.ts,
// e2e/helpers.ts `staffAccount`): Better Auth's sign-up, which local dev opens with
// AUTH_ALLOW_SIGNUP=true (scripts/dev-setup.mjs), then its email sign-in; and a coach is given the
// coach role by the admin with user.setPackRole, the operation Settings → Users calls.
import { Button } from "@composable-os/ui/components/button";
import { FieldError } from "@composable-os/ui/components/field";
import { useState } from "react";
import { TEST_USER } from "../../e2e/test-user.ts";
import { authClient } from "../lib/auth-client.ts";
import { callOp } from "../lib/operations.ts";

/** The admin: the e2e suite's own test user, the first account of a fresh local database. */
const ADMIN = TEST_USER;

/** A coach, made by the admin the way the e2e suite makes one. */
const COACH = {
  name: "Casey Coach",
  email: "coach@example.com",
  password: "coach-password-not-secret",
};

/** Tunnel hostnames named when the dev server was started; none unless named. */
const NAMED_HOSTS = (import.meta.env.VITE_COS_DEV_QUICK_SIGN_IN_HOSTS ?? "")
  .split(",")
  .map((host: string) => host.trim())
  .filter(Boolean);

/** Whether the page was reached on this computer, or through a tunnel named when dev started. */
function isLocalHostname(hostname: string): boolean {
  return (
    NAMED_HOSTS.includes(hostname) ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost")
  );
}

/** Makes the account when it is missing, without touching this browser's session. */
async function ensureAccount(account: { name: string; email: string; password: string }) {
  const response = await fetch("/api/auth/sign-up/email", {
    method: "POST",
    // No cookie sent or kept: the sign-up's own session is not this browser's.
    credentials: "omit",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(account),
  });
  // 422: the account exists from an earlier run.
  if (response.ok || response.status === 422) return;
  throw new Error(
    `${account.email} could not be made here (${response.status}). Run pnpm dev once so scripts/dev-setup.mjs opens sign-up in apps/app/.dev.vars (AUTH_ALLOW_SIGNUP=true), then try again.`,
  );
}

async function signIn(account: { email: string; password: string }) {
  const { error } = await authClient.signIn.email({
    email: account.email,
    password: account.password,
  });
  if (error) {
    throw new Error(
      `${account.email} could not sign in (${error.message ?? "refused"}). If its password was changed, change it back to ${account.password}.`,
    );
  }
}

/** Signs in as the admin, and refuses (signed out again) when the account is not one here. */
async function signInAsAdmin() {
  await ensureAccount(ADMIN);
  await signIn(ADMIN);
  const me = await callOp("user.me", {});
  if (me.role !== "admin") {
    await authClient.signOut();
    throw new Error(
      `${ADMIN.email} is a ${me.role} on this database, not an admin: another account was made first. Sign in as that admin, make ${ADMIN.email} an admin in Settings → Users, then try again.`,
    );
  }
}

/** Signs in as the coach, given the coach role by the admin first when it lacks it. */
async function signInAsCoach() {
  await signInAsAdmin();
  await ensureAccount(COACH);
  const roles = await callOp("user.packRoles", {});
  const coach = roles.items.find((role) => role.name.endsWith(".staffmember"));
  if (!coach) {
    throw new Error(
      "No installed pack has a coach role. Load the demo gym (Settings → Your business → General), or install Bookings or Programs, then try again.",
    );
  }
  const found = await callOp("user.list", {
    filter: { field: "email", op: "eq", value: COACH.email },
  });
  const user = found.items[0];
  if (!user) throw new Error(`${COACH.email} was made but is not listed. Try again.`);
  if (user.packRole !== coach.name) {
    await callOp("user.setPackRole", { id: user.id, role: coach.name });
  }
  await signIn(COACH);
}

const CHOICES = [
  { key: "admin", label: `Admin (${ADMIN.email})`, run: signInAsAdmin },
  { key: "coach", label: `Coach (${COACH.email})`, run: signInAsCoach },
] as const;

export default function DevQuickSignIn({ callbackURL }: { callbackURL: string }) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!isLocalHostname(window.location.hostname)) return null;

  async function choose(choice: (typeof CHOICES)[number]) {
    setPending(choice.key);
    setError(null);
    try {
      await choice.run();
      // A full navigation so the server sees the new session cookie on the first request.
      window.location.assign(callbackURL);
    } catch (caught) {
      setPending(null);
      setError(caught instanceof Error ? caught.message : "Signing in did not work. Try again.");
    }
  }

  return (
    <section className="grid gap-2 border-t pt-4" data-testid="dev-quick-sign-in">
      <p className="text-sm text-muted-foreground">Local development only: one click signs in as</p>
      {CHOICES.map((choice) => (
        <Button
          key={choice.key}
          type="button"
          variant="secondary"
          disabled={pending !== null}
          onClick={() => choose(choice)}
        >
          {pending === choice.key ? "Signing in…" : choice.label}
        </Button>
      ))}
      {error && <FieldError>{error}</FieldError>}
    </section>
  );
}
