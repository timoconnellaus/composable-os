// Joining a gym on its site (stage 32b): the membership plans on sale with the host's price per
// month, what each allows and its trial, and a button that opens the payment provider's page. The
// price is the host's (`usePlans`); whether the trial is given, and the page, are the host's
// (`useSubscribe`, `subscription.start`): one trial per person per plan object, signed in. The
// membership itself is granted by the host once the provider confirms the subscription. Web only.
//
// A guest who wants the trial confirms their address with a code here, on the plan, when the app
// passes `signIn` (the web sign-in block's two calls), and goes on to the provider's page signed
// in, with the trial (ADR 0459). Whether a new address gets a code is the host's.
//
// What must be agreed to first (stage 44: the membership terms, a waiver) is the host's answer
// too: when "Join" is refused with it, the documents are shown inline (the web-agree block's
// step) and "Join" is tried again. A visitor's agreements travel in subscription.start, held in
// memory until then; a member's are recorded as they agree. A minor is told a parent or guardian
// buys it.
//
// A plan may be for some ages (stage 144; agreed mock-up: .kim/mockups/gym/ages/member.html): it says
// so, and the host goes by the age of the person who will hold it. A member with no date of birth is
// asked for it here, once. One it is not for is told why and shown the plans that are, and a parent
// sees the plans for each child linked to them, which staff start for the child.
import {
  type AgeRefusal,
  type AgreeInput,
  type AgreementsHooks,
  ageRefusal,
  agreementRefusal,
  asksBirthDate,
  forgetAfter,
  purchaseErrorWords,
  type RefusedDocument,
  say,
  withAgreements,
} from "@composable-os/client";
import type {
  MembershipsHooks,
  NoTrial,
  StartedSubscription,
} from "@composable-os/pack-memberships/client";
import { allowsWords, formatPrice, PLAN } from "@composable-os/pack-memberships/client";
import { type FormEvent, useId, useState } from "react";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { GuestAgreementStep, MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";

/** The agreements hooks the inline step uses: a member's (due, accept) and a visitor's (words). */
export type PlansAgreements = Pick<AgreementsHooks, "useDue" | "useAccept" | "useGuestVersions">;

/** Signing a guest in by an emailed code, as the app does it (the web sign-in block's calls). */
export interface PlansSignIn {
  requestCode: (email: string) => Promise<boolean>;
  confirm: (email: string, code: string) => Promise<"ready" | "needs_attention" | null>;
}

/** Why the host gave no trial, in words. Display only. */
function noTrialWords(reason: NoTrial): string {
  switch (reason) {
    case "sign_in":
      return say(
        "The free trial is for signed-in {term:customers}. Sign in for it, or continue and pay from today.",
      );
    case "used":
      return "You have had your free trial, so this membership is paid from today.";
    case "held":
      return "A checkout with your free trial is already open. Finish that one, or continue and pay from today.";
    case "unconfirmed":
      return "We could not check your earlier checkout with the payment provider just now, so no free trial can be given yet. Try again in a few minutes, or continue and pay from today.";
    case "permission":
      return "A free trial cannot be given from here; this one is paid from today.";
    case "continuation":
      return "You have free time with us on a continuing membership: this one is paid from today.";
  }
}

export function Plans({
  memberships,
  agreements,
  returnUrl,
  signedIn,
  signIn,
}: {
  /** `useFamily` and `useGiveBirthDate` are a signed-in customer's: a visitor's client has neither. */
  memberships: Pick<MembershipsHooks, "usePlans" | "useSubscribe"> &
    Partial<Pick<MembershipsHooks, "useFamily" | "useGiveBirthDate">>;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: PlansAgreements;
  /** Where the provider's page sends the member back to (one of the host's listed origins). */
  returnUrl: string;
  /** A signed-in customer subscribes as themselves; a guest gives their email. */
  signedIn: boolean;
  /** A guest confirms their address with a code here for the trial. */
  signIn?: PlansSignIn;
}) {
  // Whose ages the plans go by: the member's own unless they pick a child.
  const [childId, setChildId] = useState<string | null>(null);
  const { data, isPending, error, refetch } = memberships.usePlans(
    childId ? { personId: childId } : {},
  );
  const subscribe = memberships.useSubscribe();
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [noTrial, setNoTrial] = useState<{ planId: string; started: StartedSubscription } | null>(
    null,
  );
  const [confirmed, setConfirmed] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  // What the host said must be agreed to first, for which plan, and as whom.
  const [due, setDue] = useState<{
    planId: string;
    hasTrial: boolean;
    customer: boolean;
    documents: RefusedDocument[];
  } | null>(null);
  // A visitor's agreements for one plan: this component's state only, kept if the membership does
  // not start (nothing typed twice), forgotten once it starts and when they leave the page.
  const [agreed, setAgreed] = useState<{ planId: string; given: AgreeInput[] } | null>(null);
  // The host's refusal about an age: a date of birth to ask for, or a plan that is not for them.
  const [age, setAge] = useState<{
    planId: string;
    hasTrial: boolean;
    refusal: AgeRefusal;
  } | null>(null);
  // A member's "a copy is on its way".
  const [said, setSaid] = useState<string | null>(null);
  useForgetOnLeave(() => setAgreed(null));
  const asCustomer = signedIn || confirmed;
  if (isPending) return <p aria-busy="true">Loading the memberships…</p>;
  if (error || !data) return <FieldError>We could not load the memberships.</FieldError>;
  if (!data.plans.length) return <EmptyState title="No memberships are on sale yet." />;
  // Once someone is told a plan is not for them, only those that are stay; a child's list starts so.
  const forChild = data.for && !data.for.self ? data.for : null;
  const onlyFitting = forChild !== null || age?.refusal.rule === "ages";
  const shown = onlyFitting ? data.plans.filter((plan) => plan.fits !== false) : data.plans;

  async function onSubscribe(
    planId: string,
    hasTrial: boolean,
    customer = asCustomer,
    given: AgreeInput[] | null = agreed?.planId === planId ? agreed.given : null,
  ) {
    setProblem(null);
    setNoTrial(null);
    setAge(null);
    try {
      const outcome = await withAgreements((previous) =>
        forgetAfter(subscribe, {
          plan: { object: PLAN, id: planId },
          returnUrl,
          ...(customer ? {} : { email }),
          ...(!customer && given && previous?.kind !== "read_again" ? { agreements: given } : {}),
        }),
      );
      if (outcome.kind !== "done") setAgreed(null);
      if (outcome.kind === "due") {
        if (agreements) setDue({ planId, hasTrial, customer, documents: outcome.documents });
        else {
          setProblem(
            `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
          );
        }
        return;
      }
      if (outcome.kind === "minor_payer") {
        setProblem(outcome.message);
        return;
      }
      const started = outcome.value;
      // Recorded with the checkout: nothing of it is kept here any more.
      setAgreed(null);
      // Never sent to a page that charges today without a word: the host's reason for no trial.
      if (hasTrial && started.noTrial) setNoTrial({ planId, started });
      else window.location.assign(started.url);
    } catch (e) {
      const tooYoungOrOld = ageRefusal(e);
      if (tooYoungOrOld) {
        setAge({ planId, hasTrial, refusal: tooYoungOrOld });
        // Asked for its date a moment ago, the list now knows which plans are for them.
        if (tooYoungOrOld.rule === "ages") refetch?.();
        return;
      }
      const refusal = agreementRefusal(e);
      if (refusal) setAgreed(null);
      setProblem(
        purchaseErrorWords(e) ??
          (refusal
            ? refusal.message
            : e instanceof Error
              ? e.message
              : "We could not start your membership"),
      );
    }
  }

  async function onCode(event: FormEvent, planId: string) {
    event.preventDefault();
    if (!signIn) return;
    setBusy(true);
    setProblem(null);
    try {
      if (!codeSent) {
        if (await signIn.requestCode(email)) setCodeSent(true);
        else setProblem("We could not send a code. Try again in a moment.");
      } else {
        const account = await signIn.confirm(email, code);
        if (account === "ready") {
          setConfirmed(true);
          await onSubscribe(planId, true, true);
        } else if (account === "needs_attention") {
          setProblem(
            "Your address is confirmed, but we need to sort out your record first, and we have told the team. You can join now and pay from today.",
          );
          setCodeSent(false);
          setNoTrial(null);
        } else {
          setProblem("That code did not work. Check it, or ask for a new one.");
        }
      }
    } finally {
      setBusy(false);
    }
  }

  if (age && asksBirthDate(age.refusal) && memberships.useGiveBirthDate) {
    const { planId, hasTrial, refusal } = age;
    return (
      <BirthDateStep
        asked={refusal}
        hooks={{ useGiveBirthDate: memberships.useGiveBirthDate }}
        onCancel={() => setAge(null)}
        onGiven={() => void onSubscribe(planId, hasTrial)}
      />
    );
  }

  if (due && agreements) {
    const { planId, hasTrial, customer } = due;
    const back = () => setDue(null);
    return customer ? (
      <MemberAgreementStep
        agreements={agreements}
        documents={due.documents}
        continueLabel="Agree and join"
        onCancel={back}
        onAgreed={(copy) => {
          setDue(null);
          setSaid(copy);
          void onSubscribe(planId, hasTrial, true, null);
        }}
      />
    ) : (
      <GuestAgreementStep
        agreements={agreements}
        documents={due.documents}
        continueLabel="Agree and join"
        onCancel={back}
        onAgreed={(given) => {
          setDue(null);
          setAgreed({ planId, given });
          void onSubscribe(planId, hasTrial, false, given);
        }}
      />
    );
  }

  const reason = noTrial?.started.noTrial;
  if (noTrial && reason) {
    const { planId, started } = noTrial;
    return (
      <section className="grid max-w-sm gap-3" aria-label="Memberships" data-no-trial={reason}>
        <p role="status">{noTrialWords(reason)}</p>
        {reason === "sign_in" && signIn ? (
          <Form className="grid gap-2" onSubmit={(e) => void onCode(e, planId)}>
            {codeSent ? (
              <>
                <p className="text-sm">{`If ${email} can sign in here, we have emailed it a code.`}</p>
                <Field need="required" missing="Enter the code we emailed you" className="gap-2">
                  <FieldLabel htmlFor="member-code">The code we emailed you</FieldLabel>
                  <Input
                    id="member-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </Field>
              </>
            ) : null}
            <Button type="submit" disabled={busy || subscribe.isPending}>
              {codeSent ? "Confirm and start my free trial" : "Email me a code for the free trial"}
            </Button>
            {problem ? <FieldError>{problem}</FieldError> : null}
          </Form>
        ) : null}
        <Button variant="outline" onClick={() => window.location.assign(started.url)}>
          Continue and pay from today
        </Button>
      </section>
    );
  }

  return (
    <section className="grid gap-4" aria-label="Memberships">
      {/* Whose they are matters once one of them is for some ages only. */}
      {memberships.useFamily && data?.plans.some((plan) => plan.ages !== null) ? (
        <WhoFor
          useFamily={memberships.useFamily}
          value={childId}
          onChange={(id) => {
            setChildId(id);
            setAge(null);
            setProblem(null);
          }}
        />
      ) : null}
      {age ? (
        <Alert variant="warning" data-age={age.refusal.rule}>
          <AlertTitle className="line-clamp-none">{age.refusal.message}</AlertTitle>
        </Alert>
      ) : null}
      {onlyFitting && data.for ? (
        <h2 className="text-lg font-semibold">
          {forChild ? `Plans for ${forChild.name}` : "Plans for you"}
        </h2>
      ) : null}
      {shown.length === 0 ? (
        <EmptyState
          title={
            data.for?.age == null
              ? "No plan is open to them."
              : `No plan is open to age ${data.for.age}.`
          }
        />
      ) : null}
      {forChild && shown.length ? (
        <p>{say(`Ask the {term:business} to start one for ${forChild.name}.`)}</p>
      ) : null}
      {shown.map((plan) => {
        const trial = plan.trialDays && plan.trialDays > 0 ? plan.trialDays : null;
        return (
          <Card key={plan.id}>
            <CardHeader>
              <CardTitle>{plan.title}</CardTitle>
              <CardDescription>
                {[
                  `${formatPrice(plan.price, data.currency)} a month`,
                  plan.summary ?? allowsWords(plan),
                  plan.ages,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </CardDescription>
            </CardHeader>
            {plan.description || !forChild ? (
              <CardContent>
                {plan.description ? <p>{plan.description}</p> : null}
                {forChild ? null : (
                  <Form
                    className="grid max-w-sm gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void onSubscribe(plan.id, trial !== null);
                    }}
                  >
                    {asCustomer ? null : (
                      <>
                        {trial ? (
                          <p>{`Sign in for your ${trial}-day free trial, or join now and pay from today.`}</p>
                        ) : null}
                        <Field need="required" missing="Add your email" className="gap-2">
                          <FieldLabel htmlFor={`member-email-${plan.id}`}>Your email</FieldLabel>
                          <Input
                            id={`member-email-${plan.id}`}
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                          />
                        </Field>
                      </>
                    )}
                    <Button type="submit" disabled={subscribe.isPending}>
                      {asCustomer && trial ? `Start your ${trial}-day free trial` : "Join"}
                    </Button>
                    {asCustomer && trial ? (
                      <p className="text-sm">
                        Your card is taken now and charged when the trial ends, unless you cancel.
                        One free trial per person.
                      </p>
                    ) : null}
                  </Form>
                )}
              </CardContent>
            ) : null}
          </Card>
        );
      })}
      {said ? <p role="status">{said}</p> : null}
      {agreed ? (
        <p className="text-sm">
          What you agreed to is kept for this membership: press Join to try again.
        </p>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </section>
  );
}

/** Whose plans are shown: the member's, or a child's linked to them. Nothing with no children. */
function WhoFor({
  useFamily,
  value,
  onChange,
}: Pick<MembershipsHooks, "useFamily"> & {
  value: string | null;
  onChange: (childId: string | null) => void;
}) {
  const id = useId();
  const family = useFamily();
  const children = family.data?.dependants ?? [];
  if (!children.length) return null;
  return (
    <Field className="max-w-sm gap-1.5">
      <FieldLabel htmlFor={id}>Who is it for?</FieldLabel>
      <Select value={value ?? ""} onValueChange={(next) => onChange(next || null)} none="Me">
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {children.map((child) => (
            <SelectItem key={child.personId} value={child.personId}>
              {child.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
