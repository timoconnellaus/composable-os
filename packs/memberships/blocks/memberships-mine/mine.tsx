// A member's memberships and passes on the gym's site (stage 32b), and their section of My account
// (stage 48): what each allows, when it stops or expires, and what is left this week, this month
// or in all, from the host's count (`x.memberships.mine`, `allowance.get`); a child's the gym
// linked to them too (decision 8: a parent sees a child's memberships and passes), each under the
// child's name; and their membership subscriptions, through My account's one subscriptions part
// (`web-account-subscriptions`): cancel it on its own screen, which says the last day and what is
// still to pay first (cancel-membership.tsx, stage 161), keep it going, confirm a payment
// that waits on them, and here a change of plan (the host decides: an upgrade now, its prorated
// charge on the card, or a downgrade from the next period). The card is My account's Payment
// method section, once for every subscription: here only what is owed before a pause is paid.
// They pause it, come back early, make a pause longer or ask staff on a screen of its own
// (pause-membership.tsx, stage 162), inside the rules they joined with.
// While the host says a new member may cool off (stage 44 step 7, ADR 0647), "Cancel for a full
// refund" sits beside the ordinary cancel, with the last day of the period; the window is never
// worked out here. A membership ended that way stays shown, with where its refund is.
// Every action is the host's operation, on their own subscription only. Web only: the app shows
// the same and does nothing to it.
import { type AgeRefusal, ageRefusal, asksBirthDate, priceWords, say } from "@composable-os/client";
import type {
  CoolingOffStatus,
  Holding,
  MembershipSubscription,
  MembershipsHooks,
  SubscriptionPausing,
} from "@composable-os/pack-memberships/client";
import {
  agreedWords,
  allowsWords,
  bookOneToOneWords,
  canChangePlan,
  changeRefusalWords,
  changeWords,
  contractLeftWords,
  coolingOffClosedWords,
  coolingOffWords,
  coolOffProgressWords,
  coolOffRefusalWords,
  day,
  daysOf,
  declinedWords,
  everyOf,
  formatMinor,
  isLive,
  leavingNow,
  leftWords,
  lengthWords,
  noticeSays,
  pauseDeclined,
  pauseErrorWords,
  pauseLeftNow,
  pauseOffer,
  pausingNow,
  subscriptionStatus,
  useHoldingsFollow,
  worksWhere,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { MySubscriptions } from "../web-account-subscriptions/subscriptions.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { CancelMembership, LeavingLines } from "./cancel-membership.tsx";
import { type PauseHooks, PauseMembership, type PauseStep } from "./pause-membership.tsx";

type Hooks = Pick<
  MembershipsHooks,
  | "useMine"
  | "useMySubscriptions"
  | "useCancelSubscription"
  | "useResumeSubscription"
  | "usePlans"
  | "useChangePlan"
  | "useCoolingOff"
  | "useCoolOff"
> &
  Partial<
    Pick<
      MembershipsHooks,
      "useFamily" | "useGiveBirthDate" | "useLeaving" | "useProofUpload" | "useBillingPortal"
    > &
      PauseHooks
  >;

export function MyMemberships({
  memberships,
  oneToOnesHref,
  returnUrl,
  cancelOf,
}: {
  memberships: Hooks;
  /** Where one to ones are booked, for "Book your free assessment" on a pass for one. */
  oneToOnesHref?: string;
  /** The page's own address: where paying what is owed comes back to. Left out, no Pay button. */
  returnUrl?: string;
  /** Opens the Cancel screen of this one: a new one each time they are sent here. */
  cancelOf?: { subscription: string } | undefined;
}) {
  const mine = memberships.useMine();
  const children = memberships.useFamily?.().data?.dependants ?? [];
  // What they pay for a child says whose it is: it sits above their own, by the plan's name alone.
  const titleOf = (sub: { planTitle: string; holderPersonId?: string | null }) => {
    const child = children.find((c) => c.personId === sub.holderPersonId);
    return child ? `${sub.planTitle} for ${child.name}` : sub.planTitle;
  };
  const subs = memberships.useMySubscriptions();
  const plans = memberships.usePlans();
  const change = memberships.useChangePlan();
  const coolOff = memberships.useCoolOff();
  useHoldingsFollow({ useEffect }, mine, subs.data?.items);
  const all = subs.data?.items ?? [];
  // The host's answer for each: offered or not, and a cooling off asked for.
  const cooling = memberships.useCoolingOff(all.map((sub) => sub.id));
  // What each comes to when they leave, and one already leaving (stage 161). An app made before it
  // has no such call: its cancel asks here and ends with the period.
  const { useLeaving } = memberships;
  const leaving = useLeaving?.(all.filter(isLive).map((sub) => sub.id));
  const leavingOf = (id: string) => leaving?.data?.items.find((i) => i.id === id);
  // What pausing each takes, and the pause one is in (stage 162). An app made before it shows none.
  const { usePausing, usePauseSubscription, useUnpauseSubscription, usePauseUntil, usePauseAsk } =
    memberships;
  const pausing = usePausing?.(all.filter(isLive).map((sub) => sub.id));
  const pausingOf = (id: string) => pausing?.data?.items.find((i) => i.id === id);
  const portal = memberships.useBillingPortal?.();
  const [pauseStep, setPauseStep] = useState<{ id: string; step: PauseStep } | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  // Sent here to cancel one of them (a new price, on What's changed): once it is known that they can.
  const sentFor = useRef<{ subscription: string } | undefined>(undefined);
  useEffect(() => {
    if (!cancelOf || sentFor.current === cancelOf || !leaving?.data) return;
    sentFor.current = cancelOf;
    const item = leaving.data.items.find((i) => i.id === cancelOf.subscription);
    if (item?.options.length) setCancelling(item.id);
  });
  const [choosing, setChoosing] = useState<string | null>(null);
  // The price chosen to move to; each belongs to one plan.
  const [priceId, setPriceId] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Whose date of birth the host needs before a plan with ages (stage 144), and for which change.
  const [needs, setNeeds] = useState<{
    sub: MembershipSubscription;
    asked: AgeRefusal & { personId: string };
  } | null>(null);
  if (mine.isPending) return <PageSkeleton inPage shape="stack" label="your memberships" />;
  if (mine.error || !mine.data) return <FieldError>We could not load your memberships.</FieldError>;
  const statusOf = (id: string): CoolingOffStatus | undefined =>
    cooling.data?.items.find((c) => c.subscriptionId === id);
  // One ended in its cooling-off period stays shown, with where its refund is.
  const cooledOff = all.filter(
    (sub) => !isLive(sub) && statusOf(sub.id)?.coolOff?.state === "ended",
  );
  // Every price another plan, or this one, is sold at now. One paid upfront is bought, not moved to.
  const choices = (plans.data?.plans ?? []).flatMap((plan) =>
    plan.prices
      .filter((price) => price.unit !== "once")
      .map((price) => ({
        plan,
        price,
        words: `${plan.title ?? ""}: ${priceWords(price.amount, plans.data?.currency, everyOf(price))}, ${lengthWords(price).toLowerCase()}`,
      })),
  );
  const busy = change.isPending || coolOff.isPending;

  /** After a pause was asked for or ended: all of this may read differently. */
  const reread = () => {
    void subs.refetch?.();
    void pausing?.refetch?.();
    void leaving?.refetch?.();
  };

  /** The provider's own page, where a payment that failed is paid. */
  async function onPay() {
    if (!portal || !returnUrl) return;
    setProblem(null);
    try {
      window.location.assign((await portal.mutateAsync({ returnUrl })).url);
    } catch (e) {
      setProblem(pauseErrorWords(e));
    }
  }

  async function onCoolOff(sub: MembershipSubscription, status: CoolingOffStatus) {
    const refund = formatMinor(status.refund, status.currency);
    if (
      !window.confirm(
        `End your membership now, for a full refund of ${refund}? It stops at once; the business approves the refund.`,
      )
    ) {
      return;
    }
    setProblem(null);
    setSaid(null);
    try {
      const done = await coolOff.mutateAsync({ id: sub.id });
      setSaid(
        done.asked === "unknown"
          ? "We asked the payment provider to end it and did not hear back. It shows here once it answers; the business has been told."
          : `Asked to end it now. A full refund of ${formatMinor(done.refund, done.currency)} is owed once the payment provider confirms; the business approves it.`,
      );
    } catch (e) {
      setProblem(
        coolOffRefusalWords((e as { details?: { rule?: unknown; reason?: unknown } }).details),
      );
    }
  }

  async function onChange(sub: MembershipSubscription) {
    setProblem(null);
    setSaid(null);
    const to = choices.find((c) => c.price.id === priceId);
    if (!to) return;
    try {
      const asked = await change.mutateAsync({
        id: sub.id,
        planId: to.plan.id,
        priceId,
        reason: say("Changed by the {term:customer}"),
      });
      setChoosing(null);
      setSaid(
        asked.asked === "unknown"
          ? "We asked the payment provider and did not hear back. Your plan shows here once it answers."
          : asked.kind === "upgrade"
            ? "Asked to change now. The rest of this period is charged to your card; the new plan shows here once the payment provider confirms it."
            : `Your plan changes on ${day(asked.effectiveAt)}, when this period ends. Nothing is refunded; the new price is charged from then.`,
      );
    } catch (e) {
      const age = ageRefusal(e);
      if (asksBirthDate(age) && memberships.useGiveBirthDate) {
        setNeeds({ sub, asked: age });
        return;
      }
      const details = (e as { details?: { rule?: unknown } }).details;
      setProblem(age ? age.message : changeRefusalWords(details));
    }
  }

  /** The membership's own lines: a cooling off, a plan change waiting, the change of plan chooser. */
  const about = (sub: MembershipSubscription) => {
    const status = statusOf(sub.id);
    const cooling =
      coolingOffWords(status) ?? coolOffProgressWords(status) ?? coolingOffClosedWords(status);
    const item = leavingOf(sub.id);
    const now = leavingNow(item, sub.currency);
    const declined = declinedWords(item);
    const left = now ? null : contractLeftWords(item);
    const notice = now ? null : noticeSays(item);
    const pause = pausingOf(sub.id);
    const paused = pausingNow(pause, sub.currency);
    const offer = pauseOffer(pause);
    const says = [pauseDeclined(pause), offer?.says, pauseLeftNow(pause)].filter(Boolean);
    return (
      <>
        {paused ? (
          <div className="grid gap-2" data-cos="part:memberships.paused">
            {sub.state === "paused" ? null : <p className="font-medium">{paused.title}</p>}
            {paused.says.map((words) => (
              <p key={words} className="text-sm">
                {words}
              </p>
            ))}
            <LeavingLines lines={paused.lines} />
          </div>
        ) : null}
        {says.map((words) => (
          <p key={words} data-cos="part:memberships.pausing.says">
            {words}
          </p>
        ))}
        {now ? (
          <div className="grid gap-2" data-cos="part:memberships.leaving">
            <p className="font-medium">{now.title}</p>
            {now.says ? <p className="text-sm">{now.says}</p> : null}
            <LeavingLines lines={now.lines} />
            {now.staying ? <p className="text-sm">{now.staying}</p> : null}
          </div>
        ) : null}
        {declined ? <p>{declined}</p> : null}
        {left ? <p data-cos="part:memberships.contract.left">{left}</p> : null}
        {notice ? <p data-cos="part:memberships.notice">{notice}</p> : null}
        {cooling ? <p data-testid="cooling-off">{cooling}</p> : null}
        {agreedWords(sub) ? (
          <p data-cos="part:memberships.subscription.agreed">{agreedWords(sub)}</p>
        ) : null}
        {changeWords(sub) ? <p data-testid="subscription-change">{changeWords(sub)}</p> : null}
        {sub.change?.actionUrl && sub.change.state === "requested" ? (
          <div>
            <Button onClick={() => window.location.assign(sub.change?.actionUrl ?? "")}>
              Confirm the new plan's payment
            </Button>
          </div>
        ) : null}
        {choosing === sub.id ? (
          <Form
            className="grid max-w-sm gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void onChange(sub);
            }}
          >
            <Field need="required" missing="Choose a plan" className="gap-2">
              <FieldLabel htmlFor={`change-plan-${sub.id}`}>Move to</FieldLabel>
              <Select value={priceId} onValueChange={setPriceId}>
                <SelectTrigger id={`change-plan-${sub.id}`}>
                  <SelectValue placeholder="Choose a plan" />
                </SelectTrigger>
                <SelectContent>
                  {choices
                    .filter((c) => c.price.id !== sub.priceId)
                    .map((c) => (
                      <SelectItem key={c.price.id} value={c.price.id}>
                        {c.words}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            <p className="text-sm">
              A dearer plan paid as often as yours starts now, and the rest of this period is
              charged to your card. Any other starts when what you have paid for ends.
            </p>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>
                Change plan
              </Button>
              <Button type="button" variant="outline" onClick={() => setChoosing(null)}>
                Keep this plan
              </Button>
            </div>
          </Form>
        ) : null}
      </>
    );
  };

  /** The membership's own buttons: pausing, cooling off and the change of plan. */
  const buttons = (sub: MembershipSubscription) => {
    const status = statusOf(sub.id);
    return (
      <>
        {usePauseSubscription &&
        useUnpauseSubscription &&
        usePauseUntil &&
        usePauseAsk &&
        !status?.coolOff?.open ? (
          <PauseButtons
            hooks={{ useUnpauseSubscription, usePauseAsk }}
            item={pausingOf(sub.id)}
            pay={portal && returnUrl ? () => void onPay() : undefined}
            onOpen={(step) => {
              setSaid(null);
              setProblem(null);
              setPauseStep({ id: sub.id, step });
            }}
            onDone={reread}
          />
        ) : null}
        {status?.offered ? (
          <Button variant="outline" disabled={busy} onClick={() => void onCoolOff(sub, status)}>
            Cancel for a full refund
          </Button>
        ) : status?.coolOff?.askAgain ? (
          <Button variant="outline" disabled={busy} onClick={() => void onCoolOff(sub, status)}>
            Ask again to end it for a full refund
          </Button>
        ) : null}
        {canChangePlan(sub) && !status?.coolOff?.open && choosing !== sub.id ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setPriceId("");
              setChoosing(sub.id);
            }}
          >
            Change plan
          </Button>
        ) : null}
      </>
    );
  };

  if (needs && memberships.useGiveBirthDate) {
    return (
      <BirthDateStep
        asked={needs.asked}
        hooks={{ useGiveBirthDate: memberships.useGiveBirthDate }}
        onCancel={() => setNeeds(null)}
        onGiven={() => {
          setNeeds(null);
          void onChange(needs.sub);
        }}
      />
    );
  }

  const cancelled = all.find((sub) => sub.id === cancelling);
  if (cancelled && useLeaving) {
    return (
      <CancelMembership
        memberships={{ ...memberships, useLeaving }}
        sub={cancelled}
        cooling={statusOf(cancelled.id)}
        onBack={() => setCancelling(null)}
        onDone={() => {
          setCancelling(null);
          void subs.refetch?.();
          void leaving?.refetch?.();
        }}
      />
    );
  }

  const pausedSub = all.find((sub) => sub.id === pauseStep?.id);
  if (
    pauseStep &&
    pausedSub &&
    usePausing &&
    usePauseSubscription &&
    useUnpauseSubscription &&
    usePauseUntil &&
    usePauseAsk
  ) {
    return (
      <PauseMembership
        memberships={{
          usePausing,
          usePauseSubscription,
          useUnpauseSubscription,
          usePauseUntil,
          usePauseAsk,
          ...(memberships.useProofUpload ? { useProofUpload: memberships.useProofUpload } : {}),
        }}
        sub={pausedSub}
        step={pauseStep.step}
        onStep={(step) => setPauseStep({ id: pausedSub.id, step })}
        onBack={() => setPauseStep(null)}
        onDone={() => {
          setPauseStep(null);
          reread();
        }}
      />
    );
  }

  return (
    <section className="grid gap-4" aria-label={t("gym.memberships.mine.title")}>
      {mine.data.holdings.length ? null : <p>You have no membership or pass yet.</p>}
      <Holdings holdings={mine.data.holdings} oneToOnesHref={oneToOnesHref} />
      <MySubscriptions<MembershipSubscription>
        account={{
          useSubscriptions: memberships.useMySubscriptions,
          useCancelSubscription: memberships.useCancelSubscription,
          useResumeSubscription: memberships.useResumeSubscription,
        }}
        label="Your membership's billing"
        empty={null}
        title={titleOf}
        // How long it is paused for is said once, here.
        status={(sub) =>
          (sub.state === "paused" && pausingNow(pausingOf(sub.id), sub.currency)?.title) ||
          subscriptionStatus(sub)
        }
        about={about}
        change={buttons}
        // While a cooling off is under way, it ends the membership: no ordinary cancel beside it.
        cancellable={(sub) => !statusOf(sub.id)?.coolOff?.open && !leavingOf(sub.id)?.leaving}
        resumable={(sub) => {
          const now = leavingOf(sub.id)?.leaving;
          // One that stops with its contract is not theirs to keep: they choose a plan.
          return Boolean(now && now.how !== "stops");
        }}
        {...(useLeaving ? { onCancel: (sub) => setCancelling(sub.id) } : {})}
        words={{
          cancel: "Cancel membership",
          resume: t("gym.memberships.keepMyMembership"),
          confirmCancel: "Cancel? Your membership runs until the period ends.",
          description: () => "Your membership's billing",
        }}
      />
      {cooledOff.map((sub) => (
        <Card key={sub.id} data-kind="cooled-off">
          <CardHeader>
            <CardTitle>{sub.planTitle}</CardTitle>
            <CardDescription>Your membership's billing</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p data-testid="subscription-status">{`Ended${sub.endedAt ? ` on ${day(sub.endedAt)}` : ""}`}</p>
            <p data-testid="cooling-off">{coolOffProgressWords(statusOf(sub.id))}</p>
          </CardContent>
        </Card>
      ))}
      {memberships.useFamily ? (
        <Children
          memberships={{ useFamily: memberships.useFamily, useMine: memberships.useMine }}
        />
      ) : null}
      {said ? <p role="status">{said}</p> : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </section>
  );
}

