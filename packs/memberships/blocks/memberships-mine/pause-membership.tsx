// Pausing a membership on the website (stage 162, ADR 2221): from which day, how long, then what it
// means, before one button. The same screen makes a pause longer and ends it early, and asks staff
// for one the rules don't let a member take. The lengths, the fee and every rule are the host's
// (`subscription.pausing`), and it is sent what they were shown, so what they press on is what is
// charged; when it has changed since, the screen reads it again and says so.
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
import { type ReactNode, useId, useState } from "react";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageBack, PageBackMark } from "../ui-page-layout/page-layout.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { LeavingLines } from "./cancel-membership.tsx";
import { Proof } from "./proof.tsx";

export type PauseHooks = Pick<
  MembershipsHooks,
  "usePausing" | "usePauseSubscription" | "useUnpauseSubscription" | "usePauseUntil" | "usePauseAsk"
> &
  Partial<Pick<MembershipsHooks, "useProofUpload">>;

/** What the member opened: a new pause, the one they are in, or asking staff. */
export type PauseStep = "pause" | "longer" | "early" | "ask";

const TITLES = {
  pause: "gym.memberships.pausing.title",
  longer: "gym.memberships.pausing.longerTitle",
  early: "gym.memberships.pausing.earlyTitle",
  ask: "gym.memberships.pausing.askTitle",
} as const;

