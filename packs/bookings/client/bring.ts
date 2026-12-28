// What to bring, in a client app (stage 179, ADR 2390): what somebody is asked about each thing a
// booking needs, what they pick, and what it comes to. The web's and the phone's pages run it, each
// with its own React. Every price is the host's: one is shown and added up here, never worked out,
// and the host prices what is sent again.
import { currencyDigits, formatMajor, formatMinor } from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import {
  type GearWay,
  gearWaysWords,
  inSentence,
  type KnowLine,
  knowLineWords,
  listWords,
} from "@composable-os/sdk/bring-words";
import type { bringSetup, whatToBring } from "../bring.ts";
import { t } from "../messages/en.ts";
import type { BookingsHooks } from "./index.ts";

export type WhatToBring = z.output<typeof whatToBring.output>;
export type BringSetup = z.output<typeof bringSetup.output>;
type Gear = WhatToBring["gear"][number];

export type { GearWay, KnowLine };
export { knowLineWords };

/** What is asked about: something to book, or a booking there is. */
export type BringOf = z.input<typeof whatToBring.input>;

/** What was picked, by the thing's id. */
type Picks = Readonly<Record<string, GearWay>>;

/** One way of having a thing, as a page offers it. */
export interface BringChoice {
  way: GearWay;
  label: string;
  /** "$3.00"; null for their own, and for going without. */
  price: string | null;
  /** "Free with your plan". */
  note: string | null;
  on: boolean;
}

/** One thing asked about, as a page draws it. */
export interface BringAsk {
  id: string;
  name: string;
  /** "Got grip socks?" */
  heading: string;
  /** "Same as last time", "Nice to have", or nothing. */
  note: string | null;
  choices: BringChoice[];
  /** "Choose an option.", once a press to book found it not said. */
  problem: string | null;
  /** Counts the presses that stopped at this one, for a page to go to it; 0 for none. */
  goTo: number;
}

const many = (name: string) => /s$/i.test(name.trim()) && !/ss$/i.test(name.trim());

/** "Got grip socks?", "Got your towel?"; answered for somebody else, "Has Leo got grip socks?" */
export const gotIt = (name: string, who: string | null = null) =>
  who
    ? t(many(name) ? "gym.bring.gotFor" : "gym.bring.gotTheir", { who, name: inSentence(name) })
    : t(many(name) ? "gym.bring.got" : "gym.bring.gotYour", { name: inSentence(name) });

/** A price of gear, in the currency's major unit as the host gives it: "$3.00". */
export const gearPrice = (amount: number, currency: string | null) =>
  formatMajor(amount, currency) || String(amount);

const pickedOf = (gear: Gear, picks: Picks): GearWay | null => {
  const way = picks[gear.id] ?? gear.said ?? gear.start;
  return way && gear.ways.some((w) => w.way === way) ? way : null;
};

function askOf(
  gear: Gear,
  picks: Picks,
  currency: string | null,
  booked: boolean,
  who: string | null,
): Omit<BringAsk, "problem" | "goTo"> {
  const picked = booked ? (picks[gear.id] ?? gear.said) : pickedOf(gear, picks);
  const same = !booked && gear.last && picked === gear.start;
  const labels: Record<GearWay, string> = {
    own: who
      ? t(many(gear.name) ? "gym.bring.ownFor" : "gym.bring.ownTheir", { who })
      : t(many(gear.name) ? "gym.bring.own" : "gym.bring.ownOne"),
    borrow: t("gym.bring.borrow"),
    buy: t("gym.bring.buy"),
    none: who ? t("gym.bring.noneFor", { who }) : t("gym.bring.none"),
  };
  return {
    id: gear.id,
    name: gear.name,
    heading: gotIt(gear.name, who),
    note:
      [
        same ? t("gym.bring.last") : gear.must ? null : t("gym.bring.niceToHave"),
        // Somebody else has the last one, so it isn't among the ways offered.
        gear.gone?.includes("borrow") ? t("gym.bring.noneToBorrow") : null,
        gear.gone?.includes("buy") ? t("gym.bring.soldOut") : null,
      ]
        .filter(Boolean)
        .join(". ") || null,
    choices: gear.ways.map((w) => ({
      way: w.way,
      label: labels[w.way],
      price: w.way === "borrow" || w.way === "buy" ? gearPrice(w.price, currency) : null,
      note: w.free ? t("gym.bring.freeWithPlan") : null,
      on: w.way === picked,
    })),
  };
}

