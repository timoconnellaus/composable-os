// Booking an event by name (stage 183), for the app's event page and the website's: what the page
// says of prices, limits and giving a place up, and what was chosen on it. It holds no rule: what a
// place costs, who may have one, the limits and what comes back are the host's answers, asked again
// when the button is pressed. The limits are counted here only to say them before that.
import {
  addDays,
  ageRefusal,
  currencyDigits,
  dateIn,
  formatClock,
  formatDay,
  formatMajor,
  joinName,
  type OrderPlaceFor,
  plural,
  purchaseErrorWords,
  sameWallClock,
  viewerTimeZone,
  whoRefusal,
} from "@composable-os/client";
import { t } from "../messages/en.ts";
import type { EventOnSale, TicketingHooks, TicketTypeOnSale, UseState } from "./index.ts";
import { eventCurrency, minorFromInput } from "./index.ts";

/** Somebody the buyer may book for, besides their guests. */
export interface Family {
  self: { personId: string; name: string };
  children: { personId: string; name: string }[];
}

/** `me.family`'s answer, as the page asks of it. */
export const familyOf = (
  answer:
    | {
        self: { personId: string; name: string };
        dependants: readonly { personId: string; name: string }[];
      }
    | undefined,
): Family | null => (answer ? { self: answer.self, children: [...answer.dependants] } : null);

/** One of a place the buyer booked, as `order.people` answers it. */
export interface Coming {
  id: string;
  orderId: string;
  kind: "self" | "child" | "guest";
  personId: string | null;
  name: string | null;
  state: "held" | "going";
  record: { object: string; id: string } | null;
  link: "none" | "to_share" | "emailed" | "signed";
}

// --- When, and what it costs ----------------------------------------------------------------------

/** "$15", "$4.50" or "Free", from the minor unit. */
export function costs(minor: number, currency: string | null): string {
  if (minor === 0) return t("event.free");
  const major = minor / 10 ** currencyDigits(currency);
  return formatMajor(major, currency, Number.isInteger(major) ? { digits: 0 } : {});
}

/** "$15" for 15, as a ticket type holds its amounts. */
export const costsMajor = (amount: number, currency: string | null): string =>
  costs(minorOf(amount, currency) ?? 0, currency);

/** The same amount with its cents, where it is money somebody gets back: "$40.00". */
const inFull = (minor: number, currency: string | null): string =>
  formatMajor(minor / 10 ** currencyDigits(currency), currency);

const day = (iso: string, zone: string) => formatDay(iso, { zone, weekday: "short", year: false });

/** "Fri 12 Feb, 6:00 pm", in the event's own zone. */
export function shortMoment(iso: string | null, zone: string | null): string {
  if (!iso) return "";
  const at = zone ?? viewerTimeZone();
  return `${day(iso, at)}, ${formatClock(iso, at)}`;
}

/**
 * "Fri 12 Feb, 6:00 to 9:00 pm", or with both days when it ends on another. In the event's own
 * zone (ADR 0460), which is named when it is not the reader's.
 */
export function eventSpan(
  event: { startsAt: string | null; endsAt: string | null; timeZone: string | null },
  viewer = viewerTimeZone(),
): string {
  const { startsAt, endsAt } = event;
  if (!startsAt) return "";
  const zone = event.timeZone ?? viewer;
  const start = formatClock(startsAt, zone);
  let text = `${day(startsAt, zone)}, ${start}`;
  if (endsAt) {
    const end = formatClock(endsAt, zone);
    // A night that runs past midnight is still that night's: only a later day is written.
    const late = dateIn(endsAt, zone);
    const first = dateIn(startsAt, zone);
    const sameNight = late === addDays(first, 1) && Number(wallHour(end)) < 6;
    if (late === first || sameNight) {
      const half = end.slice(-3);
      text = `${day(startsAt, zone)}, ${start.endsWith(half) && !sameNight ? start.slice(0, -3) : start} to ${end}`;
    } else text += ` to ${day(endsAt, zone)}, ${end}`;
  }
  if (zone === viewer || sameWallClock(startsAt, zone, viewer)) return text;
  return `${text} (${zone.split("/").pop()?.replace(/_/g, " ") ?? zone} time)`;
}

/** The hour of "1:30 am" on a 24 hour clock. */
function wallHour(clock: string): number {
  const hour = Number.parseInt(clock, 10) % 12;
  return clock.endsWith("pm") ? hour + 12 : hour;
}

