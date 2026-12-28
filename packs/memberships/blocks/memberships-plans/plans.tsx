// Joining a gym on its site (stage 32b, plan prices stage 151): the membership plans on sale, each
// with its lowest price as the business shows it, and a plan's own page: what it gives, its prices
// as choices with their contract, what is paid today and after, and Join. What a price comes to is
// the host's (`useQuote`, `subscription.quote`), and it keeps to the same when they join; whether
// the trial is given, and the payment page, are the host's too (`useSubscribe`,
// `subscription.start`): one trial per person per plan object, signed in. A price paid once upfront
// is an order (`useBuyPlan`). The membership is granted by the host once the provider confirms. A
// plan whose price is hidden says to contact the business. Web only.
//
// Drawn from the mock-up .kim/mockups/gym/plan-prices/member.html, "Plans" and a plan.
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
// sees the plans for each child linked to them, joins the child and pays: the child holds it (stage
// 163, ADR 2231). Where a parent signs first (ADR 2232), they sign here and the join goes on.
//
// A plan or a price may be for some people only, and may have an offer (stage 170; agreed mock-up:
// .kim/mockups/gym/offers/member.html): what is for others is left out, what they could open says
// how, and an offer's price stands beside the usual one with what follows it. The host decides who
// fits and what is paid; a promo code is priced by it before anything is started.
import {
  type AgeRefusal,
  type AgreeInput,
  type AgreementsHooks,
  accountErrorWords,
  ageRefusal,
  agreementRefusal,
  askFor,
  asksBirthDate,
  asksWho,
  forgetAfter,
  formatDay,
  forWords,
  openWords,
  priceWords,
  purchaseErrorWords,
  type RefusedDocument,
  type SigningHooks,
  type SigningRefusal,
  say,
  signingHooksOf,
  signingRefusal,
  type WhoAsk,
  whoRefusal,
  withAgreements,
} from "@composable-os/client";
import type {
  MembershipsHooks,
  NoTrial,
  Plan,
  PlanPrice,
  StartedSubscription,
} from "@composable-os/pack-memberships/client";
import {
  afterWords,
  allowsWords,
  cancelWords,
  comesWithWords,
  everyOf,
  feeRows,
  joinRows,
  leadPrice,
  leadPriceWords,
  lengthWords,
  needOf,
  needsLineOf,
  offered,
  openPrice,
  PLAN,
  paymentRows,
  planOffer,
  plansShown,
  rateWords,
  shownPrice,
  thenWords,
  todayWords,
  worksWhere,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { ChevronRightIcon } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { Input } from "../ui-input/input.tsx";
import { PageBack, PageBackMark } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { GuestAgreementStep, MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { SignStep } from "../web-family/sign-step.tsx";
import { WhoFor } from "../web-family/who-for.tsx";
import { PromoCode } from "../web-who-can/promo-code.tsx";
import { WhoCanStep } from "../web-who-can/who-can-step.tsx";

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

/** The optional ones are a signed-in customer's: a visitor's client has none of them. */
type Hooks = Pick<MembershipsHooks, "usePlans" | "useQuote" | "useSubscribe" | "useBuyPlan"> &
  Partial<
    Pick<MembershipsHooks, "useFamily" | "useGiveBirthDate" | "useSendProof" | "useGivePostcode"> &
      SigningHooks
  >;

export interface PlansProps {
  memberships: Hooks;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: PlansAgreements;
  /** Where the provider's page sends the member back to (one of the host's listed origins). */
  returnUrl: string;
  /** A signed-in customer subscribes as themselves; a guest gives their email. */
  signedIn: boolean;
  /** A guest confirms their address with a code here for the trial. */
  signIn?: PlansSignIn;
  /** The plan open first: a link to one plan's page. */
  planId?: string;
  /** The child it is for first: a link from the app, where a parent chose them. */
  forPersonId?: string;
  /** Where "Contact us" goes, for a plan whose price is not shown. Left out, only the words. */
  contactUrl?: string;
  /** Where a class or a one to one that gives what a plan needs is booked. Left out, no button. */
  placeHref?: (place: { object: string; id: string }) => string | undefined;
}

/** Plans under their headings, in the business's order; those with none first. */
function grouped(plans: readonly Plan[]): { group: string | null; plans: Plan[] }[] {
  const out: { group: string | null; plans: Plan[] }[] = [];
  for (const plan of plans) {
    const at = out.find((g) => g.group === plan.group);
    if (at) at.plans.push(plan);
    else out.push({ group: plan.group, plans: [plan] });
  }
  return out;
}

export function Plans({ planId, forPersonId, ...props }: PlansProps) {
  // Whose ages the plans go by: the member's own unless they pick a child.
  const [childId, setChildId] = useState<string | null>(forPersonId ?? null);
  // The host's refusal of a plan that is not for their age.
  const [age, setAge] = useState<AgeRefusal | null>(null);
  const { data, isPending, error, refetch } = props.memberships.usePlans(
    childId ? { personId: childId } : {},
  );
  const [open, setOpen] = useState<string | null>(planId ?? null);
  const who = props.memberships.useFamily ? (
    <WhoForFamily
      useFamily={props.memberships.useFamily}
      value={childId}
      onChange={(id) => {
        setChildId(id);
        setAge(null);
      }}
    />
  ) : null;
  if (isPending) {
    return (
      <section className="grid gap-6" aria-label="Memberships">
        {childId ? who : null}
        <PageSkeleton inPage shape="cards" label="the memberships" />
      </section>
    );
  }
  if (error || !data) return <FieldError>We could not load the memberships.</FieldError>;
  if (!data.plans.length) return <EmptyState title="No memberships are on sale yet." />;
  // Once someone is told a plan is not for them, only those that are stay; a child's list starts so.
  const forChild = data.for && !data.for.self ? data.for : null;
  const onlyFitting = forChild !== null || age !== null;
  const theirs = plansShown(data.plans);
  const shown = onlyFitting ? theirs.filter((p) => p.fits !== false) : theirs;
  const plan = theirs.find((p) => p.id === open);
  if (plan) {
    return (
      <PlanPage
        key={plan.id}
        plan={plan}
        currency={data.currency}
        person={data.for}
        forChild={forChild}
        who={who}
        onChanged={() => void refetch?.()}
        onBack={() => setOpen(null)}
        onNotForAge={(refusal) => {
          setAge(refusal);
          setOpen(null);
          // Asked for its date a moment ago, the list now knows which plans are for them.
          void refetch?.();
        }}
        {...props}
      />
    );
  }
  return (
    <section className="grid gap-6" aria-label="Memberships">
      {who}
      {age ? (
        <Alert variant="warning" data-age={age.rule}>
          <AlertTitle className="line-clamp-none">{age.message}</AlertTitle>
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
      {grouped(shown).map(({ group, plans }) => (
        <div key={group ?? ""} className="grid gap-3">
          {group ? <h2 className="text-base font-semibold">{group}</h2> : null}
          {plans.map((p) => (
            <Pressable
              key={p.id}
              className="flex w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5 text-left"
              press={{ onClick: () => setOpen(p.id), "data-cos": "row:memberships.plan" }}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="font-medium">{p.title}</span>
                  <LeadPrice plan={p} currency={data.currency} />
                </span>
                <span className="text-sm text-muted-foreground">{linesOf(p)}</span>
                {p.trialDays ? (
                  <span className="text-sm">
                    {t("gym.memberships.plans.trialOf", { count: p.trialDays })}
                  </span>
                ) : null}
                <OfferLine plan={p} currency={data.currency} />
              </span>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Pressable>
          ))}
        </div>
      ))}
    </section>
  );
}

/** What a plan gives, in a line, with who it is for and what they need first. */
const linesOf = (plan: Plan) =>
  [
    plan.summary ?? allowsWords(plan),
    comesWithWords(plan),
    forWords(plan.who),
    plan.ages,
    needsLineOf(plan),
    worksWhere(plan),
  ]
    .filter(Boolean)
    .join(" · ");

/** A plan's lowest price in the list, crossed out when an offer is on all of them. */
function LeadPrice({ plan, currency }: { plan: Plan; currency: string | null }) {
  const words = leadPriceWords(leadPrice(plan.prices, currency, plan.showAs));
  return planOffer(plan.prices, currency)?.crossed ? (
    <s className="text-sm text-muted-foreground">
      <span className="sr-only">Usually </span>
      {words}
    </s>
  ) : (
    <span className="font-medium">{words}</span>
  );
}

/** The offer on a plan, with what follows it: "New here: $14.00 for the first payment, then …". */
function OfferLine({ plan, currency }: { plan: Plan; currency: string | null }) {
  const offer = planOffer(plan.prices, currency);
  if (!offer) return null;
  return (
    <span className="text-sm font-medium" data-cos="part:memberships.plan.offer">
      {offer.title}
      {offer.cheaper ? `: ${offer.now}` : null}
      {offer.gift ? `${offer.cheaper ? "." : ":"} Free: ${offer.gift}` : null}
    </span>
  );
}

/** Whose plans are shown, and who holds the one joined: the member, or a child linked to them. */
function WhoForFamily({
  useFamily,
  value,
  onChange,
}: Pick<MembershipsHooks, "useFamily"> & {
  value: string | null;
  onChange: (childId: string | null) => void;
}) {
  const family = useFamily();
  return <WhoFor people={family.data?.dependants ?? []} value={value} onChange={onChange} />;
}

/** What somebody needs before they can have a plan, in place of Join, and where they get it. */
function NeedsFirst({
  missing,
  placeHref,
}: {
  missing: NonNullable<Plan["needs"]>;
  placeHref: PlansProps["placeHref"];
}) {
  return (
    <div className="grid justify-items-start gap-3">
      <p>{missing.message ?? missing.words}</p>
      {missing.from.map((place) => {
        const href = placeHref?.(place);
        return href ? (
          <Button key={place.id} asChild size="touch">
            <a href={href}>{t("gym.memberships.needs.book", { name: place.title })}</a>
          </Button>
        ) : null;
      })}
    </div>
  );
}

/** A line of the plan's page: what it is, and its value. */
function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-3">
      <dt className="text-sm">{label}</dt>
      <dd className="text-right text-sm font-medium">{value}</dd>
    </div>
  );
}

/** One of a plan's prices, to choose. */
function PriceChoice({
  price,
  plan,
  currency,
  chosen,
  cancel,
}: {
  price: PlanPrice;
  plan: Plan;
  currency: string | null;
  chosen: boolean;
  /** How to cancel a price with no length. */
  cancel: string;
}) {
  const shown = shownPrice(price, currency, plan.showAs);
  const offer = offered(price, currency);
  const open = openWords(price.who.needs);
  return (
    <FieldLabel
      className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border bg-card px-4 py-3 has-data-[state=checked]:bg-card dark:has-data-[state=checked]:bg-card ${
        chosen ? "border-primary ring-1 ring-primary" : "border-border"
      }`}
    >
      <RadioGroupItem value={price.id} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{lengthWords(price)}</span>
        <span className="text-sm text-muted-foreground">
          {[forWords(price.who), afterWords(price, price.next, currency, cancel)]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {offer ? (
          <span className="text-sm">
            {offer.title}
            {offer.cheaper ? `: ${offer.now}` : null}
            {offer.gift ? `${offer.cheaper ? "." : ":"} Free: ${offer.gift}` : null}
          </span>
        ) : null}
        {open ? <span className="text-sm font-medium">{open}</span> : null}
      </span>
      {offer?.cheaper ? (
        <s className="shrink-0 text-sm text-muted-foreground">
          <span className="sr-only">Usually </span>
          {offer.usual}
        </s>
      ) : (
        <span className="flex shrink-0 flex-col items-end">
          <span className="font-medium">{shown.amount}</span>
          <span className="text-sm text-muted-foreground">{shown.per}</span>
        </span>
      )}
    </FieldLabel>
  );
}

/** Today, or a day they choose: the first payment is taken then (stage 161, ADR 2213). */
function StartDay({
  id,
  choice,
  value,
  onChange,
}: {
  id: string;
  choice: { from: string; to: string };
  /** YYYY-MM-DD; null: today. */
  value: string | null;
  onChange: (day: string | null) => void;
}) {
  const days = [
    { key: "today", label: t("gym.memberships.plans.startToday") },
    { key: "later", label: t("gym.memberships.plans.startLater") },
  ];
  return (
    <div className="grid gap-2">
      <RadioGroup
        className="gap-0"
        value={value ? "later" : "today"}
        onValueChange={(key) => onChange(key === "later" ? choice.from : null)}
        aria-label={t("gym.memberships.plans.startWhen")}
      >
        {days.map((day) => (
          <div key={day.key} className="flex min-h-11 items-center gap-3">
            <RadioGroupItem id={`start-${id}-${day.key}`} value={day.key} />
            <FieldLabel className="flex-1 cursor-pointer" htmlFor={`start-${id}-${day.key}`}>
              {day.label}
            </FieldLabel>
          </div>
        ))}
      </RadioGroup>
      {value ? (
        <Field className="max-w-xs gap-1">
          <FieldLabel htmlFor={`start-day-${id}`}>{t("gym.memberships.plans.startDay")}</FieldLabel>
          <Input
            id={`start-day-${id}`}
            type="date"
            min={choice.from}
            max={choice.to}
            value={value}
            aria-describedby={`start-day-${id}-help`}
            onChange={(e) => {
              if (e.target.value) onChange(e.target.value);
            }}
          />
          <FieldDescription id={`start-day-${id}-help`}>
            {t("gym.memberships.plans.startDayHelp", {
              from: formatDay(choice.from),
              to: formatDay(choice.to),
            })}
          </FieldDescription>
        </Field>
      ) : null}
    </div>
  );
}

function PlanPage({
  memberships,
  agreements,
  returnUrl,
  signedIn,
  signIn,
  contactUrl,
  placeHref,
  plan,
  currency,
  person,
  forChild,
  who,
  onBack,
  onChanged,
  onNotForAge,
}: Omit<PlansProps, "planId"> & {
  plan: Plan;
  currency: string | null;
  /** Whom the list is for; null: a visitor. */
  person: { personId: string; name: string | null; self: boolean } | null;
  /** The child who will hold it, while the reader joins them and pays; null: the reader. */
  forChild: { personId: string; name: string | null } | null;
  /** "Who is it for?", for someone with children. */
  who: ReactNode;
  onBack: () => void;
  /** Something about them changed (a card sent, a postcode given): the list is read again. */
  onChanged: () => void;
  onNotForAge: (refusal: AgeRefusal) => void;
}) {
  const subscribe = memberships.useSubscribe();
  const buyPlan = memberships.useBuyPlan();
  const [priceId, setPriceId] = useState<string | null>(
    (plan.prices.find((p) => p.who.fits) ?? plan.prices[0])?.id ?? null,
  );
  const price = plan.prices.find((p) => p.id === priceId) ?? null;
  const once = price?.unit === "once";
  const [promo, setPromo] = useState<string | null>(null);
  // What must come first for this price: signing in, a card, a postcode.
  const need = needOf(plan, price);
  // The day it starts; null: today. The plan says how far ahead one may be chosen.
  const [startsOn, setStartsOn] = useState<string | null>(null);
  // One not theirs yet has no price of theirs to ask for.
  const asks = price && !need ? { id: price.id, once } : null;
  const theirs = { forPersonId: forChild?.personId, code: promo };
  const quote = memberships.useQuote(plan.id, asks, { ...theirs, startsOn });
  // The days they may start on are said by the quote for today, which stays while another loads.
  const choice = memberships.useQuote(plan.id, asks, theirs).data?.startChoice ?? null;
  // The notice is the plan's: the price with no length says it, whichever price is chosen.
  const open = memberships.useQuote(
    plan.id,
    openPrice(plan.prices.filter((p) => !needOf(plan, p))),
  );
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [noTrial, setNoTrial] = useState<StartedSubscription | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  // What the host said must be agreed to first, and as whom.
  const [due, setDue] = useState<{ customer: boolean; documents: RefusedDocument[] } | null>(null);
  // The date of birth the host asks for first.
  const [needs, setNeeds] = useState<(AgeRefusal & { personId: string }) | null>(null);
  // The card or the postcode it is asked for first.
  const [opening, setOpening] = useState<WhoAsk | null>(null);
  // A guest signs in first: why, in words.
  const [signInFirst, setSignInFirst] = useState<string | null>(null);
  // A parent or guardian signs first (ADR 2232).
  const [signs, setSigns] = useState<SigningRefusal | null>(null);
  const signing = signingHooksOf(memberships);
  // A visitor's agreements for this plan: this component's state only, kept if the membership does
  // not start (nothing typed twice), forgotten once it starts and when they leave the page.
  const [agreed, setAgreed] = useState<AgreeInput[] | null>(null);
  // A member's "a copy is on its way".
  const [said, setSaid] = useState<string | null>(null);
  useForgetOnLeave(() => setAgreed(null));
  const asCustomer = signedIn || confirmed;
  // A trial is for a price paid again and again; one paid upfront starts and is paid today.
  const trial = !once && plan.trialDays && plan.trialDays > 0 ? plan.trialDays : null;
  const pending = busy || subscribe.isPending || buyPlan.start.isPending;

  async function onJoin(customer = asCustomer, given: AgreeInput[] | null = agreed) {
    if (!price) return;
    setProblem(null);
    setNoTrial(null);
    // A code that was refused, or is not needed, is not sent: the price shown is the one paid.
    const code = promo && comes?.code === "applied" ? { code: promo } : {};
    try {
      const outcome = await withAgreements(async (previous) => {
        const who = {
          ...(customer ? {} : { email }),
          ...(!customer && given && previous?.kind !== "read_again" ? { agreements: given } : {}),
        };
        return once
          ? {
              order: await forgetAfter(buyPlan.start, {
                planId: plan.id,
                priceId: price.id,
                ...code,
                ...(forChild ? { forPersonId: forChild.personId } : {}),
                ...who,
              }),
            }
          : {
              started: await forgetAfter(subscribe, {
                plan: { object: PLAN, id: plan.id },
                priceId: price.id,
                ...(startsOn ? { startsOn } : {}),
                returnUrl,
                ...code,
                ...(forChild ? { holderPersonId: forChild.personId } : {}),
                ...who,
              }),
            };
      });
      if (outcome.kind !== "done") setAgreed(null);
      if (outcome.kind === "due") {
        if (agreements) setDue({ customer, documents: outcome.documents });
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
      // Recorded with the checkout: nothing of it is kept here any more.
      setAgreed(null);
      const { order, started } = outcome.value;
      if (order) {
        const page = await forgetAfter(buyPlan.checkout, {
          id: order.id,
          ...(order.token ? { token: order.token } : {}),
          returnUrl,
        });
        window.location.assign(page.url);
      } else if (trial && started.noTrial) {
        // Never sent to a page that charges today without a word: the host's reason for no trial.
        setNoTrial(started);
      } else window.location.assign(started.url);
    } catch (e) {
      const age = ageRefusal(e);
      if (asksBirthDate(age) && memberships.useGiveBirthDate) {
        setNeeds(age);
        return;
      }
      if (age?.rule === "ages") {
        onNotForAge(age);
        return;
      }
      const other = whoRefusal(e);
      if (other) {
        if (asksWho(other) && memberships.useSendProof) setOpening(other);
        else if (other.needs === "sign_in" && signIn) setSignInFirst(other.message);
        else setProblem(other.message);
        return;
      }
      const sign = signingRefusal(e);
      if (sign && signing) {
        setSigns(sign);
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

  async function onCode(event: FormEvent) {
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
          setSignInFirst(null);
          onChanged();
          await onJoin(true);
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

  if (needs && memberships.useGiveBirthDate) {
    return (
      <BirthDateStep
        asked={needs}
        hooks={{ useGiveBirthDate: memberships.useGiveBirthDate }}
        onCancel={() => setNeeds(null)}
        onGiven={() => {
          setNeeds(null);
          void onJoin();
        }}
      />
    );
  }

  if (opening && memberships.useSendProof && memberships.useGivePostcode) {
    return (
      <WhoCanStep
        asked={opening}
        hooks={{
          useSendProof: memberships.useSendProof,
          useGivePostcode: memberships.useGivePostcode,
        }}
        onCancel={() => setOpening(null)}
        onSent={onChanged}
        onGiven={() => {
          setOpening(null);
          onChanged();
        }}
      />
    );
  }

  if (signs && signing) {
    return (
      <SignStep
        asked={signs}
        hooks={signing}
        onCancel={() => setSigns(null)}
        onSigned={() => {
          setSigns(null);
          void onJoin();
        }}
      />
    );
  }

  if (due && agreements) {
    const back = () => setDue(null);
    return due.customer ? (
      <MemberAgreementStep
        agreements={agreements}
        documents={due.documents}
        continueLabel="Agree and join"
        onCancel={back}
        onAgreed={(copy) => {
          setDue(null);
          setSaid(copy);
          void onJoin(true, null);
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
          setAgreed(given);
          void onJoin(false, given);
        }}
      />
    );
  }

  /** Signing a guest in here, by an emailed code: for their trial, or a price that is not for all. */
  const codeForm = (ask: string, confirm: string) => (
    <Form className="grid gap-2" onSubmit={(e) => void onCode(e)}>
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
      <Button type="submit" disabled={pending}>
        {codeSent ? confirm : ask}
      </Button>
      {problem ? <FieldError>{problem}</FieldError> : null}
    </Form>
  );
  if (signInFirst) {
    return (
      <section className="grid max-w-sm gap-3" aria-label="Memberships">
        <p role="status">{signInFirst}</p>
        {codeForm("Email me a code to sign in", "Sign in")}
        <Button
          variant="outline"
          onClick={() => {
            setSignInFirst(null);
            setProblem(null);
          }}
        >
          Back
        </Button>
      </section>
    );
  }

  const reason = noTrial?.noTrial;
  if (noTrial && reason) {
    return (
      <section className="grid max-w-sm gap-3" aria-label="Memberships" data-no-trial={reason}>
        <p role="status">{noTrialWords(reason)}</p>
        {reason === "sign_in" && signIn
          ? codeForm("Email me a code for the free trial", "Confirm and start my free trial")
          : null}
        <Button variant="outline" onClick={() => window.location.assign(noTrial.url)}>
          Continue and pay from today
        </Button>
      </section>
    );
  }

  const ask = need
    ? askFor(
        need,
        need === plan.who
          ? (plan.title ?? "")
          : `${plan.title ?? ""} ${forWords(need) ?? ""}`.trim(),
        person,
      )
    : null;
  // Known already to be without what it needs first; the host refuses them when they press Join.
  const missing = plan.needs?.met === false ? plan.needs : null;
  // What the host says of the price chosen; while it answers, the price itself.
  const comes = quote.data && quote.data.priceId === price?.id ? quote.data : null;
  const rows = comes ? paymentRows(comes) : [];
  return (
    <section
      className="mx-auto grid w-full max-w-lg gap-4"
      aria-label={plan.title ?? "Membership"}
      data-cos="part:memberships.plan.page"
    >
      <PageBack
        href="#"
        onClick={(e) => {
          e.preventDefault();
          onBack();
        }}
      >
        <PageBackMark />
        {t("gym.memberships.plans.backToPlans")}
      </PageBack>
      <div className="grid gap-1">
        <h2 className="font-heading text-2xl tracking-tight break-words">{plan.title}</h2>
        <p className="text-muted-foreground">{linesOf(plan)}</p>
      </div>
      {plan.description ? <p className="whitespace-pre-line">{plan.description}</p> : null}
      {who}
      {price ? (
        <Form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void onJoin();
          }}
        >
          <RadioGroup
            className="gap-2"
            value={price.id}
            onValueChange={(id) => {
              setPriceId(id);
              setProblem(null);
            }}
            aria-label={t("gym.memberships.plans.price")}
          >
            {plan.prices.map((p) => (
              <PriceChoice
                key={p.id}
                price={p}
                plan={plan}
                currency={currency}
                chosen={p.id === price.id}
                cancel={open.data ? cancelWords(open.data.leaving) : ""}
              />
            ))}
          </RadioGroup>
          <dl
            className="divide-y divide-border rounded-xl border border-border bg-card"
            aria-busy={comes || need ? undefined : true}
          >
            {need ? (
              <Line
                label="Who can have it"
                value={
                  forWords(need)?.replace(/^For (.)/, (_, first: string) => first.toUpperCase()) ??
                  ""
                }
              />
            ) : null}
            {rows.length ? (
              rows.map((row) => <Line key={row.label} label={row.label} value={row.value} />)
            ) : (
              <Line
                label={t("gym.memberships.plans.youPay")}
                value={priceWords(price.amount, currency, everyOf(price))}
              />
            )}
            {comes
              ? feeRows(comes).map((row, at) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: two fees may share a name.
                  <Line key={at} label={row.label} value={row.value} />
                ))
              : null}
            {comes?.offer ? (
              <Line
                label={comes.offer.title}
                value={
                  comes.offer.usual > comes.amount
                    ? `Usually ${rateWords(comes.offer.usual, comes.currency, comes.every)}`
                    : "On"
                }
              />
            ) : null}
            {comes?.offer?.gift ? <Line label="Free with it" value={comes.offer.gift} /> : null}
            {comes?.offer?.standing ? (
              <Line
                label={
                  comes.offer.standing.until
                    ? `Until ${formatDay(comes.offer.standing.until)}`
                    : "If it stops being yours"
                }
                value={`then ${rateWords(comes.offer.standing.after.amount, comes.currency, comes.offer.standing.after.every)}`}
              />
            ) : null}
            {comes?.freeUntil ? (
              <Line
                label={t("gym.memberships.plans.freeUntil")}
                value={formatDay(comes.freeUntil)}
              />
            ) : null}
            {comes
              ? joinRows(comes).map((row) => (
                  <Line key={row.label} label={row.label} value={row.value} />
                ))
              : null}
            {comes?.endsAt ? (
              <Line label={t("gym.memberships.plans.endsOn")} value={formatDay(comes.endsAt)} />
            ) : null}
          </dl>
          {!forChild && choice ? (
            <StartDay
              id={plan.id}
              choice={choice}
              value={startsOn}
              onChange={(day) => {
                setStartsOn(day);
                setProblem(null);
              }}
            />
          ) : null}
          {need ? null : (
            <PromoCode
              value={promo}
              answer={comes?.code ?? null}
              busy={quote.isPending}
              onChange={setPromo}
            />
          )}
          {asCustomer || forChild ? null : (
            <>
              {trial && !need ? (
                <p className="text-sm">{`Sign in for your ${trial}-day free trial, or join now and pay from today.`}</p>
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
          {said ? <p role="status">{said}</p> : null}
          {agreed ? (
            <p className="text-sm">
              What you agreed to is kept for this membership: press Join to try again.
            </p>
          ) : null}
          {problem ? <FieldError>{problem}</FieldError> : null}
          {quote.error ? (
            <FieldError>
              {startsOn ? accountErrorWords(quote.error) : t("gym.memberships.plans.noQuote")}
            </FieldError>
          ) : null}
          <div className="sticky bottom-0 grid gap-2 border-t border-border bg-background pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div
              className={`flex flex-wrap items-baseline justify-between gap-x-4 ${need ? "" : "min-h-6"}`}
            >
              {comes ? (
                <>
                  <span className="font-medium" data-cos="part:memberships.plan.today">
                    {todayWords(comes)}
                  </span>
                  <span
                    className="text-sm text-muted-foreground"
                    data-cos="part:memberships.plan.then"
                  >
                    {thenWords(comes)}
                  </span>
                </>
              ) : null}
            </div>
            {missing && !need ? (
              <NeedsFirst missing={missing} placeHref={placeHref} />
            ) : (
              <Button
                type="submit"
                size="touch"
                disabled={pending || Boolean(quote.error) || (promo !== null && quote.isPending)}
                {...(ask ? { type: "button" as const, onClick: () => setOpening(ask) } : {})}
              >
                {need
                  ? openWords(need.needs)
                  : asCustomer && trial && (!comes || comes.trialDays)
                    ? `Start ${forChild?.name ? `${forChild.name}'s` : "your"} ${trial}-day free trial`
                    : forChild?.name
                      ? `Join ${forChild.name}`
                      : "Join"}
              </Button>
            )}
            {!need && !missing && asCustomer && trial && (!comes || comes.trialDays) ? (
              <p className="text-sm">
                {comes?.fees.length
                  ? t("gym.memberships.plans.trialWithFee")
                  : "Your card is taken now and charged when the trial ends, unless you cancel. One free trial per person."}
              </p>
            ) : null}
          </div>
        </Form>
      ) : (
        <div className="grid gap-3 rounded-xl border border-border bg-card p-4">
          <p>{t("gym.memberships.plans.contactUsLine")}</p>
          {contactUrl ? (
            <Button asChild size="touch">
              <a href={contactUrl}>{t("gym.memberships.plans.contactUs")}</a>
            </Button>
          ) : (
            <p className="font-medium">{t("gym.memberships.plans.contactUs")}</p>
          )}
        </div>
      )}
    </section>
  );
}
