// What a member reads of a waitlist (stage 165): their place in line, the question when a place
// comes free, and what a full class's waitlist does. Words and times only: who is asked, until
// when, and whether the place is still there are the host's answers.
import { formatClock } from "@composable-os/client";
import { t } from "../messages/en.ts";
import type { AnswerResult, ClassListView, MyBooking, TimetableClass } from "./index.ts";
import {
  cancelByLabel,
  nearDay,
  ordinal,
  startsLabel,
  waitlistCloses,
  waitlistOpen,
} from "./index.ts";
import { minutesWords } from "./settings.ts";
import type { ClassFact } from "./timetable.ts";

/** "3rd in line". */
export function waitlistPlace(position: number | null): string {
  return position === null
    ? t("gym.waitlist.onIt")
    : t("gym.waitlist.inLine", { place: ordinal(position) });
}

/** "You're 3rd in line". */
export const youAreInLine = (position: number | null): string =>
  position === null
    ? t("gym.waitlist.youAreOnIt")
    : t("gym.waitlist.youAre", { place: ordinal(position) });

/** Whether a waiter has a place to say yes or no to. */
export const hasAsk = (booking: Pick<MyBooking, "place"> | null | undefined): boolean =>
  booking?.place === "asked" || booking?.place === "open";

/** Where a waiter stands, beside a class in a list: "A place came free", "3rd in line". */
export const waitingStatus = (booking: Pick<MyBooking, "place" | "position">): string =>
  hasAsk(booking) ? t("gym.waitlist.cameFree") : waitlistPlace(booking.position);

/** The question about a place, and its two answers. */
export interface PlaceAsk {
  /** "A place came free in Spin. Want it?" */
  title: string;
  /** "Say yes by 11:20 am." or that the first yes gets it. */
  line: string;
  yes: string;
  no: string;
}

/** The question a waiter has to answer now; null when there is none. */
export function placeAsk(
  booking: Pick<MyBooking, "place" | "answerBy" | "title" | "timeZone"> | null | undefined,
): PlaceAsk | null {
  if (!booking || !hasAsk(booking)) return null;
  return {
    title: t("gym.waitlist.want", { className: booking.title ?? t("gym.classes.aClass") }),
    line:
      booking.place === "asked" && booking.answerBy
        ? t("gym.waitlist.sayYesBy", { time: formatClock(booking.answerBy, booking.timeZone) })
        : t("gym.waitlist.firstYes"),
    yes: t("gym.waitlist.yes"),
    no: t("gym.waitlist.no"),
  };
}

/**
 * What a waiter's page says over its facts: the question about a place, that somebody else has
 * it, or their place in line.
 */
export function waitingNotice(
  booking: Pick<MyBooking, "place" | "position" | "answerBy" | "title" | "timeZone">,
): { title: string; line: string } {
  const ask = placeAsk(booking);
  if (ask) return { title: ask.title, line: ask.line };
  return booking.place === "gone"
    ? {
        title: t("gym.waitlist.wentToSomeone"),
        line: t("gym.waitlist.stillOnIt", { place: youAreInLine(booking.position) }),
      }
    : { title: youAreInLine(booking.position), line: t("gym.waitlist.leaveAnyTime") };
}

/** "Held for you: Until 12:42 pm", and until when they could still cancel for free. */
export function askFacts(
  booking: Pick<MyBooking, "place" | "answerBy" | "cancelBy" | "freeMinutes" | "timeZone">,
): ClassFact[] {
  if (!hasAsk(booking)) return [];
  const { answerBy, cancelBy, freeMinutes, timeZone } = booking;
  const free = cancelBy
    ? cancelByLabel({ state: "booked", cancelBy, timeZone })
    : freeMinutes
      ? t("gym.waitlist.freeAfterYes", { time: minutesWords(freeMinutes) })
      : t("gym.app.booking.freeToChangeNoLonger");
  return [
    ...(booking.place === "asked" && answerBy
      ? [
          {
            label: t("gym.waitlist.heldForYou"),
            value: t("gym.waitlist.until", { time: formatClock(answerBy, timeZone) }),
          },
        ]
      : []),
    { label: t("gym.bookings.cancelForFree"), value: free },
  ];
}

/** What to say once the host has answered a yes or a no. */
export function answered(
  result: AnswerResult,
  booking: Pick<MyBooking, "title" | "startsAt" | "timeZone">,
): string {
  if (result.result === "refused") return result.message;
  if (result.result === "passed") return t("gym.waitlist.passed");
  const place = {
    className: booking.title ?? t("gym.classes.aClass"),
    when: startsLabel(booking),
  };
  return result.freeUntil
    ? t("gym.waitlist.inUntil", {
        ...place,
        time: formatClock(result.freeUntil, booking.timeZone),
      })
    : t("gym.waitlist.in", place);
}

