// Pausing a subscription, for the staff who manage them (stage 162, ADRs 2221 to 2224): the rules the
// person agreed to and where a pause has got to, pausing it for them from a day until a day, with a
// special reason, with no fee or past a rule, moving the end, bringing them back today, and saying yes
// or no to somebody who asked. Every day and amount is the host's (`subscription.pausing`), and what
// was read here is what is confirmed.
import { formatDay } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Textarea } from "@composable-os/ui/components/textarea";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { useHoldAccess } from "#/components/people/hold-access";
import { formatMoney } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { Line, Proof } from "./leaving";

type SubscriptionData = CoreOutput<"subscription.get">;
export type PausingData = CoreOutput<"subscription.pausing">["items"][number];
type Terms = NonNullable<PausingData["terms"]>;
type Figures = NonNullable<PausingData["chosen"]>;
type Shown = Omit<Figures, "refusals">;
type Question = Omit<CoreInput<"subscription.pausing">, "ids">;
type Anyway = NonNullable<CoreInput<"subscription.pause">["anyway"]>;

/** What the host says of pausing this one; nothing while it is over. */
export function usePausingOf(id: string, over: boolean, question: Question = {}) {
  const answer = useOp("subscription.pausing", { ids: [id], ...question }, { enabled: !over });
  return { ...answer, item: answer.data?.items.find((i) => i.id === id) };
}

const day = (value: string | null | undefined) => formatDay(value, { weekday: "short" });
const counted = (n: number, unit: Terms["unit"]) => `${n} ${n === 1 ? unit.slice(0, -1) : unit}`;

/** What came of asking the payment provider, over the page; `sent`: what to say when it went through. */
function askedToast(asked: "sent" | "pending" | "unknown" | null, sent: string) {
  if (asked === "pending")
    toast.warning(`${sent}. It waits for approval at the payments gatekeeper.`);
  else if (asked === "unknown") {
    toast.warning(`${sent}. No clear answer from the payment provider yet: look here again soon.`);
  } else toast.success(sent);
}

const WHO: Record<Terms["who"], string> = {
  members: "By themselves",
  ask: "By asking you",
  special: "Only for a special reason",
  staff: "Only when you do it",
};

/** "1 to 8 weeks at a time, 8 weeks a year". */
function limitWords(terms: Terms): string {
  const range =
    terms.min === terms.max
      ? counted(terms.max, terms.unit)
      : `${terms.min} to ${counted(terms.max, terms.unit)}`;
  const every = terms.most?.in === "rolling" ? "in any 12 months" : "a year";
  return [
    `${range} at a time`,
    terms.most?.length ? `${counted(terms.most.length, terms.unit)} ${every}` : null,
    terms.most?.times
      ? `${terms.most.times === 1 ? "once" : `${terms.most.times} times`} ${every}`
      : null,
  ]
    .filter(Boolean)
    .join(", ");
}

function feeWords({ fee }: Terms, currency: string): string {
  switch (fee?.how) {
    case "once":
      return `${formatMoney(fee.amount ?? 0, currency)} for each pause`;
    case "week":
    case "month":
      return `${formatMoney(fee.amount ?? 0, currency)} a ${fee.how}`;
    case "share":
      return `${fee.percent ?? 0}% of the price`;
    default:
      return "Free";
  }
}

/** The rules agreed at joining, the pause they are in, and somebody waiting for an answer. */
export function PausingCard({ subscription: s }: { subscription: SubscriptionData }) {
  const { item } = usePausingOf(s.id, s.state === "ended" || s.state === "expired");
  // The request, why and the proof are for whoever answers it (`subscriptions:manage`).
  const { pauses: manages } = useHoldAccess();
  if (!item || (!item.pause && !item.ask && (!item.terms || item.terms.who === "staff")))
    return null;
  const { terms, pause, ask, left } = item;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{pause ? "Pause" : "Pausing, as agreed at joining"}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <dl className="grid gap-2 text-sm">
          {pause && (
            <>
              <Line label="Paused from">{day(pause.startsOn)}</Line>
              <Line label="Back on">
                {pause.backOn
                  ? day(pause.backOn)
                  : pause.suspended
                    ? "When their suspension is over"
                    : "No set end"}
              </Line>
              {pause.special && <Line label="Reason">{pause.special}</Line>}
              {pause.pastRules && (
                <Line label="Let past">{`The plan's rules said no. ${pause.pastRules.reason}`}</Line>
              )}
              {pause.atEnd && <FigureLines of={pause.atEnd} currency={s.currency} />}
            </>
          )}
          {terms && terms.who !== "staff" && (
            <>
              <Line label="Who pauses">{terms.allowed ? WHO[terms.who] : "Not on this price"}</Line>
              {terms.allowed && <Line label="How long">{limitWords(terms)}</Line>}
              {terms.allowed && <Line label="Costs">{feeWords(terms, s.currency)}</Line>}
              {left && terms.allowed && <Line label="Left">{leftWords(terms, left)}</Line>}
            </>
          )}
        </dl>
        {ask && manages && <PauseAnswer item={item} ask={ask} currency={s.currency} />}
      </CardContent>
    </Card>
  );
}

