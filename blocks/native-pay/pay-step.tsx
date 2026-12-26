// Paying by card in the mobile app for something used in person (stage 171, ADRs 2310 to 2312;
// agreed mock-ups: .kim/mockups/gym/plans/member.html "room", .kim/mockups/gym/coaching/
// "book-a-coach"): what it is, until when it is held, what pays, and one button that says the
// amount. The app opens the payment provider's own page in a browser sheet, or charges the card the
// person has with the business already. There is no card field here, and nothing is worked out here:
// the amount, the split with credit and how it went are the host's answers, asked again each time
// the person comes back.
import {
  formatMinor,
  heldUntilWords,
  type InAppOffer,
  PAY_WORDS,
  type PayInApp,
  type PayOutcome,
  payNowWords,
  savedCardWords,
} from "@composable-os/client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";

/** What pays: the card they have here already, or one they type on the provider's page. */
export type PayWay = "saved" | "page";

export interface HeldOrder {
  id: string;
  /** How long a place is held for, for the words when that runs out; null: none is, or not known. */
  minutes: number | null;
}

/** An app that was given no way to pay by card: nothing is asked, and nothing is offered. */
const NO_OFFER: PayInApp["hooks"]["useOffer"] = () => ({
  data: undefined,
  isPending: false,
  error: null,
});

/**
 * Whether the person can pay here and with which card, for a screen that may have been given no
 * `pay`; `of` also asks what one thing costs them, and null asks nothing yet.
 */
export function usePayOffer(
  pay: PayInApp | undefined,
  of?: { object: string; values: Record<string, unknown> } | null,
): InAppOffer | null {
  const { useOffer } = pay?.hooks ?? { useOffer: NO_OFFER };
  return useOffer(of).data ?? null;
}

