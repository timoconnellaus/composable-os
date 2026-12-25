import { joinName } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { type FormEvent, lazy, Suspense, useEffect, useState } from "react";
import { useProductName } from "../components/product-name.ts";
import { authClient } from "../lib/auth-client.ts";
import { FIRST_ADMIN_HEADER, firstAdminTokenOf } from "../lib/first-admin.ts";
import { ownPath } from "../lib/own-path.ts";
import { authPost, OFFLINE_WORDS } from "../lib/staff-auth.ts";
import { getSession, getSignInMethods } from "../server/session.public.ts";

// One-click sign-in for local development (src/components/dev-quick-sign-in.tsx). `vite build`
// replaces import.meta.env.DEV with false, so a release build holds neither this import nor the
// module (scripts/check-dev-only-absent.mjs).
const DevQuickSignIn = import.meta.env.DEV
  ? lazy(() => import("../components/dev-quick-sign-in.tsx"))
  : null;

interface SignInSearch {
  redirect?: string;
}

/** Only this site's own paths: never an open redirect (lib/own-path.ts). */
const safeRedirect = (target: string | undefined): string => ownPath(target);

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search: Record<string, unknown>): SignInSearch =>
    typeof search.redirect === "string" ? { redirect: search.redirect } : {},
  beforeLoad: async ({ search }) => {
    if ((await getSession()).principal) throw redirect({ href: safeRedirect(search.redirect) });
  },
  loader: () => getSignInMethods(),
  component: SignInPage,
});

/**
 * Sign-in by a code emailed to the address (ADR 0455): how an invited person accepts their
 * invite, and how an account without a password signs in. The answer to "email me a code" is
 * the same whoever the address is.
 */
function CodeSignIn({ callbackURL, hydrated }: { callbackURL: string; hydrated: boolean }) {
  const [email, setEmail] = useState("");
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const answer = await authPost("/email-otp/send-verification-otp", { email, type: "sign-in" });
    setPending(false);
    if (answer !== "ok") {
      setError(
        answer === "offline"
          ? OFFLINE_WORDS
          : "A code could not be sent just now. Try again in a minute.",
      );
      return;
    }
    setAsked(true);
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const otp = String(new FormData(event.currentTarget).get("code")).trim();
    setPending(true);
    setError(null);
    const answer = await authPost("/sign-in/email-otp", { email, otp });
    setPending(false);
    if (answer !== "ok") {
      setError(
        answer === "offline"
          ? OFFLINE_WORDS
          : "That code is not valid. Check it, or ask for a new one.",
      );
      return;
    }
    window.location.assign(callbackURL);
  }

  if (!asked) {
    return (
      <Form className="grid gap-3" onSubmit={ask} aria-label="Sign in with a code">
        <Field need="required" missing="Add your email" className="grid gap-1.5">
          <FieldLabel htmlFor="code-email">Email</FieldLabel>
          <Input
            id="code-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        {error && <FieldError>{error}</FieldError>}
        <Button type="submit" variant="outline" disabled={!hydrated || pending}>
          {pending ? "Sending…" : "Email me a code"}
        </Button>
      </Form>
    );
  }
  return (
    <Form className="grid gap-3" onSubmit={verify} aria-label="Enter your code">
      <p className="text-sm text-muted-foreground">
        If {email} can sign in here, a six-digit code is on its way. It works once, for five
        minutes.
      </p>
      <Field need="required" missing="Enter the code from the email" className="grid gap-1.5">
        <FieldLabel htmlFor="code">Code</FieldLabel>
        <Input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
        />
      </Field>
      {error && <FieldError>{error}</FieldError>}
      <Button type="submit" disabled={!hydrated || pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <Button type="button" variant="ghost" onClick={() => setAsked(false)}>
        Use another address
      </Button>
    </Form>
  );
}

