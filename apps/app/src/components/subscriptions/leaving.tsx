// Leaving a subscription, for the staff who manage them (stage 161, ADR 2212): what the person agreed
// to when they joined, what is still to pay once they are leaving, and ending it for them: after the
// notice, when the contract ends or on a day staff choose, with or without the leaving fee, and
// always with why. Every date and amount is the host's (`subscription.leaving`).
import { formatDay } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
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
import { PageSkeleton } from "@composable-os/ui/components/page-skeleton";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { Textarea } from "@composable-os/ui/components/textarea";
import { type FormEvent, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { useHoldAccess } from "#/components/people/hold-access";
import { formatMoney } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

type SubscriptionData = CoreOutput<"subscription.get">;
export type LeavingData = CoreOutput<"subscription.leaving">["items"][number];
type Option = LeavingData["options"][number];

/** What the host says of leaving this one; nothing while it is over. */
export function useLeavingOf(id: string, over: boolean) {
  const answer = useOp("subscription.leaving", { ids: [id] }, { enabled: !over });
  return { ...answer, item: answer.data?.items.find((i) => i.id === id) };
}

type Asked = CoreOutput<"subscription.cancel">["asked"];

/** What is to know while the payment provider does not have the last day; null when it does. */
function unconfirmed(asked: Asked): string | null {
  switch (asked) {
    case "pending":
      return "Waits for approval at the payments gatekeeper. Until then it carries on";
    case "unknown":
      return "No clear answer from the payment provider. It is asked again every hour";
    case "refused":
      return "The payment provider refused to end it. It is asked again every hour. If it still refuses, end it there";
    default:
      return null;
  }
}

/** What came of asking to end it, over the page; `sent`: what to say when it went through. */
function askedToast(asked: Asked, sent: string) {
  const waits = unconfirmed(asked);
  if (waits) toast.warning(`${sent}. ${waits}.`);
  else toast.success(sent);
}

const day = (value: string | null) => formatDay(value, { weekday: "short" });

function noticeWords({ notice }: NonNullable<LeavingData["terms"]>): string {
  if (!notice) return "None";
  const unit = notice.unit === "payments" ? "more payments" : notice.unit;
  return `${notice.count} ${notice.count === 1 ? unit.replace(/s$/, "") : unit}`;
}

function earlyWords({ early }: NonNullable<LeavingData["terms"]>, currency: string): string {
  switch (early?.how) {
    case "amount":
      return formatMoney(early.amount ?? 0, currency);
    case "share":
      return `${early.percent ?? 0}% of what's left`;
    case "staff":
      return "Only staff can end it";
    default:
      return "No fee";
  }
}

/** "3 payments still to come, $184.00 in all, then a $200.00 leaving fee". */
function costWords(
  payments: readonly { amount: number }[],
  fee: number,
  currency: string,
  none = "Nothing more to pay",
): string {
  const sum = payments.reduce((total, p) => total + p.amount, 0);
  const parts = [
    ...(payments.length
      ? [
          payments.length === 1
            ? `One more payment of ${formatMoney(sum, currency)}`
            : `${payments.length} payments still to come, ${formatMoney(sum, currency)} in all`,
        ]
      : []),
    ...(fee > 0 ? [`${formatMoney(fee, currency)} leaving fee`] : []),
  ];
  return parts.length ? parts.join(", ") : none;
}

/** The terms agreed at joining, and where somebody who is leaving has got to. */
export function LeavingCard({ subscription: s }: { subscription: SubscriptionData }) {
  const { item } = useLeavingOf(s.id, s.state === "ended" || s.state === "expired");
  // The request, why and the proof are for whoever answers it (`subscriptions:manage`).
  const { pauses: manages } = useHoldAccess();
  if (!item || (!item.terms && !item.leaving && !item.startsAt)) return null;
  const { terms, leaving, left } = item;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{leaving ? "Leaving" : "Leaving, as agreed at joining"}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <dl className="grid gap-2 text-sm">
          {item.startsAt && <Line label="Starts">{day(item.startsAt)}</Line>}
          {terms && <Line label="Notice">{noticeWords(terms)}</Line>}
          {terms?.early && s.committedUntil && (
            <Line label="In the contract">{earlyWords(terms, s.currency)}</Line>
          )}
          {terms?.early && terms.reasons.length > 0 && s.committedUntil && (
            <Line label="Free for">{terms.reasons.join(", ")}</Line>
          )}
          {left && (
            <Line label="Payments left">
              {left.of ? `${left.payments} of ${left.of}` : String(left.payments)}
            </Line>
          )}
          {leaving?.state === "leaving" && (
            <>
              <Line label="Last day">{day(leaving.lastDay)}</Line>
              {unconfirmed(leaving.asked) && (
                <Line label="Not confirmed">{unconfirmed(leaving.asked)}</Line>
              )}
              <Line label="Still to pay">
                {costWords(leaving.payments, leaving.fee, s.currency)}
              </Line>
            </>
          )}
          {leaving?.freeReason && <Line label="Reason">{leaving.freeReason}</Line>}
          {leaving?.why && <Line label="Why">{leaving.why}</Line>}
        </dl>
        {leaving?.state === "asked" && manages && (
          <LeavingAnswer
            request={{ id: leaving.id, askedAt: leaving.askedAt, proof: leaving.proof }}
          />
        )}
        {leaving?.state === "leaving" && leaving.proof && <Proof id={leaving.proof} />}
      </CardContent>
    </Card>
  );
}

