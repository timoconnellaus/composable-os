// Pausing a membership in the phone app (stage 162, ADR 2221): the same lines as the website, from
// the pack's client: from which day, how long, what it means, then one button. It makes a pause
// longer, ends it early and asks staff too. Pausing buys nothing, so it is done here and not on the
// website; a fee goes on a payment they already make. The lengths, the figures and every rule are
// the host's (`subscription.pausing`); it is sent what they were shown, and when it has changed since
// the screen reads it again and says so.
//
// Drawn from the mock-up .kim/mockups/gym/plan-prices/member.html, "Pause". Choosing the day,
// making it longer, coming back early and asking staff are not drawn there.
import {
  lastDayWords,
  lengthSays,
  type MembershipSubscription,
  type MembershipsHooks,
  pausedBookings,
  pauseErrorWords,
  pauseFeeRate,
  pauseInput,
  pauseLeft,
  pauseLines,
  reasonSays,
  type SubscriptionPausing,
  seenPause,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { type ReactNode, useState } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { Field } from "../native-base/field.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Stepper } from "../native-base/stepper.tsx";
import { Text } from "../native-base/text.tsx";
import { type AddProof, LeavingLines } from "./cancel-screen.tsx";

export type PauseHooks = Pick<
  MembershipsHooks,
  "usePausing" | "usePauseSubscription" | "useUnpauseSubscription" | "usePauseUntil" | "usePauseAsk"
>;

/** What the member opened: a new pause, the one they are in, or asking staff. */
export type PauseStep = "pause" | "longer" | "early" | "ask";

const TITLES = {
  pause: "gym.memberships.pausing.title",
  longer: "gym.memberships.pausing.longerTitle",
  early: "gym.memberships.pausing.earlyTitle",
  ask: "gym.memberships.pausing.askTitle",
} as const;

export function PauseMembershipScreen({
  memberships,
  sub,
  step,
  addProof,
  onStep,
  onBack,
  onDone,
}: {
  memberships: PauseHooks;
  sub: MembershipSubscription;
  step: PauseStep;
  /** Draws the button that adds a photo of the proof: the app's camera. */
  addProof?: AddProof | undefined;
  onStep: (step: PauseStep) => void;
  onBack: () => void;
  onDone: () => void;
}) {
  // The day chosen; null: the soonest. The first answer stays while the one for a day loads.
  const [startsOn, setStartsOn] = useState<string | null>(null);
  const soonest = memberships.usePausing([sub.id]);
  const asked = memberships.usePausing([sub.id], { startsOn });
  const of = (data: { items: SubscriptionPausing[] } | undefined) =>
    data?.items.find((i) => i.id === sub.id);
  const first = of(soonest.data);
  const again = () => {
    void soonest.refetch?.();
    void asked.refetch?.();
  };
  const part = { memberships, sub, onAgain: again, onDone };
  return (
    <Screen>
      <BackHeader
        back={sub.planTitle}
        onBack={onBack}
        title={t(TITLES[step])}
        line={
          step === "early"
            ? t("gym.memberships.pausing.earlySays")
            : step === "pause" && first
              ? pauseFeeRate(first.terms, sub.currency)
              : null
        }
      />
      {soonest.isPending ? (
        <Loading />
      ) : !first ? (
        <Problem>{t("gym.memberships.pausing.notLoaded")}</Problem>
      ) : step === "ask" ? (
        <Ask memberships={memberships} item={first} addProof={addProof} onDone={onDone} />
      ) : step === "early" ? (
        <Early {...part} item={first} />
      ) : step === "longer" ? (
        <Longer {...part} item={first} />
      ) : (
        <>
          <StartDay item={first} value={startsOn ?? first.startsOn} onChange={setStartsOn} />
          <Start {...part} item={of(asked.data)} />
          {first.canAsk && first.reasons.length ? (
            <Button
              quiet
              label={t("gym.memberships.pausing.askInstead", {
                reasons: first.reasons.map((r) => r.name).join(", "),
              })}
              onPress={() => onStep("ask")}
            />
          ) : null}
        </>
      )}
    </Screen>
  );
}

const Loading = () => (
  <PageSkeleton inPage shape="record" label={t("gym.memberships.pausing.yourPause")} />
);

function Problem({ children }: { children: string }) {
  return (
    <Text tone="danger" accessibilityRole="alert">
      {children}
    </Text>
  );
}

type Part = {
  memberships: PauseHooks;
  item: SubscriptionPausing;
  sub: MembershipSubscription;
  onAgain: () => void;
  onDone: () => void;
};

/** Sends it, says what the host said when it is refused, and reads the figures again. */
function useSend(onAgain: () => void, onDone: () => void) {
  const [problem, setProblem] = useState<string | null>(null);
  return {
    problem,
    setProblem,
    async send(run: () => Promise<unknown>) {
      setProblem(null);
      try {
        await run();
        onDone();
      } catch (e) {
        setProblem(pauseErrorWords(e));
        onAgain();
      }
    },
  };
}

/** The payment days offered at once; a later one is chosen nearer the time. */
const PAYMENT_DAYS = 6;

/** The day it starts: any from the soonest, or one of their payment days. */
function StartDay({
  item,
  value,
  onChange,
}: {
  item: SubscriptionPausing;
  value: string;
  onChange: (day: string) => void;
}) {
  const days = item.paymentDays.filter((d) => d >= item.soonest).slice(0, PAYMENT_DAYS);
  return (
    <>
      {item.terms?.starts === "payment" ? (
        <>
          <GroupHeading label={t("gym.memberships.pausing.startDay")} hasCount={false} />
          <List>
            {days.map((day, at) => (
              <OptionRow
                key={day}
                divider={at > 0}
                title={lastDayWords(day)}
                selected={day === value}
                onPress={() => onChange(day)}
              />
            ))}
          </List>
        </>
      ) : (
        <>
          <GroupHeading label={t("gym.memberships.pausing.startDay")} hasCount={false} />
          <DatePickerField
            mode="date"
            label={t("gym.memberships.pausing.startDay")}
            value={value}
            years={{ from: Number(item.soonest.slice(0, 4)), to: Number(item.latest.slice(0, 4)) }}
            onSave={onChange}
          />
        </>
      )}
      {item.soonestWhy ? <Text tone="muted">{item.soonestWhy}</Text> : null}
    </>
  );
}

/** The bookings that go, what is left after it, and the button. */
function Confirm({
  bookings = [],
  left,
  problem,
  children,
}: {
  bookings?: string[];
  left?: string | null;
  problem: string | null;
  children: ReactNode;
}) {
  return (
    <>
      {bookings.length ? (
        <Text>{`${t("gym.memberships.pausing.bookingsGo")}: ${bookings.join("; ")}.`}</Text>
      ) : null}
      {problem ? <Problem>{problem}</Problem> : null}
      {left ? <Text tone="muted">{left}</Text> : null}
      {children}
    </>
  );
}

function Start({
  memberships,
  item,
  sub,
  onAgain,
  onDone,
}: Omit<Part, "item"> & { item: SubscriptionPausing | undefined }) {
  const pause = memberships.usePauseSubscription();
  const { problem, send, setProblem } = useSend(onAgain, onDone);
  const [at, setAt] = useState(0);
  if (!item) return <Loading />;
  const { terms, lengths, refusal } = item;
  const chosen = lengths[Math.min(at, lengths.length - 1)];
  if (!chosen || !terms || refusal) {
    return <Problem>{refusal?.message ?? t("gym.memberships.pausing.notLoaded")}</Problem>;
  }
  const words = lengthSays(chosen, terms.unit);
  return (
    <>
      <GroupHeading label={t("gym.memberships.pausing.howLong")} hasCount={false} />
      <Stepper
        size="large"
        label={t("gym.memberships.pausing.howLong")}
        value={lengths.indexOf(chosen)}
        max={lengths.length - 1}
        text={words}
        onChange={(next) => {
          setAt(next);
          setProblem(null);
        }}
      />
      <LeavingLines lines={pauseLines(item, chosen, sub.currency, { from: item.startsOn })} />
      <Confirm
        bookings={pausedBookings(item, chosen.until)}
        left={pauseLeft(terms, chosen.left, "after")}
        problem={problem}
      >
        <Button
          size="large"
          label={
            chosen.count === null
              ? t("gym.memberships.pausing.pauseUntil", { length: words })
              : t("gym.memberships.pausing.pauseFor", { length: words })
          }
          busy={pause.isPending}
          onPress={() => void send(() => pause.mutateAsync(pauseInput(item, chosen)))}
        />
      </Confirm>
    </>
  );
}

function Longer({ memberships, item, sub, onAgain, onDone }: Part) {
  const move = memberships.usePauseUntil();
  const { problem, send, setProblem } = useSend(onAgain, onDone);
  const [at, setAt] = useState(0);
  const lengths = item.pause?.longer ?? [];
  const chosen = lengths[Math.min(at, lengths.length - 1)];
  if (!chosen || !item.terms) {
    return <Problem>{t("gym.memberships.pausing.notLoaded")}</Problem>;
  }
  return (
    <>
      <Stepper
        size="large"
        label={t("gym.memberships.pausing.howLong")}
        value={lengths.indexOf(chosen)}
        max={lengths.length - 1}
        text={lengthSays(chosen, item.terms.unit)}
        onChange={(next) => {
          setAt(next);
          setProblem(null);
        }}
      />
      <LeavingLines lines={pauseLines(item, chosen, sub.currency)} />
      <Confirm
        bookings={pausedBookings(item, chosen.until)}
        left={pauseLeft(item.terms, chosen.left, "after")}
        problem={problem}
      >
        <Button
          size="large"
          label={t("gym.memberships.pausing.longerDo", { day: lastDayWords(chosen.backOn) })}
          busy={move.isPending}
          onPress={() =>
            void send(() =>
              move.mutateAsync({ id: item.id, backOn: chosen.backOn, seen: seenPause(chosen) }),
            )
          }
        />
      </Confirm>
    </>
  );
}

function Early({ memberships, item, sub, onAgain, onDone }: Part) {
  const unpause = memberships.useUnpauseSubscription();
  const { problem, send } = useSend(onAgain, onDone);
  const now = item.pause?.endNow;
  if (!now) return <Problem>{t("gym.memberships.pausing.notLoaded")}</Problem>;
  return (
    <>
      <LeavingLines lines={pauseLines(item, now, sub.currency, { back: "now" })} />
      <Confirm problem={problem}>
        <Button
          size="large"
          label={t("gym.memberships.pausing.earlyDo")}
          busy={unpause.isPending}
          onPress={() =>
            void send(() => unpause.mutateAsync({ id: item.id, seen: seenPause(now) }))
          }
        />
      </Confirm>
    </>
  );
}

/** For a special reason, or on a plan where staff agree to every pause. */
function Ask({
  memberships,
  item,
  addProof,
  onDone,
}: Pick<Part, "memberships" | "item" | "onDone"> & { addProof?: AddProof | undefined }) {
  const ask = memberships.usePauseAsk();
  const { problem, send, setProblem } = useSend(() => {}, onDone);
  const paused = item.pause?.state === "paused";
  const plain = item.terms?.who === "ask";
  const [special, setSpecial] = useState<string | null>(
    plain ? null : (item.reasons[0]?.id ?? null),
  );
  const [backOn, setBackOn] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [proof, setProof] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const reason = item.reasons.find((r) => r.id === special);
  const choices = [
    ...item.reasons.map((r) => ({ id: r.id as string | null, name: r.name, says: reasonSays(r) })),
    ...(plain ? [{ id: null, name: t("gym.memberships.leaving.somethingElse"), says: "" }] : []),
  ];
  const [year] = item.soonest.split("-").map(Number);
  return (
    <>
      {item.reasons.length ? (
        <>
          <GroupHeading label={t("gym.memberships.pausing.askWhy")} hasCount={false} />
          <List>
            {choices.map((c, at) => (
              <OptionRow
                key={c.id ?? "other"}
                divider={at > 0}
                title={c.name}
                detail={c.says}
                selected={special === c.id}
                onPress={() => {
                  setSpecial(c.id);
                  setProblem(null);
                }}
              />
            ))}
          </List>
        </>
      ) : null}
      {reason?.proof ? (
        addProof ? (
          addProof({
            onAdded: (photo) => {
              setProof(photo.id);
              setProblem(null);
            },
            onRemoved: () => setProof(null),
            onSending: setSending,
          })
        ) : (
          <Text>{t("gym.memberships.pausing.askProofUs")}</Text>
        )
      ) : null}
      <DatePickerField
        mode="date"
        need="optional"
        label={t("gym.memberships.pausing.askBack")}
        value={backOn}
        years={{ from: year ?? 0, to: (year ?? 0) + 2 }}
        onSave={setBackOn}
        onRemove={() => setBackOn(null)}
      />
      <Field
        label={t("gym.memberships.pausing.askAdd")}
        need="optional"
        maxLength={500}
        multiline
        value={why}
        onChangeText={setWhy}
      />
      <Confirm
        problem={problem}
        left={t(paused ? "gym.memberships.pausing.askPaused" : "gym.memberships.pausing.askedSays")}
      >
        <Button
          size="large"
          label={t("gym.memberships.pausing.askSend")}
          busy={ask.isPending}
          disabled={sending || (reason?.proof === true && !addProof)}
          onPress={() => {
            if (reason?.proof && !proof) {
              setProblem(t("gym.memberships.leaving.proofMissing"));
              return;
            }
            void send(() =>
              ask.mutateAsync({
                id: item.id,
                ...(special ? { special } : {}),
                ...(reason?.proof && proof ? { proof } : {}),
                ...(backOn ? { backOn } : {}),
                ...(why.trim() ? { why: why.trim() } : {}),
              }),
            );
          }}
        />
      </Confirm>
    </>
  );
}
