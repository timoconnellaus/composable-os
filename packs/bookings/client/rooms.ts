// Rooms a member books (stage 158) for a screen: the words that say one, and the two runs of steps
// a member goes through (booking one, and cancelling or moving their own), which the phone and the
// website share. As the rest of this entry it holds no rule: what is open, when, for how many,
// what pays, what it costs and until when it can be changed are the host's answers.
import {
  type AgreementsOutcome,
  ageRefusal,
  asksBirthDate,
  clockIn,
  dateIn,
  formatClock,
  formatClockRange,
  formatDay,
  minutesHeld,
  momentAt,
  type RefusedDocument,
  type SigningRefusal,
  signingRefusal,
  todayIn,
  viewerTimeZone,
  withAgreements,
} from "@composable-os/client";
import { t } from "../messages/en.ts";
import { type AdultAnswer, type AdultRefused, adultAsk, guestsGoLine } from "./adults.ts";
import { useBring } from "./bring.ts";
import type { BookingsHooks, BookingsOperations } from "./index.ts";
import { agesLine, cancelByLabel, nearDay } from "./index.ts";
import {
  type BirthDateAsked,
  cardWays,
  dayAndTime,
  type HeldToPay,
  noAnswer,
  type PaysByCard,
  readCardWay,
  shortPrice,
  type UseState,
} from "./one-to-ones.ts";

type Out<N extends keyof BookingsOperations> = BookingsOperations[N]["output"];
type In<N extends keyof BookingsOperations> = BookingsOperations[N]["input"];

export type BookableRoom = Out<"x.bookings.rooms">["rooms"][number];
export type RoomTimes = Out<"x.bookings.roomTimes">;
export type RoomDay = RoomTimes["days"][number];
export type RoomTime = RoomDay["times"][number];
export type RoomCheck = Extract<Out<"x.bookings.roomCheck">, { result: "check" }>;
export type RoomBooked = Extract<Out<"x.bookings.bookRoom">, { result: "booked" }>;
export type MyRoom = Out<"x.bookings.myRooms">["rooms"][number];
export type RoomDayView = Out<"x.bookings.roomDay">;
export type RoomOnDay = RoomDayView["rooms"][number];
export type RoomDayItem = RoomOnDay["items"][number];
export type RoomSetup = Out<"x.bookings.roomSetup">;
export type RoomSetupRoom = RoomSetup["rooms"][number];
export type RoomSave = In<"x.bookings.roomSave">;

// --- Words -----------------------------------------------------------------------------------------

/** "Yours alone, up to 4 people", "Shared, 6 places", after where it is when there are several. */
export function roomFits(room: {
  byPlace: boolean;
  most: number | null;
  location?: { name: string | null } | null;
}): string {
  const fits = room.byPlace
    ? t("gym.room.shared", { count: room.most ?? 1 })
    : room.most !== null && room.most > 1
      ? t("gym.room.alone", { count: room.most })
      : t("gym.room.aloneOne");
  return [room.location?.name, fits].filter(Boolean).join(" · ");
}

/** Its line on its own page: "Yours alone, up to 4 people · 16 and over". */
export const roomLine = (
  room: Pick<BookableRoom, "byPlace" | "most" | "ages" | "location">,
): string =>
  [roomFits(room), room.ages.from === null && room.ages.to === null ? "" : agesLine(room.ages)]
    .filter(Boolean)
    .join(" · ");

/** When it is next free: "Free 4:00 pm" today, "Free tomorrow", "Free Fri 5 Feb". */
export function nextFreeLabel(next: string | null, zone: string | null, locale?: string): string {
  if (!next) return t("gym.room.noneSoon");
  const day = nearDay(next, zone, locale);
  if (day === "Today") return t("gym.room.free", { when: formatClock(next, zone) });
  return t("gym.room.free", { when: day === "Tomorrow" ? day.toLowerCase() : day });
}

/** "Just me", "2 people". */
export const peopleLabel = (people: number): string =>
  people === 1 ? t("gym.room.justMe") : t("gym.room.people", { count: people });