export function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 sm:justify-start">
      <dt className="text-muted-foreground sm:w-28 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 break-words text-right sm:text-left">{children}</dd>
    </div>
  );
}

/** The proof they added: private, so its address works for this person only and for minutes. */
export function Proof({ id }: { id: string }) {
  const photo = useOp("photo.open", { ids: [id] });
  const [file] = photo.data?.items ?? [];
  if (photo.isError || (photo.data && !file)) {
    return <p className="text-sm text-muted-foreground">The proof they added is not here now.</p>;
  }
  if (!file) return null;
  return (
    <a
      href={file.url}
      target="_blank"
      rel="noreferrer"
      className="block w-fit text-sm underline underline-offset-4"
    >
      {file.type === "application/pdf" ? (
        <span className="inline-flex min-h-11 items-center">Save the proof they added</span>
      ) : (
        <img
          src={file.smallUrl ?? file.url}
          alt="The proof they added. Opens full size."
          className="max-h-48 rounded-lg border border-border"
        />
      )}
    </a>
  );
}

/** Yes or no to somebody who asked to leave. */
function LeavingAnswer({
  request,
}: {
  request: { id: string; askedAt: string; proof: string | null };
}) {
  const answer = useOpMutation("subscription.leavingAnswer");
  const [words, setWords] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function onAnswer(allow: boolean) {
    setError(null);
    if (!allow && !words.trim()) {
      setError("Say why not. They read it.");
      return;
    }
    try {
      const out = await answer.mutateAsync({
        id: request.id,
        allow,
        ...(words.trim() ? { answer: words.trim() } : {}),
      });
      askedToast(
        out.asked,
        out.state === "leaving"
          ? `Their last day is ${day(out.lastDay)}. We emailed them`
          : "It carries on. We emailed them",
      );
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <p className="text-sm">{`They asked to leave on ${day(request.askedAt)}. Say yes and it ends after their notice, with no leaving fee.`}</p>
      {request.proof && <Proof id={request.proof} />}
      <Field className="grid gap-2">
        <FieldLabel htmlFor={`leaving-answer-${request.id}`}>What to tell them</FieldLabel>
        <Textarea
          id={`leaving-answer-${request.id}`}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          maxLength={500}
        />
      </Field>
      {error && <FieldError>{error}</FieldError>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={answer.isPending} onClick={() => void onAnswer(true)}>
          Let them leave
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

const optionTitle = (option: Option, item: LeavingData) =>
  option.how === "contract"
    ? "When the contract ends"
    : item.terms?.notice
      ? "After their notice"
      : "At the end of what is paid";

/** Staff end it for them: the day, the fee and why. */
export function EndSubscriptionDialog({
  subscription: s,
  open,
  onDone,
}: {
  subscription: SubscriptionData;
  open: boolean;
  onDone: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onDone()}>
      <DialogContent>{open && <EndForm subscription={s} onDone={onDone} />}</DialogContent>
    </Dialog>
  );
}

function EndForm({
  subscription: s,
  onDone,
}: {
  subscription: SubscriptionData;
  onDone: () => void;
}) {
  const { item, isPending, error: notLoaded } = useLeavingOf(s.id, false);
  const cancel = useOpMutation("subscription.cancel");
  const [how, setHow] = useState<"notice" | "contract" | "date">("notice");
  const [date, setDate] = useState("");
  const [leaveOutFee, setLeaveOutFee] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const chosen = item?.options.find((o) => o.how === how);
  // On a chosen day the fee is worked out when it is saved: they may still be in the contract.
  const mayCost = how === "date" ? item?.options.some((o) => o.fee > 0) : (chosen?.fee ?? 0) > 0;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const out = await cancel.mutateAsync({
        id: s.id,
        reason: reason.trim(),
        now: false,
        ...(how === "date"
          ? { endsOn: date }
          : {
              how,
              ...(chosen ? { seen: { lastDay: chosen.lastDay, total: chosen.total } } : {}),
            }),
        ...(mayCost && leaveOutFee ? { leaveOutFee: true } : {}),
      });
      askedToast(
        out.asked,
        [
          out.lastDay
            ? `The last day is ${day(out.lastDay)}`
            : "Asked the payment provider to end it",
          out.fee ? `, with a ${formatMoney(out.fee, s.currency)} leaving fee` : "",
        ].join(""),
      );
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Form onSubmit={(e) => void onSubmit(e)} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>End this subscription</DialogTitle>
        <DialogDescription>
          It carries on and is charged as usual until the last day, and it can be kept going until
          then. Bookings it pays for after that day are cancelled.
        </DialogDescription>
      </DialogHeader>
      {isPending ? <PageSkeleton inPage shape="form" label="the last day" /> : null}
      {item ? (
        <RadioGroup
          value={how}
          onValueChange={(next) => setHow(next as typeof how)}
          aria-label="When it ends"
        >
          {item.options.map((option) => (
            <FieldLabel
              key={option.how}
              className="min-h-11 items-start gap-3 font-normal has-data-[state=checked]:bg-transparent dark:has-data-[state=checked]:bg-transparent"
            >
              <RadioGroupItem value={option.how} className="mt-0.5" />
              <span className="grid">
                <span>{`${optionTitle(option, item)}: ${day(option.lastDay)}`}</span>
                <span className="text-muted-foreground">
                  {costWords(option.payments, option.fee, s.currency)}
                </span>
              </span>
            </FieldLabel>
          ))}
          <FieldLabel className="min-h-11 items-center gap-3 font-normal has-data-[state=checked]:bg-transparent dark:has-data-[state=checked]:bg-transparent">
            <RadioGroupItem value="date" />
            On a day you choose
          </FieldLabel>
        </RadioGroup>
      ) : null}
      {how === "date" ? (
        <Field need="required" missing="Choose the last day" className="grid gap-2">
          <FieldLabel htmlFor="subscription-ends-on">Last day</FieldLabel>
          <Input
            id="subscription-ends-on"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
      ) : null}
      {mayCost ? (
        <FieldLabel className="min-h-11 items-center gap-3 font-normal has-data-[state=checked]:bg-transparent dark:has-data-[state=checked]:bg-transparent">
          <Checkbox checked={leaveOutFee} onCheckedChange={(on) => setLeaveOutFee(on === true)} />
          Don't charge the leaving fee
        </FieldLabel>
      ) : null}
      <Field need="required" missing="Add a reason" className="grid gap-2">
        <FieldLabel htmlFor="subscription-end-reason">Reason</FieldLabel>
        <Textarea
          id="subscription-end-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
        />
      </Field>
      {(error || notLoaded) && <FieldError>{error ?? errorMessage(notLoaded)}</FieldError>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Keep it
        </Button>
        <Button type="submit" variant="destructive" disabled={cancel.isPending || !item}>
          End it
        </Button>
      </DialogFooter>
    </Form>
  );
}
