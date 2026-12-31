// The rest of one to ones for a screen (stage 174): a cancel's question, somebody standing in, the
// same time every week, whose coach is whose, and regular reviews. Words, and the run of a member's
// own page of them, which the phone and the website share. Every rule and answer is the host's.
import { formatDay, formatMinuteOfDay, purchaseErrorWords } from "@composable-os/client";
import { t } from "../messages/en.ts";
import type { BookingsHooks, BookingsOperations } from "./index.ts";
import { nearDay } from "./index.ts";
import {
  dayAndTime,
  type MyOneToOne,
  type OneToOneCancel,
  shortPrice,
  type UseState,
} from "./one-to-ones.ts";
import { everyDay } from "./repeats.ts";

type Out<N extends keyof BookingsOperations> = BookingsOperations[N]["output"];

export type WeeklyTime = Out<"x.bookings.myWeeklyTimes">["times"][number];
export type MyCoachPerson = Out<"x.bookings.myCoach">["people"][number];
export type CoachAsk = Out<"x.bookings.coachAsks">["asks"][number];
export type CoverNeeded = Out<"x.bookings.coverNeeded">["staffMembers"][number];
export type CoverBooking = Out<"x.bookings.coverBookings">["bookings"][number];
export type CoachReview = Out<"x.bookings.coachReviews">["reviews"][number];

const firstOf = (name: string | null | undefined): string =>
  name?.trim().split(/\s+/)[0] || t("gym.oneToOne.them");

// --- Cancelling -------------------------------------------------------------------------------------

/** "Cancel tomorrow?", "Cancel Thu 4 Feb?": the question, with the day it is about. */
export function cancelTitle(one: Pick<MyOneToOne, "startsAt" | "timeZone">): string {
  const near = nearDay(one.startsAt, one.timeZone);
  const day = near === "Today" || near === "Tomorrow" ? near.toLowerCase() : near;
  return t("gym.oneToOne.cancelDay", { day });
}

/** What the press says: "Cancel for free", "Cancel, get $35 back", "Cancel, it costs $35". */
export function cancelLabel(asked: OneToOneCancel): string {
  const { now, currency } = asked;
  if (now.cost === "free") return t("gym.oneToOne.cancelFree");
  if (now.cost === "part" && now.on === "kept" && now.back !== null) {
    return t("gym.oneToOne.cancelBack", { price: shortPrice(now.back, currency) });
  }
  if (now.cost === "part" && now.charge !== null) {
    return t("gym.oneToOne.cancelCosts", { price: shortPrice(now.charge, currency) });
  }
  return t("gym.oneToOne.cancelAnyway");
}