/** Pause it, ask to, pay first, and for a pause: come back early, make it longer or take it back. */
function PauseButtons({
  hooks,
  item,
  pay,
  onOpen,
  onDone,
}: {
  hooks: Pick<PauseHooks, "useUnpauseSubscription" | "usePauseAsk">;
  item: SubscriptionPausing | undefined;
  /** Opens where what is owed is paid. */
  pay: (() => void) | undefined;
  onOpen: (step: PauseStep) => void;
  onDone: () => void;
}) {
  const unpause = hooks.useUnpauseSubscription();
  const ask = hooks.usePauseAsk();
  const [problem, setProblem] = useState<string | null>(null);
  if (!item) return null;
  const { pause } = item;
  const offer = pauseOffer(item);
  const run = async (what: () => Promise<unknown>) => {
    setProblem(null);
    try {
      await what();
      onDone();
    } catch (e) {
      setProblem(pauseErrorWords(e));
    }
  };
  const button = (words: string, press: () => void, busy = false) => (
    <Button variant="outline" disabled={busy} onClick={press}>
      {words}
    </Button>
  );
  return (
    <>
      {offer?.pause ? button(t("gym.memberships.pausing.title"), () => onOpen("pause")) : null}
      {offer?.pay && pay ? <Button onClick={pay}>{offer.pay}</Button> : null}
      {offer?.ask && !offer.pause
        ? button(t("gym.memberships.pausing.askSend"), () => onOpen("ask"))
        : null}
      {pause?.state === "paused" && pause.canEnd
        ? button(t("gym.memberships.pausing.earlyTitle"), () => onOpen("early"))
        : null}
      {pause?.longer.length
        ? button(t("gym.memberships.pausing.longerTitle"), () => onOpen("longer"))
        : pause?.state === "paused" && item.canAsk
          ? button(t("gym.memberships.pausing.askLonger"), () => onOpen("ask"))
          : null}
      {pause?.state === "planned" && pause.canEnd
        ? button(
            t("gym.memberships.pausing.notPause"),
            () => void run(() => unpause.mutateAsync({ id: item.id })),
            unpause.isPending,
          )
        : null}
      {item.ask
        ? button(
            t("gym.memberships.pausing.askTakeBack"),
            () => void run(() => ask.mutateAsync({ id: item.id, takeBack: true })),
            ask.isPending,
          )
        : null}
      {problem ? <FieldError className="w-full">{problem}</FieldError> : null}
    </>
  );
}