/** "Fri 5 Feb, 1:30 pm–2:15 pm". */
export function roomSpan(
  at: { startsAt: string; endsAt: string },
  zone: string | null,
  locale?: string,
): string {
  const day = formatDay(at.startsAt, { zone, weekday: "short", year: false, locale });
  return `${day}, ${formatClockRange(at.startsAt, at.endsAt, zone)}`;
}

/** What the people after the first add: "$20 more for the second person". */
export function extrasLine(
  amount: number,
  people: number,
  currency: string | null | undefined,
): string {
  if (amount <= 0 || people < 2) return "";
  const price = shortPrice(amount, currency);
  return people === 2
    ? t("gym.room.secondMore", { price })
    : t("gym.room.othersMore", { price, count: people - 1 });
}

/** What it costs, once a time is chosen: "Free with Unlimited", "$45", with what others add. */
export function roomCostLine(check: RoomCheck, people: number): string {
  const [holder] = check.holders;
  if (holder) {
    return [
      t("gym.room.freeWith", { plan: holder.title ?? t("gym.room.yourPlan") }),
      extrasLine(check.extras, people, check.currency),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (check.alone === null) return "";
  return check.alone === 0 ? t("gym.room.noCost") : shortPrice(check.alone, check.currency);
}

/** "2 left that week, 1 after this"; "No limit" for a plan without one. */
export const roomsLeft = (holder: RoomCheck["holders"][number]): string =>
  holder.left === null
    ? t("gym.oneToOne.noLimit")
    : t("gym.room.leftAfter", { left: holder.left, after: holder.after ?? 0 });

/** Until when it can be changed, said before booking. */
export function roomTerms(check: Pick<RoomCheck, "freeUntil" | "timeZone">, locale?: string) {
  return check.freeUntil
    ? t("gym.room.freeUntil", { time: dayAndTime(check.freeUntil, check.timeZone, locale) })
    : t("gym.room.noChange");
}

/** "Booked: Sauna, Fri 5 Feb, 5:00 pm". */
export function roomBookedLine(
  made: { room: string | null; startsAt: string; timeZone: string | null },
  forName?: string | null,
): string {
  const said = t("gym.room.booked", {
    room: made.room ?? t("gym.room.room"),
    time: dayAndTime(made.startsAt, made.timeZone),
  });
  return forName ? `${said}, ${t("gym.oneToOne.forName", { name: forName })}` : said;
}

/** "Paid. Sauna is yours, Thu 5 Feb, 5:00 pm." */
export function roomPaidWords(
  made: { room: string | null; startsAt: string; timeZone: string | null },
  forName?: string | null,
): string {
  const words = {
    room: made.room ?? t("gym.room.room"),
    time: dayAndTime(made.startsAt, made.timeZone),
  };
  return forName
    ? t("gym.room.paidFor", { ...words, name: forName })
    : t("gym.room.paidYours", words);
}

/** What pays for one of theirs: "$20 to pay when you come", "In your plan", "$24 paid by card". */
export function roomPaidLine(one: MyRoom, currency: string | null): string {
  if (one.state === "pending") return t("gym.oneToOne.notPaid");
  if (one.paid !== null) {
    return t("gym.oneToOne.paidByCard", { price: shortPrice(one.paid, currency) });
  }
  if (one.owes !== null) return t("gym.oneToOne.toPay", { price: shortPrice(one.owes, currency) });
  return one.included ? t("gym.room.inYourPlan") : t("gym.oneToOne.paid");
}

/** "Until 1:00 pm on Fri 5 Feb": when changing one stops. */
export const roomFreeUntilLabel = (one: MyRoom): string =>
  cancelByLabel({ state: one.state, cancelBy: one.freeUntil, timeZone: one.timeZone });

/** Why a booked one cannot be changed now: "Too late to change: it starts at 5:00 pm. …". */
export const roomTooLate = (one: MyRoom): string =>
  t("gym.room.tooLate", { time: formatClock(one.startsAt, one.timeZone) });

export type PartOfDay = "morning" | "afternoon" | "evening";

/** A day's times under Morning, Afternoon and Evening, the empty ones left out. */
export function timesByPart<T extends { startsAt: string }>(
  times: readonly T[],
  zone: string | null,
): { part: PartOfDay; label: string; times: T[] }[] {
  const of = (at: string): PartOfDay => {
    const h = clockIn(at, zone)?.hour ?? 0;
    return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
  };
  return (["morning", "afternoon", "evening"] as const)
    .map((part) => ({
      part,
      label: t(`gym.room.${part}`),
      times: times.filter((x) => of(x.startsAt) === part),
    }))
    .filter((group) => group.times.length > 0);
}

/** Whether a price goes under each time: only where they are not all the same. */
export function pricesDiffer(days: readonly RoomDay[]): boolean {
  return new Set(days.flatMap((d) => d.times.map((x) => x.price))).size > 1;
}

/**
 * Why a day with free times has none for them, in words: they have booked it as often as it can be
 * that day or week. Empty when that is not why.
 */
export function limitLine(day: RoomDay | undefined, room: string, zone: string | null): string {
  const first = day?.times[0];
  if (!day || !first) return "";
  if (day.times.some((x) => x.passes === null)) return "";
  // "the sauna", as a sentence says it; a name in capitals ("PT room") stays as it is.
  const said = /^\p{Lu}\p{Ll}/u.test(room) ? room[0]?.toLowerCase() + room.slice(1) : room;
  if (day.times.some((x) => x.passes === "in_day")) {
    if (day.date === todayIn(zone)) return t("gym.room.usedToday", { room: said });
    const near = nearDay(first.startsAt, zone);
    return t("gym.room.usedDay", {
      room: said,
      day: near === "Tomorrow" ? near.toLowerCase() : `on ${near}`,
    });
  }
  if (day.times.some((x) => x.passes === "in_week")) return t("gym.room.usedWeek", { room: said });
  return "";
}

/** The moment it is `time` ("14:00", up to "24:00") on a local date, in a zone. */
export function instantOn(date: string, time: string, zone: string | null): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return momentAt(date, hour, minute, zone ?? viewerTimeZone());
}

/** "14:00", the time of day a moment is in a zone. */
export function timeOfDay(at: string, zone: string | null): string {
  const { hour = 0, minute = 0 } = clockIn(at, zone) ?? {};
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Where a day's item stands on that date, in local time: "06:30" and how many minutes. */
export function placeOnDay(
  item: { startsAt: string; endsAt: string },
  date: string,
  zone: string | null,
): { starts: string; length: string } {
  const start = Date.parse(instantOn(date, "00:00", zone));
  const end = Date.parse(instantOn(date, "24:00", zone));
  const from = Math.max(start, Date.parse(item.startsAt));
  const until = Math.min(end, Date.parse(item.endsAt));
  return {
    starts: timeOfDay(new Date(from).toISOString(), zone),
    length: String(Math.max(0, Math.round((until - from) / 60_000))),
  };
}

/** One line of a room's day: "2 people · $20 to pay", "Free with their plan". */
export function dayItemLine(item: RoomDayItem, currency: string | null): string {
  if (item.kind !== "booking") return "";
  return [
    item.people ? t("gym.room.people", { count: item.people }) : "",
    item.owes !== null
      ? t("gym.roomDay.toPay", { price: shortPrice(item.owes, currency) })
      : item.paying
        ? t("gym.roomDay.paying")
        : item.paid
          ? t(item.byCard ? "gym.roomDay.byCard" : "gym.oneToOne.paid")
          : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

// --- Booking one ------------------------------------------------------------------------------------

type BookHooks = Pick<
  BookingsHooks,
  "useFamily" | "useRoomTimes" | "useRoomCheck" | "useBookRoom" | "useWhatToBring" | "useChangeGear"
>;

/** The days asked for, with only the times they can book; and those of the day chosen. */
function daysOf(data: RoomTimes | undefined, date: string | null) {
  const all = data?.days ?? [];
  const days = all
    .map((d) => ({ ...d, times: d.times.filter((x) => x.passes === null) }))
    .filter((d) => d.times.length > 0);
  const shown = date ?? days[0]?.date ?? all[0]?.date ?? todayIn(data?.timeZone ?? null);
  return {
    days,
    date: shown,
    today: days.find((d) => d.date === shown)?.times ?? [],
    limited: data
      ? limitLine(
          all.find((d) => d.date === shown),
          data.room.name,
          data.timeZone,
        )
      : "",
    next: days.find((d) => d.date > shown) ?? days[0] ?? null,
  };
}

/**
 * Booking a room: who for, how many, how long and when on one page (`pick`), then what pays and
 * until when it can be changed (`check`). A time someone else took meanwhile takes the member back
 * to what is left, and says so.
 */
export function useRoomBooking(
  { useState }: { useState: UseState },
  bookings: BookHooks,
  room: Pick<BookableRoom, "id" | "name" | "lengths" | "most" | "needs">,
  onBooked: (made: RoomBooked, forName: string | null) => void,
  card?: PaysByCard,
) {
  const family = bookings.useFamily();
  const everyone = family.data?.people ?? [];
  const [step, setStep] = useState<"pick" | "check">("pick");
  const [personId, setPersonId] = useState<string | null>(null);
  const [people, setPeople] = useState(1);
  const [lengthId, setLengthId] = useState<string | null>(room.lengths[0]?.id ?? null);
  const [date, setDate] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [payWith, setPayWith] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [due, setDue] = useState<RefusedDocument[] | null>(null);
  const [birth, setBirth] = useState<BirthDateAsked | null>(null);
  const [held, setHeld] = useState<HeldToPay | null>(null);
  const [sign, setSign] = useState<SigningRefusal | null>(null);
  // Which adult comes with a child, or a tick (stage 167): asked for, and what was answered.
  const [adult, setAdult] = useState<AdultRefused | null>(null);
  const [comes, setComes] = useState<AdultAnswer>({});

  const child = everyone.find((p) => p.personId === personId && !p.self) ?? null;
  const length = room.lengths.find((l) => l.id === lengthId) ?? room.lengths[0];
  const asked = {
    roomId: room.id,
    ...(length ? { lengthId: length.id } : {}),
    people,
    ...(child ? { personId: child.personId } : {}),
  };
  const times = bookings.useRoomTimes(asked);
  const shown = daysOf(times.data, date);
  // A length or a number of people it no longer fits: the time is not chosen any more.
  const chosen = shown.today.find((x) => x.startsAt === startsAt) ?? null;
  const check = bookings.useRoomCheck(chosen ? { ...asked, startsAt: chosen.startsAt } : null);
  const told = chosen && check.data?.result === "check" ? check.data : null;
  const owed = told?.extras ?? 0;
  const ways: string[] = told
    ? [
        // What the extra people add is paid by card in the app, or at the business, where each can
        // be done.
        ...told.holders.flatMap((h) => [
          ...(owed > 0 ? cardWays(card, h.id) : []),
          ...(owed === 0 || told.payThere ? [h.id] : []),
        ]),
        ...(told.alone !== null && told.alone > 0 ? cardWays(card) : []),
        ...(told.alone !== null && (told.payThere || told.alone === 0) ? ["there"] : []),
      ]
    : [];
  const pay = payWith && ways.includes(payWith) ? payWith : (ways[0] ?? null);
  const book = bookings.useBookRoom();
  // Read once a time is picked, so the page that asks has it ready.
  const bring = useBring(
    { useState },
    bookings,
    chosen ? { roomId: room.id, ...(child ? { forPersonId: child.personId } : {}) } : null,
    { who: child?.name ?? null, later: !child && room.needs?.met === false },
  );

  const change = (what: () => void) => {
    setProblem(null);
    what();
  };

  async function confirm(answered: AdultAnswer = {}): Promise<void> {
    if (!told || !pay || book.isPending) return;
    setProblem(null);
    if (!bring.ready()) return;
    const byCard = readCardWay(pay);
    const given = { ...comes, ...answered };
    setComes(given);
    let outcome: AgreementsOutcome<Out<"x.bookings.bookRoom">>;
    try {
      outcome = await withAgreements(() =>
        book.mutateAsync({
          ...asked,
          ...given,
          startsAt: told.startsAt,
          ...bring.gear,
          ...(pay === "there"
            ? { payThere: true, amount: told.alone ?? 0 }
            : byCard
              ? {
                  payNow: true,
                  ...(byCard.holderId
                    ? { holderId: byCard.holderId, amount: told.extras }
                    : { amount: told.alone ?? 0 }),
                }
              : { holderId: pay, amount: told.extras }),
        }),
      );
    } catch (error) {
      setDue(null);
      setBirth(null);
      setAdult(null);
      const signs = signingRefusal(error);
      setSign(signs);
      if (!signs) setProblem(noAnswer(error));
      return;
    }
    // Whatever the answer, a date of birth or a signature given a moment ago is behind them.
    setBirth(null);
    setSign(null);
    setAdult(null);
    if (outcome.kind === "due") {
      setDue(outcome.documents);
      return;
    }
    setDue(null);
    if (outcome.kind === "minor_payer") {
      setProblem(outcome.message);
      return;
    }
    const answer = outcome.value;
    if (answer.result === "booked") {
      onBooked(answer, child?.name ?? null);
      return;
    }
    if (answer.result === "pending") {
      setHeld({
        orderId: answer.orderId,
        minutes: minutesHeld(answer.expiresAt),
        start: byCard?.by ?? "page",
      });
      return;
    }
    const age = ageRefusal(answer);
    if (asksBirthDate(age)) {
      setBirth(age);
      return;
    }
    const who = adultAsk(answer);
    if (who) {
      setAdult(who);
      return;
    }
    setProblem(answer.message);
    if (answer.reason === "taken") {
      setStartsAt(null);
      setStep("pick");
      await times.refetch?.();
    } else await check.refetch?.();
  }

  return {
    step,
    everyone,
    child,
    people,
    most: room.most ?? 1,
    length,
    times,
    ...shown,
    chosen,
    check,
    told,
    ways,
    pay,
    /** The card they have here, for the ways to pay by card. */
    card: card?.offer?.card ?? null,
    /** Held while it is paid for by card: the app's own step, then `paid`, `payGone` or `payBack`. */
    held,
    paid() {
      setHeld(null);
      if (told) card?.onPaid(roomPaidWords({ ...told, room: room.name }, child?.name));
    },
    /** The time ran out, or it was given up: to the times as they are now. */
    payGone(words: string) {
      setHeld(null);
      setStartsAt(null);
      setStep("pick");
      setProblem(words);
      void times.refetch?.();
    },
    payBack() {
      setHeld(null);
      void check.refetch?.();
    },
    problem,
    /** What must be agreed to first (stage 44): the app's own step, then `confirm` again. */
    due,
    /** Whose date of birth it needs first (stage 144): asked in place, then `confirm` again. */
    birth,
    /** Who a parent or guardian signs for first (stage 163): in place, then `confirm` again. */
    sign,
    /** Which adult comes, or what must be ticked (stage 167): asked in place, then `confirm`. */
    adult,
    booking: book.isPending,
    /** What they need to bring, and how they have it (stage 179). */
    bring,
    /** Why the time picked cannot be booked, in the host's words. */
    refused: chosen && check.data?.result === "refused" ? check.data : null,
    who: (id: string | null) =>
      change(() => {
        setPersonId(id);
        setStartsAt(null);
        setComes({});
      }),
    howMany: (count: number) =>
      change(() => setPeople(Math.min(Math.max(count, 1), room.most ?? 1))),
    howLong: (id: string) =>
      change(() => {
        setLengthId(id);
        // The day stays; a time as long as another is a different time.
        setDate(shown.date);
      }),
    onDay: (next: string) =>
      change(() => {
        setDate(next);
        setStartsAt(null);
      }),
    at: (time: string) =>
      change(() => {
        setDate(shown.date);
        setStartsAt(time);
      }),
    toCheck: () => change(() => setStep("check")),
    payWith: setPayWith,
    confirm,
    notNow: () => {
      setDue(null);
      setBirth(null);
      setSign(null);
      setAdult(null);
    },
    back: () => change(() => setStep("pick")),
  };
}

export type RoomBooking = ReturnType<typeof useRoomBooking>;

// --- Cancelling or moving their own -------------------------------------------------------------------

type ChangeHooks = Pick<BookingsHooks, "useRoomTimes" | "useCancelRoom" | "useMoveRoom">;

/** Cancelling one of their own, asked about once, or moving it to another free time. */
export function useRoomChange(
  { useState }: { useState: UseState },
  bookings: ChangeHooks,
  one: MyRoom,
  on: { changed: (said: string) => void; stale: () => void },
) {
  const cancel = bookings.useCancelRoom();
  const move = bookings.useMoveRoom();
  const [asking, setAsking] = useState(false);
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [birth, setBirth] = useState<BirthDateAsked | null>(null);
  const times = bookings.useRoomTimes(
    moving && one.roomId ? { roomId: one.roomId, roomBookingId: one.id } : null,
  );
  const shown = daysOf(times.data, date);
  const others = shown.today.filter((x) => x.startsAt !== one.startsAt);
  const chosen = others.find((x) => x.startsAt === startsAt) ?? null;
  // What they still pay for on its own costs what the new time does; the rest is the plan's.
  const price = one.owes !== null && !one.included ? (chosen?.price ?? null) : null;

  return {
    asking,
    moving,
    problem,
    /** Whose place goes when it is cancelled or moved: "Tom's place goes too.", or nothing. */
    guests: guestsGoLine(one.guests),
    times,
    ...shown,
    today: others,
    chosen,
    /** Whose date of birth a move needs first: asked in place, then `moveIt` again. */
    birth,
    notNow: () => setBirth(null),
    /** What there is to pay at the time chosen, where it is not what it was. */
    newPrice: price !== null && price !== one.owes ? price : null,
    busy: cancel.isPending || move.isPending,
    ask() {
      setProblem(null);
      setAsking(true);
    },
    keep: () => setAsking(false),
    async cancelIt() {
      if (cancel.isPending) return;
      setProblem(null);
      try {
        const answer = await cancel.mutateAsync({ roomBookingId: one.id });
        setAsking(false);
        if (answer.result === "refused") {
          setProblem(answer.message);
          on.stale();
        } else {
          on.changed(t("gym.room.cancelled", { room: one.room ?? t("gym.room.room") }));
        }
      } catch (error) {
        setAsking(false);
        setProblem(noAnswer(error));
      }
    },
    startMove() {
      setAsking(false);
      setProblem(null);
      setDate(dateIn(one.startsAt, one.timeZone));
      setStartsAt(null);
      setMoving(true);
    },
    stopMove() {
      setProblem(null);
      setMoving(false);
    },
    onDay(next: string) {
      setProblem(null);
      setDate(next);
      setStartsAt(null);
    },
    at(time: string) {
      setProblem(null);
      setStartsAt(time);
    },
    async moveIt() {
      if (!chosen || move.isPending) return;
      setProblem(null);
      try {
        const answer = await move.mutateAsync({
          roomBookingId: one.id,
          startsAt: chosen.startsAt,
          ...(price !== null ? { amount: price } : {}),
        });
        // Whatever the answer, a date of birth given a moment ago is behind them.
        setBirth(null);
        if (answer.result === "refused") {
          const age = ageRefusal(answer);
          if (asksBirthDate(age)) {
            setBirth(age);
            return;
          }
          setProblem(answer.message);
          setStartsAt(null);
          if (answer.reason === "too_late" || answer.reason === "not_booked") {
            setMoving(false);
            on.stale();
          } else await times.refetch?.();
          return;
        }
        setMoving(false);
        on.changed(
          t("gym.oneToOne.movedTo", { time: dayAndTime(answer.startsAt, answer.timeZone) }),
        );
      } catch (error) {
        setBirth(null);
        setProblem(noAnswer(error));
      }
    },
  };
}

export type RoomChange = ReturnType<typeof useRoomChange>;

/** "3 places left" under a start time of a room shared by the place; nothing for one booked whole. */
export function placesLeft(time: Pick<RoomTime, "left">): string {
  return time.left === null ? "" : t("gym.room.placesLeft", { count: time.left });
}