/** The parts of React it runs on. */
export interface ReactState {
  useState<T>(initial: T): [T, (next: T) => void];
}

export interface Bring {
  data: WhatToBring | undefined;
  asks: BringAsk[];
  /** "Bring water", "Arrive 10 minutes early". */
  know: string[];
  rules: { id: string; rule: string; more: string | null }[];
  /** Nothing to show at all. */
  empty: boolean;
  /** Null: it can no longer be changed here. */
  pick: ((id: string, way: GearWay) => void) | null;
  /** What to send with the booking; empty when there is nothing to say. */
  gear: { gear?: { item: string; way: GearWay }[] };
  /** What it adds to pay; 0 for nothing. */
  due: number;
  /** "Book · $3.00": a button's words with what the gear adds to it. */
  withPrice: (label: string) => string;
  /** What the card pays for it and the gear on it: the offer's price, in cents, with what is picked. */
  byCard: (price: number, currency: string) => string;
  /** "$3.00 to pay at the desk." */
  line: string | null;
  /** Booked on several dates: "$3.00 to pay at the desk each time, for what you borrow." */
  eachTime: string | null;
  /** The same where the booking is paid for now: "$3.00 is added to your payment." */
  added: string | null;
  /** What could not be changed, in the host's words. */
  problem: string | null;
  /** Pressed to book: false while a must-have is not said, and the page then shows which. */
  ready: () => boolean;
  /** What stopped that press: "Choose an option for grip socks first." */
  missing: string | null;
}

