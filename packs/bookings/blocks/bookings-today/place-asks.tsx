// Who has asked for a place in a class nobody books themselves, on Today (stage 157, ADR 2172).
// No drawing has it: a row each as today's classes are drawn (.kim/mockups/gym/classes, `today`),
// with Yes and No. Yes books them, so what stops a booking stops it, in the host's words under the
// row, with the way past it when staff have one. Nobody waiting shows nothing.
import {
  type BookingsHooks,
  classTime,
  type PlaceAsk,
  placesLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import {
  type AnywayCall,
  type AnywayRule,
  anywayNeedsReason,
  LetPast,
  passAlso,
} from "../ui-let-past/let-past.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

/** How yes is said again: past a rule, paid for at the desk, or on the waitlist. */
interface Yes {
  anyway?: AnywayCall;
  paidAtDesk?: boolean;
  waitlist?: boolean;
}

/** What stopped the last yes, and what may be done about it. */
interface Stopped {
  askId: string;
  message: string;
  rules: AnywayRule[];
  /** Another yes that answers it: the desk takes the money, or the waitlist takes them. */
  other: { label: string; yes: Yes } | null;
  tried: Yes;
}

const placesOf = ({ available }: PlaceAsk) =>
  available === null
    ? ""
    : placesLabel({ status: available > 0 ? "available" : "sold_out", available });

export function TodayAsks({
  bookings,
}: {
  bookings: Pick<BookingsHooks, "usePlaceAsks" | "useAnswerPlace">;
}) {
  const waiting = bookings.usePlaceAsks();
  const answer = bookings.useAnswerPlace();
  const [stopped, setStopped] = useState<Stopped | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (waiting.isPending) return null;
  if (waiting.error || !waiting.data) return <FieldError>{t("gym.needs.notRead")}</FieldError>;
  const { asks } = waiting.data;
  if (!asks.length && !said) return null;

  const reply = async (ask: PlaceAsk, yes: Yes | null) => {
    setSaid(null);
    setFailed(false);
    const name = ask.person.name ?? t("gym.needs.someone");
    try {
      const out = await answer.mutateAsync({
        askId: ask.id,
        answer: yes ? "yes" : "no",
        ...(yes ?? {}),
      });
      if (out.result === "answered") {
        setStopped(null);
        setSaid(
          !yes
            ? t("gym.needs.answered", { name })
            : t(out.booking?.result === "waiting" ? "gym.needs.onWaitlist" : "gym.needs.bookedIn", {
                name,
              }),
        );
      } else if (yes) {
        const rules =
          out.result === "confirm"
            ? out.rules.map((rule) => rule.code)
            : out.anyway
              ? [out.anyway]
              : [];
        const other =
          out.result !== "refused"
            ? null
            : out.reason === "full"
              ? { label: t("gym.needs.full"), yes: { ...yes, waitlist: true } }
              : out.reason === "no_use" || out.reason === "used_up"
                ? { label: t("gym.needs.atTheDesk"), yes: { ...yes, paidAtDesk: true } }
                : null;
        setStopped({
          askId: ask.id,
          message:
            out.result === "confirm"
              ? out.rules.map((rule) => rule.message).join(" ")
              : out.message,
          rules,
          other,
          tried: yes,
        });
      } else {
        setSaid(out.result === "refused" ? out.message : null);
      }
    } catch {
      setFailed(true);
    }
    await waiting.refetch?.();
  };

  const under = (ask: PlaceAsk) => {
    if (stopped?.askId !== ask.id) return null;
    const { message, rules, other, tried } = stopped;
    if (rules.length) {
      return (
        <LetPast
          className="px-4 pb-4"
          message={message}
          reasonNeeded={anywayNeedsReason(tried.anyway, rules)}
          busy={answer.isPending}
          onLetPast={(reason) =>
            void reply(ask, { ...tried, anyway: passAlso(tried.anyway, rules, reason) })
          }
        />
      );
    }
    return (
      <div className="grid gap-3 px-4 pb-4">
        <Alert variant="warning">
          <AlertTitle className="line-clamp-none">{message}</AlertTitle>
        </Alert>
        {other ? (
          <Button
            type="button"
            className="w-fit max-md:h-11"
            disabled={answer.isPending}
            onClick={() => void reply(ask, other.yes)}
          >
            {other.label}
          </Button>
        ) : null}
      </div>
    );
  };

  return (
    <section aria-label={t("gym.needs.asks")} className="grid gap-2 px-6 pt-4">
      {asks.length ? (
        <QueueGroup
          tone="plain"
          hasNote={false}
          label={t("gym.needs.asks")}
          count={asks.length}
          rows={asks.map((ask, i) => (
            <div key={ask.id}>
              <WorkRow
                divider={i > 0}
                title={ask.person.name ?? t("gym.needs.someone")}
                line={[ask.title, classTime({ ...ask, endsAt: null })].filter(Boolean).join(" · ")}
                fact1={placesOf(ask)}
                hasFact1={Boolean(placesOf(ask))}
                hasFact2={false}
                hasFact3={false}
                hasAction
                action={
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      className="max-md:h-11 max-md:w-full"
                      disabled={answer.isPending}
                      aria-label={t("gym.needs.noTo", { name: ask.person.name ?? "" })}
                      onClick={() => void reply(ask, null)}
                    >
                      {t("gym.needs.no")}
                    </Button>
                    <Button
                      type="button"
                      className="max-md:h-11 max-md:w-full"
                      disabled={answer.isPending}
                      aria-label={t("gym.needs.yesTo", { name: ask.person.name ?? "" })}
                      onClick={() => void reply(ask, {})}
                    >
                      {t("gym.needs.yes")}
                    </Button>
                  </>
                }
              />
              {under(ask)}
            </div>
          ))}
        />
      ) : null}
      {said ? (
        <p role="status" className="text-sm">
          {said}
        </p>
      ) : null}
      {failed ? <FieldError>{t("gym.needs.couldNot")}</FieldError> : null}
    </section>
  );
}