const minorOf = (major: number | null, currency: string | null): number | null =>
  major === null ? null : Math.round(major * 10 ** currencyDigits(currency));

/** "Free for members", "$190 for members"; null when everybody pays the same. */
export function memberLine(type: TicketTypeOnSale): string | null {
  if (type.members === null) return null;
  if (type.members === 0) return t(type.somePlans ? "event.freeForSome" : "event.freeForMembers");
  return t(type.somePlans ? "event.memberPriceSome" : "event.memberPrice", {
    price: costs(type.members, type.currency),
  });
}

/** What a ticket costs, on one line: "$330 · $190 for members". */
export function priceLine(type: TicketTypeOnSale): string {
  const all = minorOf(type.price, type.currency);
  if (type.payWhat) return [t("event.payWhat"), memberLine(type) ?? ""].filter(Boolean).join(" · ");
  return [all === null ? "" : costs(all, type.currency), memberLine(type) ?? ""]
    .filter(Boolean)
    .join(" · ");
}

/**
 * What one place costs somebody, beside their name: `theirs` is the host's price for them, in the
 * minor unit; null: a guest's, which is everybody's. Where the buyer says what they pay, that is
 * said, except to somebody with a price of their own.
 */
export function placeCosts(type: TicketTypeOnSale, theirs: number | null): string {
  const all = minorOf(type.price, type.currency);
  const price = theirs ?? all;
  if (type.payWhat && (theirs === null || theirs === all)) return t("event.payWhat");
  return price === null ? "" : costs(price, type.currency);
}

// --- Whether it can be booked now -----------------------------------------------------------------

/** Why a ticket can't be booked now; null: it can. */
export type NotNow = "sold_out" | "not_yet" | "over" | null;

export function notNow(event: EventOnSale, type: TicketTypeOnSale): NotNow {
  if (type.over) return "over";
  if (type.opensAt) return "not_yet";
  return event.availability.status === "sold_out" || type.availability.status === "sold_out"
    ? "sold_out"
    : null;
}

export function notNowWords(event: EventOnSale, type: TicketTypeOnSale): string | null {
  switch (notNow(event, type)) {
    case "over":
      return t("event.over");
    case "not_yet":
      return t("event.opens", { when: shortMoment(type.opensAt, event.timeZone) });
    case "sold_out":
      return t("event.soldOut");
    default:
      return null;
  }
}

// --- What giving a place up gives back ------------------------------------------------------------