function leftWords(terms: Terms, left: NonNullable<PausingData["left"]>): string {
  return [
    left.length === null ? null : counted(left.length, terms.unit),
    left.times === null ? null : `${left.times} ${left.times === 1 ? "pause" : "pauses"}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** What some days come to, a line each. */
function FigureLines({ of, currency, today }: { of: Shown; currency: string; today?: boolean }) {
  return (
    <>
      {of.fee > 0 && <Line label="Pause fee">{formatMoney(of.fee, currency)}</Line>}
      <Line label={today ? "Taken today" : "Then taken"}>
        {today
          ? formatMoney(of.nextPayment.amount, currency)
          : `${formatMoney(of.nextPayment.amount, currency)} on ${day(of.nextPayment.at)}`}
      </Line>
      {of.contractEndsOn && <Line label="Contract ends">{day(of.contractEndsOn)}</Line>}
    </>
  );
}

const seenOf = (of: Shown) => ({
  backOn: of.backOn,
  fee: of.fee,
  nextPayment: of.nextPayment.amount,
});

/** The rules these days break, in the host's words; saving goes past them, with the reason typed. */
function Broken({ refusals }: { refusals: Figures["refusals"] }) {
  if (!refusals.length) return null;
  return (
    <Alert variant="warning">
      <AlertTitle className="line-clamp-none">Their plan's rules say no</AlertTitle>
      <AlertDescription>
        <ul>
          {refusals.map((r) => (
            <li key={r.rule}>{r.message}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
const anywayFor = (refusals: Figures["refusals"], reason: string) =>
  refusals.length
    ? { anyway: { rules: refusals.map((r) => r.rule) as Anyway["rules"], reason } }
    : {};

function Tick({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  children: string;
}) {
  return (
    <FieldLabel className="min-h-11 items-center gap-3 font-normal has-data-[state=checked]:bg-transparent dark:has-data-[state=checked]:bg-transparent">
      <Checkbox checked={checked} onCheckedChange={(on) => onChange(on === true)} />
      {children}
    </FieldLabel>
  );
}

function DayField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (day: string) => void;
}) {
  return (
    <Field need="required" missing="Choose a day" className="grid gap-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} type="date" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** Pause it for them, or give the pause they are in another end. */
export function PauseDialog({
  subscription,
  open,
  onDone,
}: {
  subscription: SubscriptionData;
  open: boolean;
  onDone: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onDone()}>
      <DialogContent>
        {open && <PauseForm subscription={subscription} onDone={onDone} />}
      </DialogContent>
    </Dialog>
  );
}

const ANY = "any";

function PauseForm({
  subscription: s,
  onDone,
}: {
  subscription: SubscriptionData;
  onDone: () => void;
}) {
  const [days, setDays] = useState<{ startsOn?: string; backOn?: string }>({});
  const [special, setSpecial] = useState(ANY);
  const [noEnd, setNoEnd] = useState(false);
  const [free, setFree] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const pause = useOpMutation("subscription.pause");
  const move = useOpMutation("subscription.pauseUntil");
  // The soonest day and the shortest pause, before anything is chosen.
  const { item: first } = usePausingOf(s.id, false);
  const running = first?.pause?.state === "paused" ? first.pause : null;
  const startsOn = days.startsOn ?? first?.startsOn ?? "";
  const backOn =
    days.backOn ?? (running ? running.longer[0]?.backOn : first?.lengths[0]?.backOn) ?? "";
  const chosenReason = first?.reasons.find((r) => r.id === special);
  const {
    item,
    isPending,
    error: notLoaded,
  } = usePausingOf(s.id, !first, {
    ...(startsOn && !running ? { startsOn } : {}),
    ...(backOn ? { backOn } : {}),
    ...(chosenReason && !running ? { special: chosenReason.id } : {}),
    ...(free ? { free } : {}),
  });
  const of = item?.chosen ?? null;
  const refusals = noEnd ? [] : (of?.refusals ?? []);
  // A state nobody goes past: ending, not started, another change waiting.
  const stopped = !running && !of && item?.refusal ? item.refusal.message : null;
  const open = running ? running.special !== null : chosenReason?.longest === null;
  const bookings = noEnd
    ? []
    : (item?.bookings ?? []).filter((b) => of && Date.parse(b.startsAt) < Date.parse(of.until));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const why = reason.trim();
    const until = noEnd ? { noEnd } : { backOn, ...(of ? { seen: seenOf(of) } : {}) };
    try {
      const out = running
        ? await move.mutateAsync({ id: s.id, ...until, ...anywayFor(refusals, why) })
        : await pause.mutateAsync({
            id: s.id,
            startsOn,
            ...until,
            reason: why,
            ...(chosenReason ? { special: chosenReason.id } : {}),
            ...(free ? { free } : {}),
            ...anywayFor(refusals, why),
          });
      askedToast(
        out.asked,
        noEnd
          ? "Paused with no set end"
          : running
            ? `Paused until ${day(backOn)}`
            : `Paused from ${day(startsOn)} until ${day(backOn)}`,
      );
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Form onSubmit={(e) => void onSubmit(e)} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>
          {running ? "Change when they're back" : "Pause this subscription?"}
        </DialogTitle>
        <DialogDescription>
          Its payments and what it gives stop while it is paused, and bookings it pays for in that
          time are cancelled. On the day they're back the payment provider charges a new period,
          less the unused part of this one. If their plan charges for a pause, the fee is shown
          below.
        </DialogDescription>
      </DialogHeader>
      {!running && first && first.reasons.length > 0 && (
        <Field className="grid gap-2">
          <FieldLabel htmlFor="subscription-pause-special">What for</FieldLabel>
          <Select
            value={special}
            onValueChange={(next) => {
              setSpecial(next);
              setNoEnd(false);
            }}
          >
            <SelectTrigger id="subscription-pause-special">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any reason, by their plan's rules</SelectItem>
              {first.reasons.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {[
                    r.name,
                    r.longest ? `up to ${counted(r.longest.count, r.longest.unit)}` : null,
                    r.free ? "free" : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {!running && (
        <DayField
          id="subscription-pause-from"
          label="From"
          value={startsOn}
          onChange={(next) => setDays((d) => ({ ...d, startsOn: next }))}
        />
      )}
      {!noEnd && (
        <DayField
          id="subscription-pause-until"
          label="Back on"
          value={backOn}
          onChange={(next) => setDays((d) => ({ ...d, backOn: next }))}
        />
      )}
      {open && (
        <Tick checked={noEnd} onChange={setNoEnd}>
          No set end
        </Tick>
      )}
      {!running && first?.terms?.fee && !chosenReason?.free && (
        <Tick checked={free} onChange={setFree}>
          Don't charge the pause fee
        </Tick>
      )}
      {of && !noEnd && (
        <dl className="grid gap-2 text-sm">
          <FigureLines of={of} currency={s.currency} />
          {bookings.length > 0 && (
            <Line label="Cancelled">
              {bookings.map((b) => `${b.title}, ${day(b.startsAt)}`).join("; ")}
            </Line>
          )}
        </dl>
      )}
      <Broken refusals={refusals} />
      {(!running || refusals.length > 0) && (
        <Field need="required" missing="Add a reason" className="grid gap-2">
          <FieldLabel htmlFor="subscription-pause-reason">Reason</FieldLabel>
          <Input
            id="subscription-pause-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
          />
        </Field>
      )}
      {(error || stopped || notLoaded) && (
        <FieldError>{error ?? stopped ?? errorMessage(notLoaded)}</FieldError>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {running ? "Leave it as it is" : "Keep it running"}
        </Button>
        <Button
          type="submit"
          disabled={pause.isPending || move.isPending || isPending || Boolean(stopped)}
        >
          {refusals.length ? "Pause anyway" : running ? "Save" : "Pause"}
        </Button>
      </DialogFooter>
    </Form>
  );
}

/** They are back today, once staff read what is charged for it; or a planned pause is taken back. */
export function EndPauseDialog({
  subscription: s,
  open,
  onDone,
}: {
  subscription: SubscriptionData;
  open: boolean;
  onDone: () => void;
}) {
  const unpause = useOpMutation("subscription.unpause");
  const { item, isPending } = usePausingOf(s.id, !open);
  const [error, setError] = useState<string | null>(null);
  const paused = s.state === "paused";
  const now = item?.pause?.endNow ?? null;
  async function onEnd() {
    setError(null);
    try {
      const out = await unpause.mutateAsync({
        id: s.id,
        reason: "Ended early by staff",
        ...(now ? { seen: seenOf(now) } : {}),
      });
      askedToast(out.asked, paused ? "They're back today" : "The pause is taken back");
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onDone()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{paused ? "Bring them back today?" : "Take back this pause?"}</DialogTitle>
          <DialogDescription>
            {paused
              ? "What it gives starts again, and the payment provider charges a new period from today."
              : "It hasn't started, so it carries on as usual."}
          </DialogDescription>
        </DialogHeader>
        {now && (
          <dl className="grid gap-2 text-sm">
            <FigureLines of={now} currency={s.currency} today />
          </dl>
        )}
        {error && <FieldError>{error}</FieldError>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDone}>
            {paused ? "Keep it paused" : "Keep the pause"}
          </Button>
          <Button
            type="button"
            disabled={unpause.isPending || (open && isPending)}
            onClick={() => void onEnd()}
          >
            {paused ? "End the pause now" : "Take it back"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Yes or no to somebody who asked to pause, for the days they'd like or others. */
function PauseAnswer({
  item,
  ask,
  currency,
}: {
  item: PausingData;
  ask: NonNullable<PausingData["ask"]>;
  currency: string;
}) {
  const answer = useOpMutation("subscription.pauseAnswer");
  const longer = item.pause?.state === "paused";
  const reason = item.reasons.find((r) => r.name === ask.special);
  const [startsOn, setStartsOn] = useState(ask.startsOn ?? item.soonest);
  const [backOn, setBackOn] = useState(ask.backOn ?? "");
  const [noEnd, setNoEnd] = useState(false);
  const [words, setWords] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { item: asked } = usePausingOf(item.id, !backOn, {
    ...(longer ? {} : { startsOn }),
    ...(backOn ? { backOn } : {}),
    ...(reason ? { special: reason.id } : {}),
  });
  const of = backOn && !noEnd ? (asked?.chosen ?? null) : null;
  // Only a person past a rule says why: what they tell the member is the member's to read.
  const refusals = (of?.refusals ?? []).filter((r) => r.rule !== "pause_staff");

  async function onAnswer(allow: boolean) {
    setError(null);
    const told = words.trim();
    if (!allow && !told) {
      setError("Say why not. They read it.");
      return;
    }
    if (allow && !backOn && !noEnd && !reason?.longest) {
      setError("Choose the day they're back.");
      return;
    }
    try {
      const out = await answer.mutateAsync({
        id: ask.id,
        allow,
        ...(allow && !longer ? { startsOn } : {}),
        ...(allow && noEnd ? { noEnd } : {}),
        ...(allow && !noEnd && backOn ? { backOn } : {}),
        ...(allow ? anywayFor(refusals, told || "Agreed when they asked") : {}),
        ...(told ? { answer: told } : {}),
      });
      askedToast(
        out.asked,
        out.state === "agreed"
          ? `Paused${out.backOn ? ` until ${day(out.backOn)}` : ""}. We emailed them`
          : "It carries on. We emailed them",
      );
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <p className="text-sm">
        {`They asked ${longer ? "for longer" : "to pause"} on ${day(ask.askedAt)}${ask.special ? `: ${ask.special}` : ""}.`}
      </p>
      {ask.why && <p className="text-sm">{ask.why}</p>}
      {ask.proof && <Proof id={ask.proof} />}
      {!longer && (
        <DayField
          id={`pause-answer-from-${ask.id}`}
          label="From"
          value={startsOn}
          onChange={setStartsOn}
        />
      )}
      {!noEnd && (
        <Field className="grid gap-2">
          <FieldLabel htmlFor={`pause-answer-back-${ask.id}`}>Back on</FieldLabel>
          <Input
            id={`pause-answer-back-${ask.id}`}
            type="date"
            value={backOn}
            onChange={(e) => setBackOn(e.target.value)}
          />
        </Field>
      )}
      {reason && !reason.longest && (
        <Tick checked={noEnd} onChange={setNoEnd}>
          No set end
        </Tick>
      )}
      {of && (
        <dl className="grid gap-2 text-sm">
          <FigureLines of={of} currency={currency} />
        </dl>
      )}
      <Broken refusals={refusals} />
      <Field className="grid gap-2">
        <FieldLabel htmlFor={`pause-answer-${ask.id}`}>What to tell them</FieldLabel>
        <Textarea
          id={`pause-answer-${ask.id}`}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          maxLength={500}
        />
      </Field>
      {error && <FieldError>{error}</FieldError>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={answer.isPending} onClick={() => void onAnswer(true)}>
          {refusals.length ? "Pause it anyway" : "Pause it"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={answer.isPending}
          onClick={() => void onAnswer(false)}
        >
          Say no
        </Button>
      </div>
    </div>
  );
}
