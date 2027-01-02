// A member's memberships and passes in the gym's app (stage 32b), and their section of the app's
// My account (stage 48): what each allows, what is left this week, this month or in all
// (the host's count), when it stops or expires, a child's the gym linked to them under the child's
// name (decision 8), and their membership's billing state in words through My account's one
// subscriptions part (`native-account-subscriptions`), with a plan change or a pause waiting and
// "Manage on the website" (`onManage`, which the account shell gives). They cancel here, on a screen
// that says the last day and what is still to pay first, and can stay after all until then (stage
// 161, ADR 2212). They pause here too, come back early, make it longer or ask staff, on a screen of
// its own (stage 162, ADR 2221). Joining, buying a pass, changing plan and the card are on the web only
// (`noPurchase`: the block lint refuses a billing operation or a purchase here). Cooling off (stage 44 step 7, ADR 0647)
// too: while the host says a new member may end their membership for a full refund, the app says
// until when and that it is done on the website; a membership ended that way says where its refund
// is. The window is the host's, never the app's.
import { accountErrorWords, canCancel, canResume, say } from "@composable-os/client";
import type {
  Holding,
  MembershipSubscription,
  MembershipsHooks,
  SubscriptionPausing,
} from "@composable-os/pack-memberships/client";
import {
  agreedWords,
  allowsWords,
  bookOneToOneWords,
  changeWords,
  contractLeftWords,
  coolingOffClosedWords,
  coolOffProgressWords,
  daysOf,
  declinedWords,
  isLive,
  leavingNow,
  leftWords,
  localDay,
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
import { MySubscriptions } from "../native-account-subscriptions/subscriptions.tsx";
import { Button } from "../native-base/button.tsx";
import { List } from "../native-base/list.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { type AddProof, CancelMembershipScreen, LeavingLines } from "./cancel-screen.tsx";
import { type PauseHooks, PauseMembershipScreen, type PauseStep } from "./pause-screen.tsx";

type Hooks = Pick<MembershipsHooks, "useMine" | "useMySubscriptions" | "useCoolingOff"> &
  Partial<
    Pick<
      MembershipsHooks,
      "useFamily" | "useLeaving" | "useCancelSubscription" | "useResumeSubscription"
    > &
      PauseHooks
  >;

export function MyMembershipsScreen({
  memberships,
  addProof,
  onBookOneToOne,
  onManage,
  cancelOf,
}: {
  memberships: Hooks;
  /** Draws the button that adds a photo of the proof, for leaving free or a pause: the app's camera. */
  addProof?: AddProof;
  /** Opens where one to ones are booked, for "Book your free assessment" on a pass for one. */
  onBookOneToOne?: () => void;
  /** Opens the business's website account page (the account shell gives it). */
  onManage?: () => void;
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
  const { data, isPending, error } = mine;
  const free = data?.holdings.find((h) => bookOneToOneWords(h) !== null);
  const subs = memberships.useMySubscriptions();
  useHoldingsFollow({ useEffect }, mine, subs.data?.items);
  const all = subs.data?.items ?? [];
  const cooling = memberships.useCoolingOff(all.map((sub) => sub.id));
  const statusOf = (id: string) => cooling.data?.items.find((c) => c.subscriptionId === id);
  const cooledOff = all.filter(
    (sub) => !isLive(sub) && statusOf(sub.id)?.coolOff?.state === "ended",
  );
  const { useLeaving, useCancelSubscription, useResumeSubscription } = memberships;
  const leaving = useLeaving?.(all.filter(isLive).map((sub) => sub.id));
  const leavingOf = (id: string) => leaving?.data?.items.find((i) => i.id === id);
  const [cancelling, setCancelling] = useState<string | null>(null);
  // Sent here to cancel one of them (a new price, on What's changed): once it is known that they can.
  const sentFor = useRef<{ subscription: string } | undefined>(undefined);
  useEffect(() => {
    if (!cancelOf || sentFor.current === cancelOf || !leaving?.data) return;
    sentFor.current = cancelOf;
    const item = leaving.data.items.find((i) => i.id === cancelOf.subscription);
    if (item?.options.length) setCancelling(item.id);
  });
  const cancelled = all.find((sub) => sub.id === cancelling);
  // What pausing each takes, and the pause one is in (stage 162).
  const { usePausing, usePauseSubscription, useUnpauseSubscription, usePauseUntil, usePauseAsk } =
    memberships;
  const pausing = usePausing?.(all.filter(isLive).map((sub) => sub.id));
  const pausingOf = (id: string) => pausing?.data?.items.find((i) => i.id === id);
  const [pauseStep, setPauseStep] = useState<{ id: string; step: PauseStep } | null>(null);
  const pausedSub = all.find((sub) => sub.id === pauseStep?.id);
  const pauses =
    usePausing && usePauseSubscription && useUnpauseSubscription && usePauseUntil && usePauseAsk
      ? { usePausing, usePauseSubscription, useUnpauseSubscription, usePauseUntil, usePauseAsk }
      : null;
  const reread = () => {
    void subs.refetch?.();
    void pausing?.refetch?.();
    void leaving?.refetch?.();
  };
  if (cancelled && useLeaving && useCancelSubscription) {
    return (
      <CancelMembershipScreen
        memberships={{ useLeaving, useCancelSubscription }}
        sub={cancelled}
        cooling={statusOf(cancelled.id)}
        addProof={addProof}
        onManage={onManage}
        onBack={() => setCancelling(null)}
        onDone={() => {
          setCancelling(null);
          void subs.refetch?.();
          void leaving?.refetch?.();
        }}
      />
    );
  }
  if (pauseStep && pausedSub && pauses) {
    return (
      <PauseMembershipScreen
        memberships={pauses}
        sub={pausedSub}
        step={pauseStep.step}
        addProof={addProof}
        onStep={(step) => setPauseStep({ id: pausedSub.id, step })}
        onBack={() => setPauseStep(null)}
        onDone={() => {
          setPauseStep(null);
          reread();
        }}
      />
    );
  }
  /** One already leaving, with what is still to pay, or the contract they are in; and the button. */
  const below = (sub: MembershipSubscription) => {
    const item = leavingOf(sub.id);
    const now = leavingNow(item, sub.currency);
    const said = [
      declinedWords(item),
      ...(now ? [] : [contractLeftWords(item), noticeSays(item)]),
    ].filter(Boolean);
    const pause = pausingOf(sub.id);
    const paused = pausingNow(pause, sub.currency);
    const offer = pauseOffer(pause);
    said.push(
      ...[pauseDeclined(pause), offer?.says ?? null, pauseLeftNow(pause)].filter(
        (words) => words !== null,
      ),
    );
    return (
      <>
        {paused ? (
          <>
            {sub.state === "paused" ? null : <Text weight="semibold">{paused.title}</Text>}
            {paused.says.map((words) => (
              <Text key={words}>{words}</Text>
            ))}
            <LeavingLines lines={paused.lines} />
          </>
        ) : null}
        {now ? (
          <>
            <Text weight="semibold">{now.title}</Text>
            {now.says ? <Text>{now.says}</Text> : null}
            <LeavingLines lines={now.lines} />
            {now.staying ? <Text>{now.staying}</Text> : null}
          </>
        ) : null}
        {said.map((words) => (
          <Text key={words}>{words}</Text>
        ))}
        {useResumeSubscription &&
        (canResume(sub) || (item?.leaving && item.leaving.how !== "stops")) ? (
          <Keep
            useResumeSubscription={useResumeSubscription}
            id={sub.id}
            onKept={() => {
              void subs.refetch?.();
              void leaving?.refetch?.();
            }}
          />
        ) : null}
        {pauses && pause && !statusOf(sub.id)?.coolOff?.open ? (
          <PauseButtons
            hooks={pauses}
            item={pause}
            onManage={onManage}
            onOpen={(step) => setPauseStep({ id: sub.id, step })}
            onDone={reread}
          />
        ) : null}
        {useCancelSubscription &&
        item?.options.length &&
        !item.leaving &&
        canCancel(sub) &&
        !statusOf(sub.id)?.coolOff?.open ? (
          <Button
            quiet
            destructive
            label={t("gym.memberships.cancelMembership")}
            onPress={() => setCancelling(sub.id)}
          />
        ) : null}
      </>
    );
  };
  return (
    <Screen title={t("gym.memberships.mine.title")}>
      {isPending ? <PageSkeleton shape="list" label="your memberships" /> : null}
      {error ? <Text accessibilityRole="alert">We could not load your memberships.</Text> : null}
      {data ? (
        <List empty="You have no membership or pass yet.">{holdingRows(data.holdings)}</List>
      ) : null}
      {onBookOneToOne && free ? (
        <Button label={bookOneToOneWords(free) ?? ""} onPress={onBookOneToOne} />
      ) : null}
      <MySubscriptions
        account={{ useSubscriptions: memberships.useMySubscriptions }}
        below={below}
        onManage={onManage}
        empty={null}
        title={titleOf}
        // How long it is paused for is said once, here.
        status={(sub) =>
          (sub.state === "paused" && pausingNow(pausingOf(sub.id), sub.currency)?.title) ||
          subscriptionStatus(sub)
        }
        manageWords={say("Manage your membership on the {term:business}'s website.")}
        about={(sub) => {
          const status = statusOf(sub.id);
          const words = status?.offered
            ? say(
                "You can cancel for a full refund until the end of {day}, on the {term:business}'s website.",
                { day: localDay(status.until) },
              )
            : (coolOffProgressWords(status, { amounts: false }) ?? coolingOffClosedWords(status));
          return [agreedWords(sub), changeWords(sub), words].filter(Boolean).join(" ") || null;
        }}
      />
      {cooledOff.map((sub) => (
        <Text key={sub.id}>
          {`${sub.planTitle}: ${coolOffProgressWords(statusOf(sub.id), { amounts: false }) ?? "Ended"}`}
        </Text>
      ))}
      {memberships.useFamily ? (
        <Children
          memberships={{ useFamily: memberships.useFamily, useMine: memberships.useMine }}
        />
      ) : null}
    </Screen>
  );
}

/** Pause it, ask to, pay first, and for a pause: come back early, make it longer or take it back. */
function PauseButtons({
  hooks,
  item,
  onManage,
  onOpen,
  onDone,
}: {
  hooks: Pick<PauseHooks, "useUnpauseSubscription" | "usePauseAsk">;
  item: SubscriptionPausing;
  /** Opens the business's website account page, where what is owed is paid. */
  onManage: (() => void) | undefined;
  onOpen: (step: PauseStep) => void;
  onDone: () => void;
}) {
  const unpause = hooks.useUnpauseSubscription();
  const ask = hooks.usePauseAsk();
  const [problem, setProblem] = useState<string | null>(null);
  const { pause } = item;
  const offer = pauseOffer(item);
  const run = (what: () => Promise<unknown>) => {
    setProblem(null);
    what().then(onDone, (e) => setProblem(pauseErrorWords(e)));
  };
  return (
    <>
      {offer?.pause ? (
        <Button quiet label={t("gym.memberships.pausing.title")} onPress={() => onOpen("pause")} />
      ) : null}
      {offer?.pay && onManage ? <Button label={offer.pay} onPress={onManage} /> : null}
      {offer?.ask && !offer.pause ? (
        <Button quiet label={t("gym.memberships.pausing.askSend")} onPress={() => onOpen("ask")} />
      ) : null}
      {pause?.state === "paused" && pause.canEnd ? (
        <Button
          quiet
          label={t("gym.memberships.pausing.earlyTitle")}
          onPress={() => onOpen("early")}
        />
      ) : null}
      {pause?.longer.length ? (
        <Button
          quiet
          label={t("gym.memberships.pausing.longerTitle")}
          onPress={() => onOpen("longer")}
        />
      ) : pause?.state === "paused" && item.canAsk ? (
        <Button
          quiet
          label={t("gym.memberships.pausing.askLonger")}
          onPress={() => onOpen("ask")}
        />
      ) : null}
      {pause?.state === "planned" && pause.canEnd ? (
        <Button
          quiet
          label={t("gym.memberships.pausing.notPause")}
          busy={unpause.isPending}
          onPress={() => run(() => unpause.mutateAsync({ id: item.id }))}
        />
      ) : null}
      {item.ask ? (
        <Button
          quiet
          label={t("gym.memberships.pausing.askTakeBack")}
          busy={ask.isPending}
          onPress={() => run(() => ask.mutateAsync({ id: item.id, takeBack: true }))}
        />
      ) : null}
      {problem ? (
        <Text tone="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
    </>
  );
}

/** They stay after all, any time until their last day. */
function Keep({
  useResumeSubscription,
  id,
  onKept,
}: Pick<MembershipsHooks, "useResumeSubscription"> & { id: string; onKept: () => void }) {
  const resume = useResumeSubscription();
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <>
      <Button
        label={t("gym.memberships.keepMyMembership")}
        busy={resume.isPending}
        onPress={() => {
          setProblem(null);
          resume.mutateAsync({ id }).then(onKept, (e) => setProblem(accountErrorWords(e)));
        }}
      />
      {problem ? (
        <Text tone="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
    </>
  );
}

function holdingRows(holdings: readonly Holding[]) {
  return holdings.map((h) => (
    <Row
      key={h.id}
      title={h.title ?? ""}
      detail={[leftWords(h), allowsWords(h), worksWhere(h), daysOf(h)].filter(Boolean).join(" · ")}
    />
  ));
}

/** Each child the gym linked to the member, with their memberships and passes, under their name. */
function Children({
  memberships,
}: {
  memberships: Pick<MembershipsHooks, "useFamily" | "useMine">;
}) {
  const family = memberships.useFamily();
  return (family.data?.dependants ?? []).map((child) => (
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
  if (!theirs.data?.holdings.length) return null;
  return (
    <>
      <Text>{`${child.name}'s memberships and passes`}</Text>
      <List>{holdingRows(theirs.data.holdings)}</List>
    </>
  );
}
