// Classes with too few people that wait for staff to decide, on Today (stage 173): "Mobility has 1
// booked. Call it off?", with Keep it and Call it off. The question comes at the time the business
// set, before which nobody booked was told anything. No drawing has it on Today: the words are the
// plan's, the row is as today's classes are drawn (.kim/mockups/gym/classes, "today"), and the same
// two answers are on the class's card (desk.js, "week-small"). None waiting shows nothing.
import { type BookingsHooks, classTime } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

type Small = NonNullable<ReturnType<BookingsHooks["useSmallClasses"]>["data"]>["classes"][number];

/** The two answers to a class with too few people, wherever they are asked. */
export function useSmallAnswer(bookings: Pick<BookingsHooks, "useKeepClass" | "useCancelClass">) {
  const keep = bookings.useKeepClass();
  const cancel = bookings.useCancelClass();
  return {
    busy: keep.isPending || cancel.isPending,
    keep: (classId: string) => keep.mutateAsync({ classId }),
    callOff: (classId: string) =>
      cancel.mutateAsync({
        classId,
        reason: t("gym.small.reason"),
        membersReason: t("gym.small.reasonForMembers"),
      }),
  };
}

export function TodaySmallClasses({
  bookings,
}: {
  bookings: Pick<BookingsHooks, "useSmallClasses" | "useKeepClass" | "useCancelClass">;
}) {
  const waiting = bookings.useSmallClasses();
  const answer = useSmallAnswer(bookings);
  const [said, setSaid] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (waiting.isPending) return null;
  if (waiting.error || !waiting.data) return <FieldError>{t("gym.small.notRead")}</FieldError>;
  const { classes } = waiting.data;
  if (!classes.length && !said) return null;
  const reply = async (klass: Small, keep: boolean) => {
    setSaid(null);
    setFailed(false);
    const className = klass.title ?? t("gym.small.aClass");
    try {
      if (keep) await answer.keep(klass.id);
      else await answer.callOff(klass.id);
      setSaid(
        t(keep ? "gym.small.kept" : klass.has ? "gym.small.offAndTold" : "gym.small.off", {
          className,
        }),
      );
    } catch {
      setFailed(true);
    }
    await waiting.refetch?.();
  };
  return (
    <section aria-label={t("gym.small.label")} className="grid gap-2 px-6 pt-4">
      {classes.length ? (
        <QueueGroup
          tone="plain"
          hasNote={false}
          label={t("gym.small.label")}
          count={classes.length}
          rows={classes.map((klass, i) => {
            const className = klass.title ?? t("gym.small.aClass");
            return (
              <WorkRow
                key={klass.id}
                className="self-stretch [&>div>div:last-child]:desk:w-auto"
                divider={i > 0}
                title={t("gym.small.ask", { className, count: klass.has })}
                line={t("gym.small.line", {
                  when: classTime({ ...klass, endsAt: null }),
                  needs: klass.needs,
                })}
                hasFact1={false}
                hasFact2={false}
                hasFact3={false}
                hasAction
                action={
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      className="max-md:h-11 max-md:w-full"
                      disabled={answer.busy}
                      aria-label={t("gym.small.keepNamed", { className })}
                      onClick={() => void reply(klass, true)}
                    >
                      {t("gym.small.keep")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="text-destructive max-md:h-11 max-md:w-full"
                      disabled={answer.busy}
                      onClick={() => void reply(klass, false)}
                    >
                      {klass.has
                        ? t("gym.small.offTell", { count: klass.has })
                        : t("gym.small.offTellNobody")}
                    </Button>
                  </>
                }
              />
            );
          })}
        />
      ) : null}
      {said ? (
        <p role="status" className="text-sm">
          {said}
        </p>
      ) : null}
      {failed ? <FieldError>{t("gym.roll.notDone")}</FieldError> : null}
    </section>
  );
}