function SignInPage() {
  const productName = useProductName();
  const methods = Route.useLoaderData();
  const { redirect: target } = Route.useSearch();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Until React hydrates, a click would submit the form natively; keep it disabled until then.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const callbackURL = safeRedirect(target);
  // One email field on the page at a time: the password form, or the code form (ADR 0455).
  const [withCode, setWithCode] = useState(false);
  const codeOffered = methods.code && !methods.firstAccount;
  // On a host of many clients the first account is made only with the operator's setup link
  // (stage 66 step 9): its token is in the fragment, read once the page runs.
  const [setupToken, setSetupToken] = useState<string | null>(null);
  useEffect(() => {
    const token = firstAdminTokenOf(window.location.hash);
    setSetupToken(token);
    // Out of the address bar and the history once read: it stays in this page's memory only.
    if (token) {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }, []);
  const waitingForLink = methods.firstAccount && methods.firstAdminByLink && !setupToken;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const { error } = methods.firstAccount
      ? await authClient.signUp.email(
          {
            name: joinName(String(form.get("firstName")), String(form.get("lastName"))),
            email,
            password,
          },
          setupToken ? { headers: { [FIRST_ADMIN_HEADER]: setupToken } } : undefined,
        )
      : await authClient.signIn.email({ email, password });
    setPending(false);
    if (error) {
      setError(error.message ?? (methods.firstAccount ? "Sign-up failed" : "Sign-in failed"));
      return;
    }
    // A full navigation so the server sees the new session cookie on the first request.
    window.location.assign(callbackURL);
  }

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            {methods.firstAccount ? "Create the first account" : `Sign in to ${productName}`}
          </CardTitle>
          <CardDescription>
            {waitingForLink
              ? "The first account is made with the setup link you were sent. Open that link to create it."
              : methods.firstAccount
                ? methods.firstAdminByLink
                  ? "Create the first account with the address the setup link was made for. It is the admin."
                  : "This deployment has no users yet. The first account is its admin."
                : "Use your email and password."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {methods.email && !withCode && !waitingForLink && (
            <Form className="grid gap-3" method="post" onSubmit={onSubmit}>
              {methods.firstAccount && (
                <div className="grid grid-cols-2 items-start gap-3 phone:grid-cols-1">
                  <Field need="required" missing="Add your first name" className="grid gap-1.5">
                    <FieldLabel htmlFor="first-name">First name</FieldLabel>
                    <Input id="first-name" name="firstName" autoComplete="given-name" />
                  </Field>
                  <Field need="optional" className="grid gap-1.5">
                    <FieldLabel htmlFor="last-name">Last name</FieldLabel>
                    <Input id="last-name" name="lastName" autoComplete="family-name" />
                  </Field>
                </div>
              )}
              <Field need="required" missing="Add your email" className="grid gap-1.5">
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input id="email" name="email" type="email" autoComplete="email" />
              </Field>
              <Field
                need="required"
                missing={methods.firstAccount ? "Add a password" : "Enter your password"}
                className="grid gap-1.5"
              >
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={methods.firstAccount ? "new-password" : "current-password"}
                  minLength={methods.firstAccount ? 8 : undefined}
                />
              </Field>
              {error && <FieldError>{error}</FieldError>}
              <Button type="submit" disabled={!hydrated || pending}>
                {methods.firstAccount
                  ? pending
                    ? "Creating account…"
                    : "Create account"
                  : pending
                    ? "Signing in…"
                    : "Sign in"}
              </Button>
            </Form>
          )}
          {codeOffered &&
            (withCode ? (
              <>
                <CodeSignIn callbackURL={callbackURL} hydrated={hydrated} />
                <Button type="button" variant="ghost" onClick={() => setWithCode(false)}>
                  Use a password instead
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="ghost"
                className="h-auto min-h-9 whitespace-normal"
                disabled={!hydrated}
                onClick={() => setWithCode(true)}
              >
                Invited, or no password? Use a code from email
              </Button>
            ))}
          {methods.google && !(methods.firstAccount && methods.firstAdminByLink) && (
            <Button
              variant="outline"
              disabled={!hydrated}
              onClick={() => authClient.signIn.social({ provider: "google", callbackURL })}
            >
              Continue with Google
            </Button>
          )}
          {DevQuickSignIn && hydrated && methods.email && !methods.firstAdminByLink && (
            <Suspense fallback={null}>
              <DevQuickSignIn callbackURL={callbackURL} />
            </Suspense>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