/** What to bring to something, and what is picked. `of` null: nothing is open. */
export function useBring(
  { useState }: ReactState,
  bookings: Pick<BookingsHooks, "useWhatToBring" | "useChangeGear">,
  of: BringOf | null,
  /**
   * `who`: the name of the person it is for, when somebody else answers for them. `later`: they do
   * not have what it needs first, so nothing is chosen or paid for yet; what is good to know stays.
   */
  {
    locked = false,
    who = null,
    later = false,
  }: { locked?: boolean; who?: string | null; later?: boolean } = {},
): Bring {
  const read = bookings.useWhatToBring(of);
  const change = bookings.useChangeGear();
  const key = JSON.stringify(of);
  const [picked, setPicked] = useState<{ key: string; picks: Picks }>({ key, picks: {} });
  const [problem, setProblem] = useState<{ key: string; words: string } | null>(null);
  const [stopped, setStopped] = useState<{ key: string; presses: number }>({ key, presses: 0 });
  const presses = stopped.key === key ? stopped.presses : 0;
  const picks = picked.key === key ? picked.picks : {};
  const booking = of?.bookingId
    ? { bookingId: of.bookingId }
    : of?.appointmentId
      ? { appointmentId: of.appointmentId }
      : of?.roomBookingId
        ? { roomBookingId: of.roomBookingId }
        : null;
  const booked = booking !== null;
  const data = of ? read.data : undefined;
  const gear = later ? [] : (data?.gear ?? []);
  const wayOf = (one: Gear) => (booked ? (picks[one.id] ?? one.said) : pickedOf(one, picks));
  const said = gear.flatMap((one) => {
    const way = wayOf(one);
    return way ? [{ item: one.id, way }] : [];
  });
  const due = gear.reduce(
    (sum, one) => sum + (one.ways.find((w) => w.way === wayOf(one))?.price ?? 0),
    0,
  );
  // What is bought is bought with the first; what is borrowed is paid for each time.
  const each = gear.reduce(
    (sum, one) =>
      wayOf(one) === "borrow" ? sum + (one.ways.find((w) => w.way === "borrow")?.price ?? 0) : sum,
    0,
  );
  const price = gearPrice(due, data?.currency ?? null);
  const open = gear.filter((one) => one.must && !wayOf(one));

  async function save(id: string, way: GearWay) {
    if (!booking || change.isPending) return;
    const before = picks;
    setProblem(null);
    setPicked({ key, picks: { ...picks, [id]: way } });
    const next = gear.flatMap((one) => {
      const now = one.id === id ? way : wayOf(one);
      return now ? [{ item: one.id, way: now }] : [];
    });
    try {
      const answer = await change.mutateAsync({
        ...booking,
        gear: next,
      });
      if (answer.result === "refused") {
        setPicked({ key, picks: before });
        setProblem({ key, words: answer.message });
      } else await read.refetch?.();
    } catch {
      setPicked({ key, picks: before });
      setProblem({ key, words: t("gym.bring.notSaved") });
    }
  }

  const closed = locked || data?.paid != null;
  return {
    data,
    asks: gear.map((one) => ({
      ...askOf(one, picks, data?.currency ?? null, booked, who),
      problem: presses && open.includes(one) ? t("gym.bring.choose") : null,
      goTo: one === open[0] ? presses : 0,
    })),
    know: data?.know ?? [],
    rules: data?.rules ?? [],
    empty: !gear.length && !data?.know.length && !data?.rules.length,
    pick: closed
      ? null
      : booked
        ? (id, way) => void save(id, way)
        : (id, way) => setPicked({ key, picks: { ...picks, [id]: way } }),
    gear: said.length ? { gear: said } : {},
    due,
    withPrice: (label) => (due > 0 ? t("gym.bring.withPrice", { label, price }) : label),
    byCard: (cents, currency) =>
      formatMinor(cents + Math.round(due * 10 ** currencyDigits(currency)), currency),
    line:
      due <= 0
        ? null
        : data?.paid
          ? t("gym.bring.paid", { price })
          : t("gym.bring.atDesk", { price }),
    eachTime:
      each > 0 ? t("gym.bring.eachTime", { price: gearPrice(each, data?.currency ?? null) }) : null,
    added: due > 0 ? t("gym.bring.added", { price }) : null,
    problem: problem?.key === key ? problem.words : null,
    ready: () => {
      if (!open.length) return true;
      setStopped({ key, presses: presses + 1 });
      return false;
    },
    missing:
      presses && open.length
        ? t("gym.bring.chooseFirst", {
            names: listWords(open.map((one) => inSentence(one.name))),
          })
        : null,
  };
}

type ListedGear = { name: string; way: GearWay | null };

/** One person's gear as a class list says it: "Grip socks to borrow". Their own is not said. */
export function gearToHandOver(gear: readonly ListedGear[]): string[] {
  return gear.flatMap(({ name, way }) =>
    way === "borrow"
      ? [t("gym.bring.toBorrow", { name })]
      : way === "buy"
        ? [t("gym.bring.toBuy", { name })]
        : way === null
          ? [t("gym.bring.notSaid", { name })]
          : [],
  );
}

/** What the set-up says of a thing: "Must have · bring your own, borrow for $3.00 or buy for $15.00". */
export function gearInWords(
  gear: BringSetup["gear"][number],
  setup: Pick<BringSetup, "products">,
  currency: string | null,
): string {
  const sold = setup.products?.find((p) => p.id === gear.buyId);
  const ways: { way: GearWay; price: number }[] = [{ way: "own", price: 0 }];
  if (gear.borrow) ways.push({ way: "borrow", price: gear.borrowPrice ?? 0 });
  if (sold?.price != null) ways.push({ way: "buy", price: sold.price });
  return [
    t(gear.must ? "gym.bring.mustHave" : "gym.bring.niceToHave"),
    gearWaysWords(ways, (amount) => gearPrice(amount, currency)),
  ].join(" · ");
}