export function PayStep({
  pay,
  order,
  what,
  title = "Pay",
  back,
  onBack,
  onPaid,
  onGone,
  onPaying,
  start,
  keep = false,
}: {
  pay: PayInApp;
  order: HeldOrder;
  /** What is being bought, a row each: the room, the time. */
  what: readonly { title: string; detail?: string }[];
  title?: string;
  back: string;
  /** The way back. What was held is let go first, unless `keep`. */
  onBack: () => void;
  /** The host has it paid and booked. */
  onPaid: () => void;
  /** The time ran out, or it can't be paid for here: what to say where they go next. */
  onGone: (words: string) => void;
  /** The payment is on its way and the host has not heard: it books it when it does. */
  onPaying: (words: string) => void;
  /** Chosen and pressed on the page before: pays at once, unless credit changes the amount. */
  start?: PayWay | undefined;
  /** Opened again later: the way back leaves the place held, and a button gives it up. */
  keep?: boolean;
}) {
  useWholeScreen();
  const { useOffer, useHeld, useInAppToPay, usePayFor } = pay.hooks;
  const [useCredit, setUseCredit] = useState(true);
  const [way, setWay] = useState<PayWay | null>(start ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [after, setAfter] = useState<"paying" | "unknown" | null>(null);
  const offer = useOffer();
  const held = useHeld(order.id);
  const toPay = useInAppToPay(order.id, useCredit);
  const run = usePayFor();
  const started = useRef(false);

  const card = offer.data?.card ?? null;
  const chosen: PayWay = card && way !== "page" ? "saved" : "page";
  const owed = toPay.data;

  function settle(outcome: PayOutcome) {
    setBusy(false);
    if (outcome.result === "paid") return onPaid();
    if (outcome.result === "gone") return onGone(outcome.words);
    if (outcome.result === "paying") return setAfter("paying");
    setProblem(outcome.words);
    setAfter(outcome.result === "unknown" ? "unknown" : null);
    void toPay.refetch?.();
    void held.refetch?.();
  }

  async function payNow() {
    if (busy || !owed) return;
    setBusy(true);
    setProblem(null);
    settle(
      await run.pay(pay.sheet, order, {
        savedCard: chosen === "saved" && owed.card > 0,
        credit: useCredit,
        amount: owed.card,
      }),
    );
  }

  async function lookAgain() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    settle(await run.lookAgain(order));
  }

  /** Gives the place back; false when the host would not (a payment is on its way) or did not answer. */
  async function letGo(): Promise<boolean> {
    setBusy(true);
    const gone = await run.letGo(order.id).then(
      () => true,
      () => false,
    );
    setBusy(false);
    return gone;
  }

  async function cancelIt() {
    if (await letGo()) onGone("Cancelled. You haven't paid anything.");
    else settle(await run.lookAgain(order));
  }

  // How it stood when this was opened, and once its time is up: paid on another phone, paid just as
  // the app closed, or gone.
  const state = held.data?.state;
  const until = held.data?.expiresAt ?? null;
  const settleRef = useRef(settle);
  settleRef.current = settle;
  const againRef = useRef(lookAgain);
  againRef.current = lookAgain;
  useEffect(() => {
    if (state === "paid") settleRef.current({ result: "paid" });
    else if (state === "gone") void againRef.current();
    else if (state === "paying") setAfter("paying");
  }, [state]);
  useEffect(() => {
    if (!until || busy || after) return;
    const timer = setTimeout(
      () => void againRef.current(),
      Math.max(0, Date.parse(until) - Date.now()) + 1000,
    );
    return () => clearTimeout(timer);
  }, [until, busy, after]);

  // One press on the page before is one press: with nothing to add to the amount seen there, the
  // payment starts by itself, once.
  const payRef = useRef(payNow);
  payRef.current = payNow;
  const ready = Boolean(start && owed && offer.data && state === "to_pay");
  const asSeen = owed ? owed.creditToUse === 0 && owed.giftCard === 0 : false;
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    if (asSeen) void payRef.current();
  }, [ready, asSeen]);

  if (after === "paying") {
    return (
      <Whole
        back={back}
        onBack={() => onPaying(PAY_WORDS.late)}
        title={title}
        foot={<Button size="large" label="Done" onPress={() => onPaying(PAY_WORDS.late)} />}
      >
        <NoticeCard
          title={PAY_WORDS.late}
          line="The bank is taking a while. It's booked as soon as they tell us, and you'll get an email."
        />
      </Whole>
    );
  }
  const now = owed ? `${formatMinor(owed.card, owed.currency)} now` : "";
  const unread = !owed && toPay.error;
  return (
    <Whole
      back={back}
      onBack={() => {
        if (busy) return;
        // Nobody knows yet whether that was paid: it is not given up behind their back.
        if (keep || after === "unknown") onBack();
        else void letGo().then(onBack);
      }}
      title={title}
      problem={problem ?? (unread ? PAY_WORDS.offline : null)}
      foot={
        after === "unknown" ? (
          <Button size="large" label="Look again" busy={busy} onPress={() => void lookAgain()} />
        ) : unread ? (
          <Button size="large" label="Try again" onPress={() => void toPay.refetch?.()} />
        ) : (
          <Button
            size="large"
            label={busy ? PAY_WORDS.paying : owed ? payNowWords(owed) : "Pay"}
            busy={busy || !owed}
            onPress={() => void payNow()}
          />
        )
      }
    >
      <List>
        {what.map((row) => (
          <Row key={row.title} title={row.title} detail={row.detail ?? ""} />
        ))}
      </List>
      {until && state === "to_pay" && (order.minutes !== null || keep) ? (
        <Text tone="muted">{heldUntilWords(until)}</Text>
      ) : null}
      {owed && owed.card > 0 ? (
        <>
          <GroupHeading label="Pay with" hasCount={false} />
          <List>
            {card ? (
              <OptionRow
                title={now}
                detail={savedCardWords(card)}
                selected={chosen === "saved"}
                onPress={() => {
                  if (!busy) setWay("saved");
                }}
              />
            ) : null}
            <OptionRow
              divider={Boolean(card)}
              title={card ? "Another card" : now}
              detail="On our secure payment page"
              selected={chosen === "page"}
              onPress={() => {
                if (!busy) setWay("page");
              }}
            />
          </List>
        </>
      ) : null}
      {owed && owed.creditToUse > 0 ? (
        <>
          <Text tone="muted">
            {useCredit
              ? `${formatMinor(owed.creditToUse, owed.currency)} of your credit is used first.`
              : `You have ${formatMinor(owed.creditToUse, owed.currency)} of credit to use.`}
          </Text>
          <Button
            quiet
            label={useCredit ? "Keep my credit" : "Use my credit"}
            disabled={busy}
            onPress={() => setUseCredit(!useCredit)}
          />
        </>
      ) : null}
      {keep ? (
        <Button
          quiet
          destructive
          size="large"
          label="Cancel booking"
          disabled={busy}
          onPress={() => void cancelIt()}
        />
      ) : null}
    </Whole>
  );
}

/** The whole phone: the way back, the page, and the one press along the foot. */
function Whole({
  back,
  onBack,
  title,
  problem,
  children,
  foot,
}: {
  back: string;
  onBack: () => void;
  title: string;
  problem?: string | null;
  children: ReactNode;
  foot: ReactNode;
}) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={title} line={null} />
          {problem ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Banner tone="attention" message={problem} />
            </View>
          ) : null}
          {children}
        </Screen>
      </View>
      <ActionBar actions={foot} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
});