export function PauseMembership({
  memberships,
  sub,
  step,
  onStep,
  onBack,
  onDone,
}: {
  memberships: PauseHooks;
  sub: MembershipSubscription;
  step: PauseStep;
  onStep: (step: PauseStep) => void;
  onBack: () => void;
  onDone: () => void;
}) {
  // The day chosen; null: the soonest. The first answer stays while the one for a day loads.
  const [startsOn, setStartsOn] = useState<string | null>(null);
  const soonest = memberships.usePausing([sub.id]);
  const asked = memberships.usePausing([sub.id], { startsOn });
  const id = useId();
  const of = (data: { items: SubscriptionPausing[] } | undefined) =>
    data?.items.find((i) => i.id === sub.id);
  const first = of(soonest.data);
  const again = () => {
    void soonest.refetch?.();
    void asked.refetch?.();
  };
  return (
    <section
      className="grid w-full max-w-lg gap-4"
      aria-labelledby={`${id}-title`}
      data-cos="part:memberships.pause"
    >
      <PageBack
        href="#"
        onClick={(e) => {
          e.preventDefault();
          onBack();
        }}
      >
        <PageBackMark />
        {sub.planTitle}
      </PageBack>
      <div className="grid gap-1">
        <h2 id={`${id}-title`} className="font-heading text-2xl tracking-tight">
          {t(TITLES[step])}
        </h2>
        {step === "early" ? (
          <p className="text-muted-foreground">{t("gym.memberships.pausing.earlySays")}</p>
        ) : step === "pause" && first?.terms ? (
          <p className="text-muted-foreground">{pauseFeeRate(first.terms, sub.currency)}</p>
        ) : null}
      </div>
      {soonest.isPending ? (
        <Working />
      ) : !first ? (
        <FieldError>{t("gym.memberships.pausing.notLoaded")}</FieldError>
      ) : step === "ask" ? (
        <Ask memberships={memberships} item={first} onDone={onDone} />
      ) : step === "early" ? (
        <Early memberships={memberships} item={first} sub={sub} onAgain={again} onDone={onDone} />
      ) : step === "longer" ? (
        <Longer memberships={memberships} item={first} sub={sub} onAgain={again} onDone={onDone} />
      ) : (
        <>
          <StartDay item={first} value={startsOn ?? first.startsOn} onChange={setStartsOn} />
          <Start
            memberships={memberships}
            item={of(asked.data)}
            sub={sub}
            onAgain={again}
            onDone={onDone}
          />
          {first.canAsk && first.reasons.length ? (
            <Button
              type="button"
              variant="link"
              className="h-auto min-h-11 justify-self-start p-0 text-left whitespace-normal"
              onClick={() => onStep("ask")}
            >
              {t("gym.memberships.pausing.askInstead", {
                reasons: first.reasons.map((r) => r.name).join(", "),
              })}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}

/** While the host works out the figures: the shape of them, and what is loading for a screen reader. */
function Working() {
  return (
    <Skeleton
      className="h-64"
      role="status"
      aria-busy="true"
      aria-label={t("gym.memberships.pausing.loading")}
    />
  );
}

type Part = {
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
    forget: () => setProblem(null),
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
  const id = useId();
  const days = item.paymentDays.filter((d) => d >= item.soonest);
  return (
    <Field className="gap-2">
      <FieldLabel htmlFor={id}>{t("gym.memberships.pausing.startDay")}</FieldLabel>
      {item.terms?.starts === "payment" ? (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id} className="h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {days.slice(0, 26).map((day) => (
              <SelectItem key={day} value={day}>
                {lastDayWords(day)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          id={id}
          type="date"
          className="h-11"
          min={item.soonest}
          max={item.latest}
          value={value}
          aria-describedby={item.soonestWhy ? `${id}-why` : undefined}
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
        />
      )}
      {item.soonestWhy ? (
        <FieldDescription id={`${id}-why`}>{item.soonestWhy}</FieldDescription>
      ) : null}
    </Field>
  );
}

/** How long, pressed up and down through the lengths the host allows. */
function LengthStepper({
  words,
  at,
  count,
  onChange,
}: {
  words: string;
  at: number;
  count: number;
  onChange: (at: number) => void;
}) {
  const press = "size-11 rounded-full text-lg";
  return (
    <fieldset
      aria-label={t("gym.memberships.pausing.howLong")}
      className="flex min-w-0 items-center justify-between gap-4 rounded-xl border border-border bg-card p-4"
    >
      <Button
        type="button"
        variant="outline"
        className={press}
        aria-label={t("gym.memberships.pausing.shorter")}
        disabled={at === 0}
        onClick={() => onChange(at - 1)}
      >
        −
      </Button>
      <span className="text-center text-2xl font-semibold tabular-nums" aria-live="polite">
        {words}
      </span>
      <Button
        type="button"
        variant="outline"
        className={press}
        aria-label={t("gym.memberships.pausing.longer")}
        disabled={at === count - 1}
        onClick={() => onChange(at + 1)}
      >
        +
      </Button>
    </fieldset>
  );
}

/** The lines, the bookings that go, what is left after it, and the button. */
function Confirm({
  children,
  bookings = [],
  left,
  problem,
}: {
  children: ReactNode;
  bookings?: string[];
  left?: string | null;
  problem: string | null;
}) {
  return (
    <>
      {bookings.length ? (
        <div className="grid gap-1 text-sm">
          <p className="font-medium">{t("gym.memberships.pausing.bookingsGo")}</p>
          <ul className="grid gap-0.5 text-muted-foreground">
            {bookings.map((words) => (
              <li key={words}>{words}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {problem ? (
        <Alert variant="warning">
          <AlertTitle className="line-clamp-none">{problem}</AlertTitle>
        </Alert>
      ) : null}
      <div className="grid gap-2">
        {left ? <p className="text-sm">{left}</p> : null}
        {children}
      </div>
    </>
  );
}

function Start({
  memberships,
  item,
  sub,
  onAgain,
  onDone,
}: Omit<Part, "item"> & { memberships: PauseHooks; item: SubscriptionPausing | undefined }) {
  const pause = memberships.usePauseSubscription();
  const { problem, send, forget } = useSend(onAgain, onDone);
  const [at, setAt] = useState(0);
  if (!item) return <Working />;
  const { terms, lengths, refusal } = item;
  const chosen = lengths[Math.min(at, lengths.length - 1)];
  if (!chosen || !terms || refusal) {
    return (
      <Alert variant="warning">
        <AlertTitle className="line-clamp-none">
          {refusal?.message ?? t("gym.memberships.pausing.notLoaded")}
        </AlertTitle>
      </Alert>
    );
  }
  const words = lengthSays(chosen, terms.unit);
  return (
    <>
      <div className="grid gap-2">
        <h3 className="text-base font-semibold">{t("gym.memberships.pausing.howLong")}</h3>
        <LengthStepper
          words={words}
          at={lengths.indexOf(chosen)}
          count={lengths.length}
          onChange={(next) => {
            setAt(next);
            forget();
          }}
        />
      </div>
      <LeavingLines lines={pauseLines(item, chosen, sub.currency, { from: item.startsOn })} />
      <Confirm
        bookings={pausedBookings(item, chosen.until)}
        left={pauseLeft(terms, chosen.left, "after")}
        problem={problem}
      >
        <Button
          size="touch"
          disabled={pause.isPending}
          onClick={() => void send(() => pause.mutateAsync(pauseInput(item, chosen)))}
        >
          {chosen.count === null
            ? t("gym.memberships.pausing.pauseUntil", { length: words })
            : t("gym.memberships.pausing.pauseFor", { length: words })}
        </Button>
      </Confirm>
    </>
  );
}

function Longer({
  memberships,
  item,
  sub,
  onAgain,
  onDone,
}: Part & {
  memberships: PauseHooks;
}) {
  const move = memberships.usePauseUntil();
  const { problem, send, forget } = useSend(onAgain, onDone);
  const [at, setAt] = useState(0);
  const lengths = item.pause?.longer ?? [];
  const chosen = lengths[Math.min(at, lengths.length - 1)];
  if (!chosen || !item.terms) {
    return <FieldError>{t("gym.memberships.pausing.notLoaded")}</FieldError>;
  }
  return (
    <>
      <LengthStepper
        words={lengthSays(chosen, item.terms.unit)}
        at={lengths.indexOf(chosen)}
        count={lengths.length}
        onChange={(next) => {
          setAt(next);
          forget();
        }}
      />
      <LeavingLines lines={pauseLines(item, chosen, sub.currency)} />
      <Confirm
        bookings={pausedBookings(item, chosen.until)}
        left={pauseLeft(item.terms, chosen.left, "after")}
        problem={problem}
      >
        <Button
          size="touch"
          disabled={move.isPending}
          onClick={() =>
            void send(() =>
              move.mutateAsync({ id: item.id, backOn: chosen.backOn, seen: seenPause(chosen) }),
            )
          }
        >
          {t("gym.memberships.pausing.longerDo", { day: lastDayWords(chosen.backOn) })}
        </Button>
      </Confirm>
    </>
  );
}

function Early({
  memberships,
  item,
  sub,
  onAgain,
  onDone,
}: Part & {
  memberships: PauseHooks;
}) {
  const unpause = memberships.useUnpauseSubscription();
  const { problem, send } = useSend(onAgain, onDone);
  const now = item.pause?.endNow;
  if (!now) return <FieldError>{t("gym.memberships.pausing.notLoaded")}</FieldError>;
  return (
    <>
      <LeavingLines lines={pauseLines(item, now, sub.currency, { back: "now" })} />
      <Confirm problem={problem}>
        <Button
          size="touch"
          disabled={unpause.isPending}
          onClick={() =>
            void send(() => unpause.mutateAsync({ id: item.id, seen: seenPause(now) }))
          }
        >
          {t("gym.memberships.pausing.earlyDo")}
        </Button>
      </Confirm>
    </>
  );
}

/** For a special reason, or on a plan where staff agree to every pause. */
function Ask({
  memberships,
  item,
  onDone,
}: {
  memberships: PauseHooks;
  item: SubscriptionPausing;
  onDone: () => void;
}) {
  const ask = memberships.usePauseAsk();
  const { problem, send, forget } = useSend(() => {}, onDone);
  const id = useId();
  const paused = item.pause?.state === "paused";
  const plain = item.terms?.who === "ask";
  const [special, setSpecial] = useState(plain ? "" : (item.reasons[0]?.id ?? ""));
  const [backOn, setBackOn] = useState("");
  const [why, setWhy] = useState("");
  const [proof, setProof] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [sending, setSending] = useState(false);
  const reason = item.reasons.find((r) => r.id === special);
  const choices = [
    ...item.reasons.map((r) => ({ id: r.id, name: r.name, says: reasonSays(r) })),
    ...(plain ? [{ id: "", name: t("gym.memberships.leaving.somethingElse"), says: "" }] : []),
  ];
  return (
    <>
      {item.reasons.length ? (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-base font-semibold">
            {t("gym.memberships.pausing.askWhy")}
          </legend>
          <RadioGroup
            className="gap-2"
            value={special}
            onValueChange={(next) => {
              setSpecial(next);
              setMissing(false);
              forget();
            }}
            aria-label={t("gym.memberships.pausing.askWhy")}
          >
            {choices.map((c) => (
              <FieldLabel
                key={c.id}
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-card dark:has-data-[state=checked]:bg-card"
              >
                <RadioGroupItem value={c.id} />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="font-medium">{c.name}</span>
                  {c.says ? (
                    <span className="text-sm font-normal text-muted-foreground">{c.says}</span>
                  ) : null}
                </span>
              </FieldLabel>
            ))}
          </RadioGroup>
        </fieldset>
      ) : null}
      {reason?.proof ? (
        memberships.useProofUpload ? (
          <Proof
            useProofUpload={memberships.useProofUpload}
            added={proof !== null}
            missing={missing}
            onAdded={(file) => {
              setProof(file);
              setMissing(false);
            }}
            onSending={setSending}
          />
        ) : (
          <p className="text-sm">{t("gym.memberships.pausing.askProofUs")}</p>
        )
      ) : null}
      <Field need="optional" className="gap-2">
        <FieldLabel htmlFor={`${id}-back`}>{t("gym.memberships.pausing.askBack")}</FieldLabel>
        <Input
          id={`${id}-back`}
          type="date"
          className="h-11"
          min={item.soonest}
          value={backOn}
          onChange={(e) => setBackOn(e.target.value)}
        />
      </Field>
      <Field need="optional" className="gap-2">
        <FieldLabel htmlFor={`${id}-why`}>{t("gym.memberships.pausing.askAdd")}</FieldLabel>
        <Textarea
          id={`${id}-why`}
          rows={2}
          maxLength={500}
          value={why}
          onChange={(e) => setWhy(e.target.value)}
        />
      </Field>
      <Confirm
        problem={problem}
        left={t(paused ? "gym.memberships.pausing.askPaused" : "gym.memberships.pausing.askedSays")}
      >
        <Button
          size="touch"
          disabled={ask.isPending || sending}
          onClick={() => {
            if (reason?.proof && !proof) {
              setMissing(true);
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
        >
          {t("gym.memberships.pausing.askSend")}
        </Button>
      </Confirm>
    </>
  );
}
