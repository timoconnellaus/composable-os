// A class every week, and changing a booking to another time (stage 166), for a screen: the words
// that say them and the steps a member goes through, which the phone and the website share. As the
// rest of this entry it holds no rule: whether a class may repeat, which weeks are booked, when the
// others book themselves and until when a change is free are the host's answers, shown as they come.
import {
  CALENDAR_WEEKDAYS,
  formatDay,
  formatMinuteOfDay,
  purchaseErrorWords,
  signingRefusal,
} from "@composable-os/client";
import { t } from "../messages/en.ts";
import { type AdultAnswer, type AdultRefused, adultAsk, guestsGoLine } from "./adults.ts";
import type { Bring } from "./bring.ts";
import type { BookingsHooks, BookingsOperations } from "./index.ts";
import { nearDay } from "./index.ts";
import { dayAndTime, type UseState } from "./one-to-ones.ts";

type Out<N extends keyof BookingsOperations> = BookingsOperations[N]["output"];

/** A class booked every week, with its next weeks. */
export type WeeklyBooking = Out<"x.bookings.repeats">["repeats"][number];
export type WeeklyWeek = WeeklyBooking["weeks"][number];
/** What a class offers beyond booking it once. */
export type RepeatOffer = Out<"x.bookings.repeatFor">;
type OneDate = Out<"x.bookings.bookDates">["dates"][number];
type Slot = { weekday: number; minute: number };

// --- Words -----------------------------------------------------------------------------------------

/** "Tuesday", for the host's 1 (Monday) to 7. */
export const weekdayName = (weekday: number): string => CALENDAR_WEEKDAYS[weekday - 1]?.name ?? "";

/** "Tuesday", for a moment in a zone. */
export const weekdayOn = (iso: string, zone: string | null): string =>
  formatDay(iso, { zone, weekday: "long", year: false }).split(" ")[0] ?? "";

/** "Every Tuesday": what a repeat is called wherever its time is said beside it. */
export const everyDay = (slot: Pick<Slot, "weekday">): string =>
  t("gym.repeat.every", { day: weekdayName(slot.weekday) });

/** "Tuesday, 5:30 pm". */
export const dayAndClock = (slot: Slot): string =>
  `${weekdayName(slot.weekday)}, ${formatMinuteOfDay(slot.minute)}`;

/** "Strength, every Tuesday 5:30 pm": what is said once it is set. */
export const repeatSaid = (className: string, slot: Slot): string =>
  t("gym.repeat.said", {
    className,
    day: weekdayName(slot.weekday),
    time: formatMinuteOfDay(slot.minute),
  });

/** "Tue 9 Feb": one week, by its local day. */
export const weekDay = (date: string): string => formatDay(date, { weekday: "short", year: false });

/** "Keep the 2 already booked", or "Keep the one already booked". */
export const keepLabel = (held: number): string =>
  held === 1 ? t("gym.repeat.keepOne") : t("gym.repeat.keep", { count: held });

/** "books on Tue 9 Feb": when a week that is not booked yet books itself. */
export const booksOn = (week: Pick<WeeklyWeek, "opensAt">, zone: string | null): string => {
  if (!week.opensAt) return t("gym.repeat.booksItself");
  const day = nearDay(week.opensAt, zone);
  const near = day === "Today" || day === "Tomorrow";
  return near
    ? t("gym.repeat.booksNear", { day: day.toLowerCase() })
    : t("gym.repeat.booksOn", { day });
};

/** "Tue 2 Feb, 6:00 am": the moment a week books itself, on its own page. */
export const bookedOnLabel = (week: Pick<WeeklyWeek, "opensAt">, zone: string | null): string =>
  week.opensAt ? dayAndTime(week.opensAt, zone) : "";

