// What a card says of its person beyond the board's own facts (issue 1497): where it is on its
// steps, what moves it on, the next class they are booked into and what they asked. The class is
// Bookings' answer and the question Forms', each given to the screen only where that pack is
// installed (ADR 1385), for one person or a whole board of them.
import { addDays, dateIn, formatClock, formatDay, formatDayTime } from "@composable-os/client";
import type { PipelinesWords } from "../words.ts";
import type { BoardStep, Move } from "./index.ts";

/** What a hook of another pack answers, as far as a card reads it. */
interface Read<T> {
  data?: T | undefined;
  error: unknown;
  refetch?: (() => unknown) | undefined;
}

/** The next class somebody is booked into, as Bookings' `nextClasses` answers it. */
export interface PersonNextClass {
  personId: string;
  classId: string;
  title: string | null;
  startsAt: string;
  timeZone: string | null;
  coach: string | null;
  room: string | null;
  /** Null while the business has one location. */
  location: { id: string; name: string | null } | null;
  /** It is their free first class. */
  free: boolean;
}

/** What somebody wrote on an enquiry form, as Forms' `lastAsked` answers it. */
export interface PersonAsked {
  personId: string;
  words: string;
  via: "site" | "app" | "page" | "link" | "staff" | null;
  at: string | null;
}

/** What a card asks of the Bookings pack (`usesIfInstalled`). */
export interface NextClassHooks {
  useNextClasses(personIds: string[]): Read<{ items: PersonNextClass[] }>;
}

/** What a card asks of the Forms pack (`usesIfInstalled`). */
export interface AskedHooks {
  useLastAsked(personIds: string[]): Read<{ items: PersonAsked[] }>;
}

export interface StepPlace {
  /** The step or ending the card is on; null when it is on neither. */
  name: string | null;
  /** Which of the steps it is, from 1, and of how many; null at an ending. */
  at: number | null;
  of: number;
  /** Where it goes from here by itself or by hand: the next step, or after the last the good ending. */
  next: BoardStep | null;
}

/** Where a card is on its pipeline's steps. An ending is none of them: it is said by name alone. */
export function stepPlace(steps: readonly BoardStep[], stepId: string | null): StepPlace {
  const open = steps.filter((s) => s.type === "open");
  const index = open.findIndex((s) => s.id === stepId);
  return {
    name: steps.find((s) => s.id === stepId)?.name ?? null,
    at: index < 0 ? null : index + 1,
    of: open.length,
    next: index < 0 ? null : (open[index + 1] ?? steps.find((s) => s.type === "won") ?? null),
  };
}

/**
 * What moves a card on without anyone: "Moves to Came to trial when they come to their trial
 * class". Null when nothing does, so a card never promises a move nobody set up.
 */
export function movesToWords(next: BoardStep | null, moves: readonly Move[]): string | null {
  const when = next?.movesOn && moves.find((m) => m.id === next.movesOn)?.name;
  return next && when ? `Moves to ${next.name} ${when}` : null;
}

/** A day inside a sentence: "today", "tomorrow", "Wed 13 Jan". */
function dayInside(at: string, zone: string | null, now: Date): string {
  const [day, today] = [dateIn(at, zone), dateIn(now, zone)];
  if (day === today) return "today";
  if (day === addDays(today, 1)) return "tomorrow";
  return formatDay(at, { zone, weekday: "short", year: false });
}

/** A class as a card says it, in the class's own time zone. */
export function classSaid(next: PersonNextClass, words: PipelinesWords, now: Date = new Date()) {
  const zone = next.timeZone;
  return {
    weekday: formatDay(next.startsAt, { zone, weekday: "short", date: false }),
    date: formatDay(next.startsAt, { zone, month: false, year: false }),
    kind: `${next.free ? words.freeClass : words.nextClass}, ${dayInside(next.startsAt, zone, now)}`,
    what: [formatClock(next.startsAt, zone), next.title].filter(Boolean).join(" · "),
    where: [next.coach, next.room, next.location?.name].filter(Boolean).join(" · "),
  };
}

const ASKED_ON: Record<string, string> = {
  site: " on the website form",
  app: " in the app",
  page: " on the form",
  link: " on the form",
};

/** Who asked, where and when: "Ella asked on the website form, 6:43 am". */
export function askedSaid(asked: PersonAsked, first: string, now: Date = new Date()): string {
  const at = asked.at && new Date(asked.at);
  const when =
    at &&
    (dateIn(at) === dateIn(now)
      ? formatClock(at)
      : formatDayTime(at, { weekday: "short", year: at.getFullYear() !== now.getFullYear() }));
  return [`${first} asked${ASKED_ON[asked.via ?? ""] ?? ""}`, when].filter(Boolean).join(", ");
}