/** The steps as rows, before anybody pays: "Until Fri 5 Feb, 6:00 pm", "Your money back". */
export function stepRows(
  type: Pick<TicketTypeOnSale, "pullOut">,
  zone: string | null,
  now = new Date().toISOString(),
): { when: string; what: string }[] {
  const steps = (type.pullOut ?? []).filter((step) => step.until > now);
  return steps.map((step, i) => ({
    when:
      i > 0 && i === steps.length - 1 && step.gives === "nothing"
        ? t("event.stepAfter")
        : t("event.stepUntil", { when: shortMoment(step.until, zone) }),
    what:
      step.gives === "nothing"
        ? t("event.stepNothing")
        : capital(
            step.part === 100
              ? t(step.gives === "money" ? "event.stepMoney" : "event.stepCredit")
              : t(step.gives === "money" ? "event.stepMoneyPart" : "event.stepCreditPart", {
                  part: step.part,
                }),
          ),
  }));
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** One place's answer from `order.pullOutQuote`. */
export interface PlaceQuote {
  currency: string;
  paid: number;
  gives: "money" | "credit" | "nothing" | null;
  amount: number;
  startsAt: string | null;
  reason: "used" | "started" | "staff" | "deposit" | null;
}

/** "5 days", "20 hours", "less than an hour": how long before it starts. */
export function howLongBefore(startsAt: string, now = Date.now()): string {
  const hours = Math.floor((Date.parse(startsAt) - now) / 3_600_000);
  if (hours >= 48) return plural(Math.floor(hours / 24), "day");
  return hours >= 1 ? plural(hours, "hour") : "less than an hour";
}

const sumOf = (quotes: readonly PlaceQuote[], gives: PlaceQuote["gives"]) =>
  quotes.reduce((sum, quote) => sum + (quote.gives === gives ? quote.amount : 0), 0);

/** What pulling these places out gives back, said before it is done. */
export function wouldGet(quotes: readonly PlaceQuote[], now = Date.now()): string {
  const first = quotes[0];
  if (!first) return "";
  const stuck = quotes.find((quote) => quote.gives === null);
  if (stuck) {
    return t(
      stuck.reason === "deposit"
        ? "event.pullOutDeposit"
        : stuck.reason === "started"
          ? "event.pullOutStarted"
          : "event.pullOutStaff",
    );
  }
  if (quotes.every((quote) => quote.paid === 0)) return t("event.youdGetFree");
  const before = first.startsAt ? howLongBefore(first.startsAt, now) : "";
  const money = sumOf(quotes, "money");
  const credit = sumOf(quotes, "credit");
  const said = [
    money ? t("event.youdGetMoney", { before, price: inFull(money, first.currency) }) : "",
    credit ? t("event.youdGetCredit", { before, price: inFull(credit, first.currency) }) : "",
  ].filter(Boolean);
  return said.length ? said.join(" ") : t("event.youdGetNothing", { before });
}

/** What was given back, once it is done. */
export function gotBack(quotes: readonly PlaceQuote[]): string {
  const currency = quotes[0]?.currency ?? null;
  const money = sumOf(quotes, "money");
  const credit = sumOf(quotes, "credit");
  if (credit) return t("event.pulledOutCredit", { price: inFull(credit, currency) });
  return money
    ? t("event.pulledOutMoney", { price: inFull(money, currency) })
    : t("event.pulledOut");
}

/** What a place needs for it to be given up: which ticket it is, and whose. */
export type PullingOut = Pick<Coming, "id" | "kind" | "name" | "record">;

/**
 * Giving places up (ADR 2434): who can't come, what the host says it gives back now, and the press
 * that does it. `begin` asks the host, each time the question is opened. The press is held to what
 * was shown: if the step changed meanwhile the host refuses, and the new answer is shown.
 */
export function usePullingOut<P extends PullingOut>(
  { useState }: { useState: UseState },
  ticketing: Pick<TicketingHooks, "usePullOut">,
  places: readonly P[],
  /** Some or all were given up, in words. `all`: nobody is left. */
  onDone: (words: string, all: boolean) => void,
) {
  const { quote, pullOut } = ticketing.usePullOut();
  const [quotes, setQuotes] = useState<{ place: P; quote: PlaceQuote }[] | null>(null);
  const [staying, setStaying] = useState<readonly string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The answer to an older question is dropped.
  const [asked] = useState({ last: 0 });

  async function ask() {
    const mine = ++asked.last;
    setQuotes(null);
    try {
      const all = await Promise.all(
        places.flatMap((place) =>
          place.record ? [quote(place.record.id).then((q) => ({ place, quote: q }))] : [],
        ),
      );
      if (mine === asked.last) setQuotes(all.filter((one) => one.quote.reason !== "used"));
    } catch {
      if (mine === asked.last) setProblem(t("event.notLoaded"));
    }
  }
  const going = (quotes ?? []).filter((one) => !staying.includes(one.place.id));

  async function go() {
    setBusy(true);
    setProblem(null);
    const done: PlaceQuote[] = [];
    // The children's first: the host keeps an adult's place while a young child still has theirs.
    const inTurn = [
      ...going.filter((one) => one.place.kind === "child"),
      ...going.filter((one) => one.place.kind !== "child"),
    ];
    try {
      for (const one of inTurn) {
        await pullOut(one.place.record?.id ?? "", one.quote);
        done.push(one.quote);
      }
      onDone(gotBack(done), going.length === quotes?.length);
    } catch (error) {
      if (done.length) {
        onDone(`${gotBack(done)} ${t("event.partly")}`, false);
        return;
      }
      setProblem(saidByHost(error) ?? t("event.pullOutProblem"));
      void ask();
    } finally {
      setBusy(false);
    }
  }

  return {
    begin() {
      setStaying([]);
      setProblem(null);
      void ask();
    },
    /** The places that can be asked about; null while the host is asked. */
    places: quotes?.map((one) => one.place) ?? null,
    /** What it gives back, in words; null while the host is asked. */
    words: quotes ? wouldGet(going.map((one) => one.quote)) : null,
    /** Whether there is anything to press. */
    may: going.length > 0 && going.every((one) => one.quote.gives !== null),
    leaves: (id: string) => !staying.includes(id),
    setLeaves: (id: string, on: boolean) =>
      setStaying((now) => (on ? now.filter((one) => one !== id) : [...now, id])),
    problem,
    busy,
    go,
  };
}

/** The host's own sentence, for a rule it names. */
const saidByHost = (error: unknown): string | null => {
  const said = error as { message?: unknown; details?: { rule?: unknown } } | null;
  return typeof said?.message === "string" && said.details?.rule ? said.message : null;
};

// --- What is chosen on the page -------------------------------------------------------------------

export interface GuestDraft {
  firstName: string;
  lastName: string;
  email: string;
}

/** How an event's page is filled in. */
export interface Choice {
  /** The ticket type; null: the first one there is. */
  type: string | null;
  me: boolean;
  children: readonly string[];
  guests: readonly GuestDraft[];
  /** As typed. */
  amount: string;
  gift: string;
}

export const NOTHING_CHOSEN: Choice = {
  type: null,
  me: true,
  children: [],
  guests: [],
  amount: "",
  gift: "",
};

/** The limit one more guest, or one more person, would pass; null when there is room. */
export function pastLimit(
  most: EventOnSale["most"],
  coming: { all: number; guests: number },
  adding: "guest" | "family",
): { limit: "guests" | "booking"; most: number } | null {
  if (adding === "guest" && most.guests !== null && coming.guests >= most.guests) {
    return { limit: "guests", most: most.guests };
  }
  return most.booking !== null && coming.all >= most.booking
    ? { limit: "booking", most: most.booking }
    : null;
}

export const limitWords = (past: { limit: "guests" | "booking"; most: number }): string =>
  past.limit === "guests"
    ? past.most === 0
      ? t("event.noGuests")
      : t("event.moreThanGuests", { count: past.most })
    : t("event.moreThan", { count: past.most });

/** The people a line books, from what was chosen. */
export function placesOf(choice: Choice): OrderPlaceFor[] {
  return [
    ...(choice.me ? [{}] : []),
    ...choice.children.map((personId) => ({ personId })),
    ...choice.guests.map(({ firstName, lastName, email }) => ({
      name: joinName(firstName, lastName),
      ...(email.trim() ? { email: email.trim() } : {}),
    })),
  ];
}

/**
 * Whether the page asks what they'd like to pay. Somebody whose own place is free is asked only for
 * the others'.
 */
export const asksAmount = (
  type: TicketTypeOnSale,
  { count, choice }: Pick<EventChoice, "count" | "choice">,
): boolean => type.payWhat !== null && !(type.yours === 0 && count === 1 && choice.me);

/** What stops the button, said when it is pressed; null: nothing. */
function missing(
  choice: Choice,
  type: TicketTypeOnSale,
  amount: number | null,
  gift: number | null,
): string | null {
  if (!placesOf(choice).length) return t("event.nobody");
  if (choice.guests.some((guest) => !guest.firstName.trim() || !guest.lastName.trim()))
    return t("event.nameGuests");
  if (type.payWhat) {
    const least = minorOf(type.payWhat.least, type.currency) ?? 0;
    if (choice.amount.trim() && amount === null) return t("event.giftNotAmount");
    if (amount !== null && amount < least) {
      return t("event.least", { price: costs(least, type.currency) });
    }
  }
  return choice.gift.trim() && gift === null ? t("event.giftNotAmount") : null;
}

/** An amount typed, with "0" for nothing where that may be paid. */
const typed = (text: string, currency: string | null): number | null =>
  /^0+([.,]0*)?$/.test(text.trim()) ? 0 : minorFromInput(text, currency);

/** Why the host would not book it, in words for the page. */
export function bookingProblem(error: unknown): string {
  return (
    ageRefusal(error)?.message ??
    whoRefusal(error)?.message ??
    purchaseErrorWords(error) ??
    // The host's own sentence, for a rule it names: a limit, a sale that closed, a full event.
    saidByHost(error) ??
    t("event.problem")
  );
}

/**
 * What is chosen on an event's page: who is coming, the ticket, the amount and the gift, with the
 * host's price of it. `already`: the places this buyer has at the event, which the limits count.
 */
export function useEventChoice(
  { useState }: { useState: UseState },
  ticketing: Pick<TicketingHooks, "usePlacesQuote">,
  event: EventOnSale,
  already: readonly Coming[] = [],
  /** The child the page was opened for, chosen in place of whoever books. */
  opensFor: string | null = null,
) {
  const has = new Set(already.flatMap((one) => (one.kind === "guest" ? [] : (one.personId ?? []))));
  const meAlready = already.some((one) => one.kind === "self");
  const [choice, setChoice] = useState<Choice>(
    opensFor === null
      ? { ...NOTHING_CHOSEN, me: !meAlready }
      : { ...NOTHING_CHOSEN, me: false, children: has.has(opensFor) ? [] : [opensFor] },
  );
  const [past, setPast] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const type =
    event.ticketTypes.find((one) => one.id === choice.type) ??
    event.ticketTypes.find((one) => notNow(event, one) === null) ??
    event.ticketTypes[0];
  const currency = eventCurrency(event);
  const people = placesOf(choice);
  const count = {
    all: people.length + already.length,
    guests: choice.guests.length + already.filter((one) => one.kind === "guest").length,
  };
  const amount = type?.payWhat ? typed(choice.amount, currency) : null;
  const gift = event.cause ? typed(choice.gift, currency) : null;
  const least = minorOf(type?.payWhat?.least ?? null, currency) ?? 0;
  const line = type
    ? {
        object: "ticketing.tickettype",
        id: type.id,
        // A guest not named yet is priced as one: the name is asked for when the button is pressed.
        people: people.map((one, i) => (one.name === "" ? { name: `Guest ${i + 1}` } : one)),
        ...(amount !== null && amount >= least ? { amount } : {}),
        ...(gift ? { gift } : {}),
      }
    : null;
  const open = type ? notNow(event, type) === null : false;
  // An address half typed is no address yet: the price does not turn on it.
  const priced = line && {
    ...line,
    people: line.people.map(({ email: _email, ...one }) => one),
  };
  const quote = ticketing.usePlacesQuote(open && people.length ? priced : null);

  const change = (next: Partial<Choice>) => {
    setSaid(null);
    setChoice((before) => ({ ...before, ...next }));
  };
  const add = (adding: "guest" | "family", next: Partial<Choice>) => {
    const over = pastLimit(event.most, count, adding);
    setPast(over ? limitWords(over) : null);
    if (!over) change(next);
  };
  const less = (next: Partial<Choice>) => {
    setPast(null);
    change(next);
  };
  return {
    choice,
    type,
    line,
    count: people.length,
    /** The host's price of it, in the minor unit; null while it is asked. */
    total: quote.data?.total ?? null,
    currency,
    /** Whether somebody has a place already: their row says so and has no stepper. */
    has: (who: "me" | { personId: string }) => (who === "me" ? meAlready : has.has(who.personId)),
    /** The words for the limit just met, shown with a way to message the business. */
    past,
    /** What was missing at the last press. */
    said,
    pick: (id: string) => change({ type: id }),
    setMe: (on: boolean) => (on ? add("family", { me: true }) : less({ me: false })),
    setChild: (personId: string, on: boolean) => {
      const others = choice.children.filter((id) => id !== personId);
      if (on) add("family", { children: [...others, personId] });
      else less({ children: others });
    },
    setGuests: (n: number) => {
      if (n > choice.guests.length) {
        add("guest", { guests: [...choice.guests, { firstName: "", lastName: "", email: "" }] });
      } else less({ guests: choice.guests.slice(0, n) });
    },
    removeGuest: (i: number) => less({ guests: choice.guests.filter((_, j) => j !== i) }),
    setGuest: (i: number, next: Partial<GuestDraft>) =>
      change({ guests: choice.guests.map((one, j) => (j === i ? { ...one, ...next } : one)) }),
    setAmount: (text: string) => change({ amount: text }),
    setGift: (text: string) => change({ gift: text }),
    /** The line to start the order with, or null once it has said what is missing. */
    ready() {
      const wants = type ? missing(choice, type, amount, gift) : t("event.nobody");
      setSaid(wants);
      return wants ? null : line;
    },
  };
}

export type EventChoice = ReturnType<typeof useEventChoice>;

/** "Book 4 · $15", "Book 3" when it is free or its price is still asked. */
export const bookWords = (choice: Pick<EventChoice, "count" | "total" | "currency">): string =>
  choice.total
    ? t("event.bookPrice", { count: choice.count, price: costs(choice.total, choice.currency) })
    : t("event.book", { count: choice.count });

/** A place's name as its row says it: "Me", "Leo", "Sam", "A guest". */
export const comingName = (one: Pick<Coming, "kind" | "name">): string =>
  one.kind === "self"
    ? t("event.me")
    : one.kind === "child"
      ? (one.name?.split(" ")[0] ?? "")
      : (one.name ?? t("event.guests"));