/** What came of several dates booked in one go: how many, and the first that could not be. */
export function datesSaid(dates: readonly OneDate[], zone: string | null): string {
  const booked = dates.filter((d) => d.result === "booked").length;
  const waiting = dates.filter((d) => d.result === "waiting").length;
  const missed = dates.filter((d) => d.result === "refused");
  const first = missed[0];
  return [
    booked ? t("gym.repeat.datesBooked", { count: booked }) : "",
    waiting ? t("gym.repeat.datesWaiting", { count: waiting }) : "",
    missed.length ? t("gym.repeat.datesMissed", { count: missed.length }) : "",
    first?.message
      ? first.startsAt
        ? `${nearDay(first.startsAt, zone)}: ${first.message}`
        : first.message
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Why the last week was not booked, as staff read it: the host's reason, in words. */
export function notBookedWords(reason: string): string {
  const why = /^limit_/.test(reason) ? "limit" : reason;
  const words: Record<string, string> = {
    limit: "gym.repeat.why.limit",
    no_uses_left: "gym.repeat.why.noUses",
    no_holder: "gym.repeat.why.notCovered",
    not_covered: "gym.repeat.why.notCovered",
    not_at_location: "gym.repeat.why.notAtLocation",
    ended: "gym.repeat.why.notCovered",
    not_live: "gym.repeat.why.paused",
    paused: "gym.repeat.why.paused",
    person_on_hold: "gym.repeat.why.onHold",
    capacity: "gym.repeat.why.full",
    kept_taken: "gym.repeat.why.full",
    closed: "gym.repeat.why.full",
    class_moved: "gym.repeat.why.moved",
    agreements_due: "gym.repeat.why.agreement",
    guardian_signs: "gym.repeat.why.signs",
    emergency_contact_needed: "gym.repeat.why.contact",
    needs: "gym.repeat.why.needs",
    ages: "gym.repeat.why.ages",
    birth_date_needed: "gym.repeat.why.birthDate",
  };
  return t("gym.repeat.why", { why: t(words[why] ?? "gym.repeat.why.other") });
}

/** The week of a weekly booking a booking is, with the weekly booking it belongs to. */
export function weekOf(
  repeats: readonly WeeklyBooking[] | undefined,
  bookingId: string,
): { repeat: WeeklyBooking; week: WeeklyWeek } | null {
  for (const repeat of repeats ?? []) {
    const week = repeat.weeks.find((w) => w.bookingId === bookingId);
    if (week) return { repeat, week };
  }
  return null;
}

// --- The steps ---------------------------------------------------------------------------------------

const noAnswer = (error: unknown) =>
  signingRefusal(error)?.message || (purchaseErrorWords(error) ?? t("gym.repeat.noAnswer"));

/** What was done, in words, with what takes it back where something can. */
export type Said = (message: string, undo?: () => void) => void;

/** What waits for an answer: whether the ones already booked stay. */
export interface StopAsked extends Pick<Slot, "weekday"> {
  repeatId: string;
  held: number;
}

/**
 * Setting, skipping, following and stopping a weekly booking. `said` is given each thing done;
 * what was refused is `problem`, for the page it was pressed on.
 */
export function useWeeklyBooking(
  { useState }: { useState: UseState },
  bookings: Pick<
    BookingsHooks,
    "useRepeatSet" | "useRepeatSkip" | "useRepeatStop" | "useRepeatFollow"
  >,
  on: { said: Said; stale: () => void },
) {
  const setting = bookings.useRepeatSet();
  const skipping = bookings.useRepeatSkip();
  const stopping = bookings.useRepeatStop();
  const following = bookings.useRepeatFollow();
  const [asked, setAsked] = useState<StopAsked | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = setting.isPending || skipping.isPending || stopping.isPending || following.isPending;

  /** Runs one step: what it refused, or that nothing answered, is the page's problem. */
  async function step(run: () => Promise<string | null>): Promise<boolean> {
    if (busy) return false;
    setProblem(null);
    let refused: string | null;
    try {
      refused = await run();
    } catch (error) {
      refused = noAnswer(error);
    }
    setProblem(refused);
    on.stale();
    return refused === null;
  }

  /** Takes back a week skipped: it says when it could not be booked again. */
  async function putBack(repeatId: string, week: Pick<WeeklyWeek, "date">) {
    try {
      const answer = await skipping.mutateAsync({ repeatId, date: week.date, skip: false });
      if (answer.result === "refused") on.said(answer.message);
      else on.said(answer.message ?? t("gym.repeat.putBack", { day: weekDay(week.date) }));
    } catch (error) {
      on.said(noAnswer(error));
    }
    on.stale();
  }

  /** Takes back one just set: stopped, with what it booked given back. */
  async function unset(repeatId: string, slot: Slot) {
    try {
      const answer = await stopping.mutateAsync({ repeatId, keep: false });
      on.said(
        answer.result === "refused"
          ? answer.message
          : t("gym.repeat.stopped", { day: weekdayName(slot.weekday) }),
      );
    } catch (error) {
      on.said(noAnswer(error));
    }
    on.stale();
  }

  return {
    busy,
    problem,
    asked,
    clear() {
      setAsked(null);
      setProblem(null);
    },
    /**
     * Every week from this class on. `name` is the class's, for what is said. `gear`: what they
     * picked on its page, kept for each week; one booked already keeps what was said on it. With
     * `onAdult`, a refusal until they say which adult comes with a child is theirs to ask about, not
     * a problem.
     */
    set: (
      classId: string,
      name: string,
      zone: string | null,
      forPersonId?: string,
      gear: Bring["gear"] = {},
      comes: AdultAnswer = {},
      onAdult?: (asked: AdultRefused) => void,
    ) =>
      step(async () => {
        const answer = await setting.mutateAsync({
          classId,
          ...(forPersonId ? { forPersonId } : {}),
          ...comes,
          ...gear,
        });
        const asked = adultAsk(answer);
        if (asked && onAdult) {
          onAdult(asked);
          return null;
        }
        if (answer.result === "refused") return answer.message;
        const missed = answer.dates.filter((d) => d.result === "refused");
        on.said(
          [repeatSaid(name, answer), missed.length ? datesSaid(missed, zone) : ""]
            .filter(Boolean)
            .join(". "),
          () => void unset(answer.repeatId, answer),
        );
        return null;
      }),
    skip: (repeat: Pick<WeeklyBooking, "id">, week: Pick<WeeklyWeek, "date">) =>
      step(async () => {
        const answer = await skipping.mutateAsync({ repeatId: repeat.id, date: week.date });
        if (answer.result === "refused") return answer.message;
        on.said(
          t("gym.repeat.skipped", { day: weekDay(week.date) }),
          () => void putBack(repeat.id, week),
        );
        return null;
      }),
    follow: (repeat: Pick<WeeklyBooking, "id" | "title">) =>
      step(async () => {
        const answer = await following.mutateAsync({ repeatId: repeat.id });
        if (answer.result === "refused") return answer.message;
        on.said(repeatSaid(repeat.title ?? "Class", answer));
        return null;
      }),
    askStop: (stop: StopAsked) => {
      setProblem(null);
      setAsked(stop);
    },
    keepOn: () => setAsked(null),
    /** Stops it: `keep` leaves the ones already booked. One too late to cancel stays anyway. */
    stop: (what: StopAsked, keep: boolean) =>
      step(async () => {
        const answer = await stopping.mutateAsync({ repeatId: what.repeatId, keep });
        setAsked(null);
        if (answer.result === "refused") return answer.message;
        const day = weekdayName(what.weekday);
        on.said(
          !keep && answer.kept
            ? t("gym.repeat.stoppedKept", { day, count: answer.kept })
            : t("gym.repeat.stopped", { day }),
        );
        return null;
      }),
  };
}

export type WeeklySteps = ReturnType<typeof useWeeklyBooking>;

/** Changing one booking to another time: the times there are, and the press of one. */
export function useBookingChange(
  { useState }: { useState: UseState },
  bookings: Pick<BookingsHooks, "useChangeOptions" | "useChange">,
  /** The booking being changed; null while the page is not open. */
  bookingId: string | null,
  on: { changed: (said: string) => void; stale: () => void },
) {
  const options = bookings.useChangeOptions(bookingId ? { bookingId } : null);
  const change = bookings.useChange();
  const [problem, setProblem] = useState<string | null>(null);
  // The one pressed, whose button is busy.
  const [to, setTo] = useState<string | null>(null);
  const found = options.data;
  return {
    loading: options.isPending && !options.error,
    /** What was refused, or why there is nothing to choose from. */
    problem: problem ?? (found?.result === "refused" ? found.message : null),
    failed: Boolean(options.error),
    again: () => void options.refetch?.(),
    classes: found?.result === "options" ? found.classes : [],
    /** Whose place goes when it is changed: "Tom's place goes too.", or nothing. */
    guests: found?.result === "options" ? guestsGoLine(found.guests) : "",
    to: change.isPending ? to : null,
    async changeTo(classId: string) {
      if (!bookingId || change.isPending) return;
      setProblem(null);
      setTo(classId);
      try {
        const answer = await change.mutateAsync({ bookingId, toClassId: classId });
        if (answer.result === "refused") {
          setProblem(answer.message);
          on.stale();
          await options.refetch?.();
          return;
        }
        on.changed(
          t("gym.repeat.movedTo", {
            when: answer.startsAt ? dayAndTime(answer.startsAt, answer.timeZone) : "",
          }),
        );
      } catch (error) {
        setProblem(noAnswer(error));
      }
    },
  };
}