/** Why a free place could not be theirs, for staff, by the host's code. */
const PASSED_OVER: Readonly<Record<string, Parameters<typeof t>[0]>> = {
  no_holder: "gym.waitlist.over.noHolder",
  no_uses_left: "gym.waitlist.over.noUses",
  ended: "gym.waitlist.over.noHolder",
  too_early: "gym.waitlist.over.noHolder",
  not_live: "gym.waitlist.over.noHolder",
  not_covered: "gym.waitlist.over.notCovered",
  on_hold: "gym.waitlist.over.onHold",
  ages: "gym.waitlist.over.ages",
  birth_date_needed: "gym.waitlist.over.birthDate",
};

/**
 * What staff read of a waiter beside their place in line: "Asked 9:12 am, until 10:12 am",
 * "Asked 9:12 am, said no", "Told of a place 9:12 am", or why a place could not be theirs. Empty
 * for one nothing has happened to.
 */
export function waiterLine(
  { waitlist, passedOver }: Pick<ClassListView["bookings"][number], "waitlist" | "passedOver">,
  zone: string | null,
): string {
  const time = (at: string) => {
    const day = nearDay(at, zone);
    return day === "Today" ? formatClock(at, zone) : `${day}, ${formatClock(at, zone)}`;
  };
  const { askedAt, answerBy, answer, toldAt } = waitlist ?? {};
  if (passedOver && answer !== "no" && answer !== "no_answer") {
    return t(PASSED_OVER[passedOver] ?? "gym.waitlist.over.other");
  }
  if (toldAt && toldAt > (askedAt ?? "")) return t("gym.waitlist.told", { time: time(toldAt) });
  if (!askedAt) return "";
  if (answer === "no") return t("gym.waitlist.askedNo", { time: time(askedAt) });
  if (answer === "no_answer") return t("gym.waitlist.askedNothing", { time: time(askedAt) });
  return answerBy
    ? t("gym.waitlist.askedUntil", { time: time(askedAt), by: time(answerBy) })
    : t("gym.waitlist.asked", { time: time(askedAt) });
}

type Full = Pick<TimetableClass, "waitlist" | "places">;

/** Whether a full class's waitlist has as many people as the business lets wait. */
export const waitlistFull = ({ waitlist }: Pick<TimetableClass, "waitlist">): boolean =>
  waitlist?.most != null && waitlist.waiting >= waitlist.most;

/** Whether a member can join a full class's waitlist now. */
export const canJoinWaitlist = (klass: Full, now: Date = new Date()): boolean =>
  klass.places.status === "sold_out" && waitlistOpen(klass, now) && !waitlistFull(klass);

/** What a full class's waitlist does with a place that comes free, said before they join. */
export function waitlistDoes(klass: Pick<TimetableClass, "waitlist" | "timeZone">): string {
  const { way, answerMinutes } = klass.waitlist ?? {};
  if (waitlistFull(klass)) return t("gym.waitlist.full");
  if (way === "all") return t("gym.waitlist.doesAll");
  if (way !== "ask") {
    const time = waitlistCloses(klass);
    return time
      ? t("gym.bookings.aPlaceThatComesFreeBefore", { time })
      : t("gym.waitlist.doesNext");
  }
  return answerMinutes
    ? t("gym.waitlist.doesAsk", { time: minutesWords(answerMinutes) })
    : t("gym.waitlist.doesAskPlain");
}

/** "Books you in: Until 3:30 pm", in the words of what the class's waitlist does. */
export function waitlistFact(
  klass: Pick<TimetableClass, "waitlist" | "timeZone">,
): ClassFact | null {
  const { closesAt, way } = klass.waitlist ?? {};
  if (!closesAt) return null;
  const until = cancelByLabel({ state: "booked", cancelBy: closesAt, timeZone: klass.timeZone });
  const label =
    way === "ask"
      ? t("gym.waitlist.asksYou")
      : way === "all"
        ? t("gym.waitlist.tellsYou")
        : t("gym.waitlist.booksYouIn");
  return { label, value: until };
}

/** A member's bell on a class, by the class's id or the bell's own (what an alert opens). */
export const bellFor = <T extends { id: string; classId: string }>(
  id: string | undefined,
  bells: readonly T[] | undefined,
): T | undefined => bells?.find((bell) => bell.classId === id || bell.id === id);