/** Under what it costs now: until when it was free, and until when moving it still is. */
export function cancelMore(asked: OneToOneCancel, zone: string | null): string {
  return [
    asked.late && asked.freeUntil
      ? t("gym.oneToOne.wasFree", { time: dayAndTime(asked.freeUntil, zone) })
      : "",
    asked.late && asked.moveUntil
      ? t("gym.oneToOne.moveStillFree", { time: dayAndTime(asked.moveUntil, zone) })
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** "Tess is away. Omar can take you.": who has it now, or that nobody can; empty for neither. */
export function coverWords(one: Pick<MyOneToOne, "cover" | "staffMember">): string {
  if (!one.cover) return "";
  const away = firstOf(one.cover.away);
  return one.cover.kind === "asked"
    ? t("gym.oneToOne.coverAsked", { away })
    : t("gym.oneToOne.coverStandIn", { away, name: firstOf(one.staffMember?.name) });
}

/** "Sam. They pay $45 when they come": who comes too, and their half. */
export function secondLine(one: Pick<MyOneToOne, "second">, currency: string | null): string {
  if (!one.second) return "";
  const { name, owes } = one.second;
  return [
    name,
    owes === null ? "" : t("gym.oneToOne.secondPays", { price: shortPrice(owes, currency) }),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "The link shows here from Thu 4 Feb, 6:15 am." Empty once it does, or with none to show. */
export const videoLinkLine = (
  one: Pick<MyOneToOne, "video" | "videoLink" | "linkFrom" | "timeZone">,
): string =>
  one.video && !one.videoLink && one.linkFrom
    ? t("gym.oneToOne.linkFrom", { time: dayAndTime(one.linkFrom, one.timeZone) })
    : "";

// --- The same time every week ------------------------------------------------------------------------

/** "Every Thursday, 6:30 am". */
export const weeklyLabel = (w: Pick<WeeklyTime, "weekday" | "minute">): string =>
  `${everyDay(w)}, ${formatMinuteOfDay(w.minute)}`;

const shortDay = (date: string) => formatDay(date, { weekday: "short", year: false });

const MISSED = {
  away: "gym.weeklyTime.missed.away",
  closed: "gym.weeklyTime.missed.closed",
  busy: "gym.weeklyTime.missed.busy",
  nothing_pays: "gym.weeklyTime.missed.nothing_pays",
  on_hold: "gym.weeklyTime.missed.on_hold",
  other: "gym.weeklyTime.missed.other",
} as const;

/** What to know of one: weeks left out and why, when it ends, and that it is not kept now. */
export function weeklyNotes(w: WeeklyTime): string[] {
  return [
    ...(w.holding ? [] : [t("gym.weeklyTime.notKept")]),
    ...w.missed.map((m) =>
      t(MISSED[m.reason], { day: shortDay(m.date), name: firstOf(w.staffMember.name) }),
    ),
    ...(w.until ? [t("gym.weeklyTime.until", { day: shortDay(w.until) })] : []),
  ];
}

// --- Reviews ------------------------------------------------------------------------------------------

/** "Next review, week of Mon 1 Mar", or when it is booked. */
export function reviewLine(
  review: Pick<MyCoachPerson["reviews"][number], "weekOf" | "bookedFor">,
  zone: string | null = null,
): string {
  return review.bookedFor
    ? t("gym.review.booked", { time: dayAndTime(review.bookedFor, zone) })
    : t("gym.review.next", { day: shortDay(review.weekOf) });
}

// --- A member's own page of them -----------------------------------------------------------------------

export type CoachingHooks = Pick<
  BookingsHooks,
  | "useMyCoach"
  | "useMyWeeklyTimes"
  | "useStopWeeklyTime"
  | "useAskAboutCoach"
  | "useTakeBackCoachAsk"
>;

/**
 * What a member has standing: whose coach is whose, what they asked, times kept every week and
 * reviews to come, each with what can be done about it. An answer is said in the host's words.
 */
export function useCoaching({ useState }: { useState: UseState }, bookings: CoachingHooks) {
  const coach = bookings.useMyCoach();
  const weekly = bookings.useMyWeeklyTimes();
  const stop = bookings.useStopWeeklyTime();
  const ask = bookings.useAskAboutCoach();
  const takeBack = bookings.useTakeBackCoachAsk();
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function send(
    call: () => Promise<{ result: string; message?: string }>,
    done: string,
  ): Promise<boolean> {
    setSaid(null);
    setProblem(null);
    try {
      const answer = await call();
      if (answer.result === "refused") {
        setProblem(answer.message ?? t("gym.oneToOne.offline"));
        return false;
      }
      setSaid(answer.message ?? done);
      return true;
    } catch (error) {
      setProblem(purchaseErrorWords(error) ?? t("gym.oneToOne.offline"));
      return false;
    } finally {
      void coach.refetch?.();
      void weekly.refetch?.();
    }
  }

  const people = coach.data?.people ?? [];
  return {
    people,
    weekly: weekly.data?.times ?? [],
    /** Whether there is anything of theirs to show. */
    any:
      Boolean(weekly.data?.times.length) ||
      people.some((p) => p.coach || p.asks.length || p.reviews.length),
    said,
    problem,
    busy: stop.isPending || ask.isPending || takeBack.isPending,
    /** What was asked on this booking, and is not answered yet. */
    askedOn: (appointmentId: string) =>
      people.flatMap((p) => p.asks).find((a) => a.appointmentId === appointmentId) ?? null,
    stopWeekly: (weeklyId: string) =>
      send(() => stop.mutateAsync({ weeklyId }), t("gym.weeklyTime.stopped")),
    /** Somebody else on a booking: who they would like, or anyone (null). No reason is asked. */
    askDifferent: (one: Pick<MyOneToOne, "id">, staffMemberId: string | null) =>
      send(
        () =>
          ask.mutateAsync({
            kind: "different",
            appointmentId: one.id,
            ...(staffMemberId ? { staffMemberId } : {}),
          }),
        t("gym.myCoach.asked"),
      ),
    /** Somebody to be their coach, or a child's. */
    askMine: (person: Pick<MyCoachPerson, "personId">, staffMemberId: string) =>
      send(
        () => ask.mutateAsync({ kind: "mine", staffMemberId, personId: person.personId }),
        t("gym.myCoach.asked"),
      ),
    takeBack: (askId: string) =>
      send(() => takeBack.mutateAsync({ askId }), t("gym.myCoach.takenBack")),
  };
}

export type Coaching = ReturnType<typeof useCoaching>;

// --- Staff ---------------------------------------------------------------------------------------------

/** "Would like Omar, not Tess", "Would like somebody else": what somebody asked, as staff read it. */
export function askLine(ask: CoachAsk): string {
  const wants = ask.staffMember ? firstOf(ask.staffMember.name) : null;
  const words =
    ask.kind === "mine"
      ? t("gym.coachAsks.mine", { name: wants ?? "" })
      : wants
        ? t(ask.now ? "gym.coachAsks.differentNot" : "gym.coachAsks.differentTo", {
            name: wants,
            now: firstOf(ask.now?.name),
          })
        : t("gym.coachAsks.different", { now: firstOf(ask.now?.name) });
  const on = ask.startsAt
    ? t("gym.coachAsks.on", { time: dayAndTime(ask.startsAt, ask.timeZone) })
    : "";
  return [words, on].filter(Boolean).join(" · ");
}

/** "2 to cover, Thu 4 Feb", "6 to cover, Thu 4 Feb to Fri 12 Feb". */
export function coverLine(who: Pick<CoverNeeded, "bookings" | "from" | "to">): string {
  const count = t("gym.cover.count", { count: who.bookings });
  const days =
    who.from === who.to
      ? shortDay(who.from)
      : t("gym.cover.days", { from: shortDay(who.from), to: shortDay(who.to) });
  return `${count}, ${days}`;
}