function Holdings({
  holdings,
  oneToOnesHref,
}: {
  holdings: readonly Holding[];
  oneToOnesHref?: string | undefined;
}) {
  return holdings.map((h) => (
    <Card key={h.id} data-kind={h.kind}>
      <CardHeader>
        <CardTitle>{h.title}</CardTitle>
        <CardDescription>
          {[allowsWords(h), worksWhere(h)].filter(Boolean).join(" · ")}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-1">
        <p data-testid="holding-left">{leftWords(h)}</p>
        {daysOf(h) ? <p className="text-sm">{daysOf(h)}</p> : null}
        {oneToOnesHref && bookOneToOneWords(h) ? (
          <div>
            <Button asChild>
              <a href={oneToOnesHref}>{bookOneToOneWords(h)}</a>
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  ));
}

/** Each child the gym linked to the member, with their memberships and passes, under their name. */
function Children({
  memberships,
}: {
  memberships: Pick<MembershipsHooks, "useFamily" | "useMine">;
}) {
  const family = memberships.useFamily();
  const children = family.data?.dependants ?? [];
  return children.map((child) => (
    <Child key={child.personId} child={child} memberships={memberships} />
  ));
}

function Child({
  child,
  memberships,
}: {
  child: { personId: string; name: string };
  memberships: Pick<MembershipsHooks, "useMine">;
}) {
  const theirs = memberships.useMine(child.personId);
  // A child with nothing here, or whose records the host does not show a guardian, shows nothing.
  if (!theirs.data?.holdings.length) return null;
  return (
    <section
      className="grid gap-3"
      aria-label={`${child.name}'s memberships and passes`}
      data-person={child.personId}
    >
      <h3 className="font-medium">{`${child.name}'s memberships and passes`}</h3>
      <Holdings holdings={theirs.data.holdings} />
    </section>
  );
}
