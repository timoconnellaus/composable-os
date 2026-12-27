// A member's memberships and passes in the gym's app (stage 32b), and their section of the app's
// My account (stage 48): what each allows, what is left this week, this month or in all
// (the host's count), when it stops or expires, a child's the gym linked to them under the child's
// name (decision 8), and their membership's billing state in words through My account's one
// subscriptions part (`native-account-subscriptions`), with a plan change or a pause waiting and
// "Manage on the website" (`onManage`, which the account shell gives). They cancel here, on a screen
// that says the last day and what is still to pay first, and can stay after all until then (stage
// 161, ADR 2212). Joining, buying a pass, changing plan and the card are on the web only
// (`noPurchase`: the block lint refuses a billing operation or a purchase here). Cooling off (stage 44 step 7, ADR 0647)
// too: while the host says a new member may end their membership for a full refund, the app says
// until when and that it is done on the website; a membership ended that way says where its refund
// is. The window is the host's, never the app's.
import { accountErrorWords, canCancel, canResume, say } from "@composable-os/client";
import type {
  Holding,
  MembershipSubscription,
  MembershipsHooks,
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
  subscriptionStatus,
  worksWhere,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useState } from "react";
import { MySubscriptions } from "../native-account-subscriptions/subscriptions.tsx";
import { Button } from "../native-base/button.tsx";
import { List } from "../native-base/list.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { type AddProof, CancelMembershipScreen, LeavingLines } from "./cancel-screen.tsx";

type Hooks = Pick<MembershipsHooks, "useMine" | "useMySubscriptions" | "useCoolingOff"> &
  Partial<
    Pick<
      MembershipsHooks,
      "useFamily" | "useLeaving" | "useCancelSubscription" | "useResumeSubscription"
    >
  >;

export function MyMembershipsScreen({
  memberships,
  addProof,
  onBookOneToOne,
  onManage,
}: {
  memberships: Hooks;
  /** Draws the button that adds a photo of the proof, for leaving free: the app's camera. */
  addProof?: AddProof;
  /** Opens where one to ones are booked, for "Book your free assessment" on a pass for one. */
  onBookOneToOne?: () => void;
  /** Opens the business's website account page (the account shell gives it). */
  onManage?: () => void;
}) {
  const { data, isPending, error } = memberships.useMine();
  const free = data?.holdings.find((h) => bookOneToOneWords(h) !== null);
  const subs = memberships.useMySubscriptions();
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
  const cancelled = all.find((sub) => sub.id === cancelling);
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
  /** One already leaving, with what is still to pay, or the contract they are in; and the button. */
  const below = (sub: MembershipSubscription) => {
    const item = leavingOf(sub.id);
    const now = leavingNow(item, sub.currency);
    const said = [
      declinedWords(item),
      ...(now ? [] : [contractLeftWords(item), noticeSays(item)]),
    ].filter(Boolean);
    return (
      <>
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
    <Screen title="My memberships">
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
        status={subscriptionStatus}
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
