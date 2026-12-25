// One of a coach's own one to ones: who and when, what pays for it, then done or no-show, and once
// it is done the same client's next (.kim/mockups/gym/coaching/, "a-coachs-day").
import { formatClock, formatClockRange, formatDay } from "@composable-os/client";
import { coachPaidLine, dayAndTime, dayHeading } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import {
  CouldNotLoad,
  Facts,
  Loading,
  Page,
  Rows,
  Times,
} from "../bookings-one-to-one-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { FieldError } from "../ui-field/field.tsx";
import type { CoachDayHooks } from "./coach-day.tsx";

const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] ?? "";

export function OneSession({
  bookings,
  appointmentId,
  onBack,
  onDone,
}: {
  bookings: CoachDayHooks;
  appointmentId: string;
  onBack: () => void;
  /** Marked, and the next one booked or not: the day says what happened. */
  onDone: (said: string) => void;
}) {
  const read = bookings.useCoachOneToOne({ appointmentId });
  const mark = bookings.useCoachMark();
  const next = bookings.useCoachBookNext();
  /** What is being asked after it is done: the next one, or a time for it. */
  const [asking, setAsking] = useState<"next" | "times" | null>(null);
  const [choice, setChoice] = useState<"same" | "other">("same");
  const [problem, setProblem] = useState<string | null>(null);
  const times = bookings.useCoachTimes(asking === "times" ? { appointmentId } : null);
  const page = { back: t("gym.coachDay.title"), onBack };
  if (read.error) {
    return (
      <Shell>
        <Page {...page} title={t("gym.oneToOne.one")}>
          <CouldNotLoad onAgain={() => void read.refetch?.()} />
        </Page>
      </Shell>
    );
  }
  if (!read.data) {
    return (
      <Shell>
        <Loading />
      </Shell>
    );
  }
  if (read.data.result === "refused") {
    return (
      <Shell>
        <Page {...page} title={t("gym.oneToOne.one")} problem={read.data.message} />
      </Shell>
    );
  }
  const found = read.data;
  const { session, timeZone: zone, nextWeek } = found;
  const name = session.client?.name ?? t("gym.coachDay.noName");
  const busy = mark.isPending || next.isPending;

  async function say(as: "done" | "no_show") {
    setProblem(null);
    try {
      const answer = await mark.mutateAsync({ appointmentId, mark: as });
      if (answer.result === "refused") setProblem(answer.message);
      else if (as === "no_show") onDone(t("gym.coachDay.markedNoShow", { name }));
      else if (session.client) setAsking("next");
      else onDone(t("gym.coachDay.markedDone"));
    } catch {
      setProblem(t("gym.oneToOne.offline"));
    }
  }

  async function book(startsAt: string) {
    setProblem(null);
    try {
      const answer = await next.mutateAsync({ appointmentId, startsAt });
      if (answer.result === "refused") setProblem(answer.message);
      else {
        onDone(
          t("gym.coachDay.nextBooked", {
            name: firstName(name),
            time: dayAndTime(answer.startsAt, answer.timeZone),
          }),
        );
      }
    } catch {
      setProblem(t("gym.oneToOne.offline"));
    }
  }

  if (asking === "times") {
    const days = times.data?.result === "times" ? times.data.days : [];
    return (
      <Shell>
        <Page
          key="times"
          back={name}
          onBack={() => {
            setProblem(null);
            setAsking("next");
          }}
          title={t("gym.coachDay.nextTime")}
          problem={problem ?? (times.data?.result === "refused" ? times.data.message : null)}
        >
          {times.error ? (
            <CouldNotLoad onAgain={() => void times.refetch?.()} />
          ) : times.isPending ? (
            <Loading />
          ) : days.length ? (
            days.map((day) => (
              <div key={day.date} className="grid gap-2">
                <h3 className="font-medium text-sm">{dayHeading(day.date, zone)}</h3>
                <Times
                  times={day.times}
                  zone={zone}
                  label={dayHeading(day.date, zone)}
                  disabled={busy}
                  onPick={(at) => void book(at)}
                />
              </div>
            ))
          ) : times.data?.result === "times" ? (
            <p>{t("gym.coachDay.noTimes")}</p>
          ) : null}
        </Page>
      </Shell>
    );
  }

  const marked = session.state === "attended" || session.state === "no_show";
  return (
    <Shell>
      <Page
        key="one"
        {...page}
        title={name}
        line={`${formatClockRange(session.startsAt, session.endsAt, zone)} · ${session.title ?? t("gym.oneToOne.one")}`}
        problem={asking ? null : problem}
      >
        <Facts
          facts={[
            {
              label: t("gym.bookings.where"),
              value: session.video ? t("gym.coachDay.video") : (session.room ?? ""),
            },
            { label: t("gym.oneToOne.paidWith"), value: coachPaidLine(found) },
            {
              label: t("gym.coachDay.last"),
              value: found.last
                ? formatDay(found.last, { zone, weekday: "short", year: false })
                : t("gym.coachDay.first"),
            },
            {
              label: t("gym.coachDay.status"),
              value: marked
                ? t(session.state === "attended" ? "gym.coachDay.done" : "gym.coachDay.didNotCome")
                : "",
            },
            { label: t("gym.coachDay.note"), value: found.note ?? "" },
          ]}
        />
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            size="touch"
            disabled={busy || session.state === "no_show"}
            onClick={() => void say("no_show")}
          >
            {t("gym.coachDay.noShow")}
          </Button>
          {session.state === "attended" ? (
            <Button
              type="button"
              size="touch"
              disabled={busy || !session.client}
              onClick={() => setAsking("next")}
            >
              {t("gym.coachDay.bookNext")}
            </Button>
          ) : (
            <Button type="button" size="touch" disabled={busy} onClick={() => void say("done")}>
              {t("gym.coachDay.markDone")}
            </Button>
          )}
        </div>
      </Page>
      <Dialog
        open={asking === "next"}
        onOpenChange={(open) => {
          if (!open && !busy) onDone(t("gym.coachDay.markedDone"));
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("gym.coachDay.nextQuestion", { name: firstName(name) })}</DialogTitle>
            <DialogDescription>{t("gym.coachDay.nextLine")}</DialogDescription>
          </DialogHeader>
          <Rows
            label={t("gym.oneToOne.when")}
            choices={[
              {
                key: "same",
                label: `${formatDay(nextWeek, { zone, weekday: "short", year: false })}, ${formatClock(nextWeek, zone)}`,
                line: t("gym.coachDay.sameTime"),
              },
              { key: "other", label: t("gym.coachDay.otherTime") },
            ]}
            chosen={choice}
            onChoose={(key) => {
              setProblem(null);
              setChoice(key === "other" ? "other" : "same");
            }}
          />
          {problem ? <FieldError>{problem}</FieldError> : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="touch"
              disabled={busy}
              onClick={() => onDone(t("gym.coachDay.markedDone"))}
            >
              {t("gym.coachDay.notNow")}
            </Button>
            <Button
              type="button"
              size="touch"
              disabled={busy}
              onClick={() => {
                if (choice === "same") void book(nextWeek);
                else {
                  setProblem(null);
                  setAsking("times");
                }
              }}
            >
              {t(choice === "same" ? "gym.oneToOne.book" : "gym.oneToOne.seeTimes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}

/** The page's own padding: the day's header carries its own. */
function Shell({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-4 sm:px-6">{children}</div>;
}
