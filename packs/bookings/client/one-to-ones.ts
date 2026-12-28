// One to ones (stage 152) for a screen: the words that say one, and the two runs of steps a member
// goes through (booking one, and cancelling or moving their own), which the phone and the website
// share. As the rest of this entry it holds no rule: what is offered, when, what pays, what it
// costs and until when it is free are the host's answers, shown as they come.
import {
  type AgeRefusal,
  type AgreementsOutcome,
  ageRefusal,
  asksBirthDate,
  formatClock,
  formatDay,
  formatMajor,
  joinName,
  minutesHeld,
  purchaseErrorWords,
  type RefusedDocument,
  type SavedCard,
  type SigningRefusal,
  savedCardWords,
  signingRefusal,
  withAgreements,
} from "@composable-os/client";
import { t } from "../messages/en.ts";
import { useBring } from "./bring.ts";
import type { BookingsHooks, BookingsOperations } from "./index.ts";
import { cancelByLabel, classTime, dayHeading, nearDay } from "./index.ts";

type Out<N extends keyof BookingsOperations> = BookingsOperations[N]["output"];
type In<N extends keyof BookingsOperations> = BookingsOperations[N]["input"];

export type OneToOneService = Out<"x.bookings.oneToOnes">["services"][number];
export type OneToOneLength = OneToOneService["lengths"][number];
export type OneToOneTimes = Out<"x.bookings.oneToOneTimes">;
export type OneToOneStaff = OneToOneTimes["staffMembers"][number];
export type OneToOneTime = OneToOneTimes["days"][number]["times"][number];
export type OneToOneCheck = Extract<Out<"x.bookings.oneToOneCheck">, { result: "check" }>;
export type MyOneToOne = Out<"x.bookings.myOneToOnes">["oneToOnes"][number];
export type CoachSession = Out<"x.bookings.coachOneToOnes">["sessions"][number];
export type CoachSessionPage = Extract<Out<"x.bookings.coachOneToOne">, { result: "found" }>;
export type OneToOneSetup = Out<"x.bookings.oneToOneSetup">;
export type OneToOneSetupService = OneToOneSetup["services"][number];
export type OneToOneSave = In<"x.bookings.oneToOneSave">;

// --- Words -----------------------------------------------------------------------------------------

/** "$50", "$47.50": a price as a tile says it, without cents it does not have. */
export function shortPrice(amount: number | null, currency: string | null | undefined): string {
  return formatMajor(amount, currency, Number.isInteger(amount) ? { digits: 0 } : {});
}

/** "30, 45 or 60 min · from $50": the lengths of one, and what the cheapest costs on its own. */
export function lengthsAndPrice(
  service: Pick<OneToOneService, "video"> & {
    lengths: readonly Pick<OneToOneService["lengths"][number], "minutes" | "price">[];
  },
  currency: string | null,
): string {
  const minutes = service.lengths.map((l) => String(l.minutes));
  const last = minutes.pop();
  const long = minutes.length ? `${minutes.join(", ")} or ${last} min` : `${last} min`;
  const prices = service.lengths.flatMap((l) => (l.price === null ? [] : [l.price]));
  const least = prices.length ? shortPrice(Math.min(...prices), currency) : "";
  const price =
    least && new Set(prices).size > 1 ? t("gym.oneToOne.from", { price: least }) : least;
  return [long, price, service.video ? t("gym.oneToOne.byVideo") : ""].filter(Boolean).join(" · ");
}

/** "Your coach · $10 more", "You pay them directly": what is said beside somebody who gives one. */
export function staffLabel(
  who: Pick<OneToOneStaff, "extra" | "direct" | "yours">,
  currency: string | null | undefined,
): string {
  return [
    who.yours ? t("gym.oneToOne.yourCoach") : "",
    extraLabel(who.extra, currency),
    who.direct ? t("gym.oneToOne.payDirect") : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "$70", or for two people together "$90". Empty where it is not sold on its own. */
export function lengthPrice(
  length: OneToOneLength,
  two: boolean,
  currency: string | null | undefined,
): string {
  const price = two ? (length.each === null ? null : length.each * 2) : length.price;
  return price === null ? "" : shortPrice(price, currency);
}

/** "Pay at the gym", or who is paid when it is not the gym: "Pay Omar directly". */
export const payThereLabel = (staff: Pick<OneToOneStaff, "name" | "direct"> | null): string =>
  staff?.direct
    ? t("gym.oneToOne.payDirectly", { name: firstOf(staff.name) })
    : t("gym.oneToOne.payThere");

const firstOf = (name: string | null | undefined): string =>
  name?.trim().split(/\s+/)[0] || t("gym.oneToOne.them");

/** "$10 more": what one costs with this person over the others; empty for nothing more. */
export function extraLabel(extra: number, currency: string | null | undefined): string {
  return extra > 0 ? t("gym.oneToOne.more", { price: shortPrice(extra, currency) }) : "";
}

/** "6 left, 5 after this": what a pass has, and will have. "No limit" for a plan without one. */
export function leftAfter(holder: { left: number | null; after: number | null }): string {
  if (holder.left === null) return t("gym.oneToOne.noLimit");
  return t("gym.oneToOne.leftAfter", { left: holder.left, after: holder.after ?? 0 });
}

/** "Uses 2 sessions": said only where one uses more than one. */
export function usesLine(uses: number): string {
  return uses > 1 ? t("gym.oneToOne.uses", { count: uses }) : "";
}

/** "Thu 4 Feb, 6:30 am": a moment on its own in its zone. */
export function dayAndTime(at: string, zone: string | null, locale?: string): string {
  const day = formatDay(at, { zone, weekday: "short", year: false, locale });
  return `${day}, ${formatClock(at, zone)}`;
}

/** What pays for one, as the words about its cancel need it. */
export type CancelPays = { uses: number } | { there: true } | { card: true };

/** What one step of a cancel costs: "it uses the session", "it's $35", "it can only be moved". */
export function stepCost(
  step: Pick<OneToOneCheck["cancel"]["holder"][number], "cost" | "charge">,
  pays: CancelPays,
  currency: string | null,
): string {
  if (step.cost === "part") {
    return t("gym.oneToOne.costs.part", { price: shortPrice(step.charge, currency) });
  }
  if (step.cost === "no") return t("gym.oneToOne.costs.no");
  if (step.cost === "free") return t("gym.oneToOne.costs.free");
  if ("there" in pays) return t("gym.oneToOne.costs.owes");
  if ("card" in pays) return t("gym.oneToOne.costs.kept");
  return t("gym.oneToOne.costs.uses", { count: pays.uses });
}

/**
 * What cancelling costs, said before the member books: "Cancel for free until Wed 3 Feb, 6:30 am.
 * After that it's $35. From Thu 4 Feb, 2:30 am it uses the session."
 */
export function cancelTerms(
  check: Pick<OneToOneCheck, "freeUntil" | "timeZone" | "cancel" | "currency">,
  pays: CancelPays,
  locale?: string,
): string {
  const steps = "uses" in pays ? check.cancel.holder : check.cancel.alone;
  const free = steps[0]?.cost === "free" ? 1 : 0;
  const costs = steps.slice(free);
  const [first, ...rest] = costs.map((step) => ({
    from: step.from,
    words: stepCost(step, pays, check.currency),
  }));
  const freeWords = !free
    ? ""
    : check.freeUntil && first
      ? t("gym.oneToOne.freeUntil", { time: dayAndTime(check.freeUntil, check.timeZone, locale) })
      : t("gym.oneToOne.freeUntilStart");
  return [
    freeWords,
    first ? t(free ? "gym.oneToOne.after" : "gym.oneToOne.ifNow", { cost: first.words }) : "",
    ...rest.map((step) =>
      t("gym.oneToOne.fromThen", {
        time: dayAndTime(step.from ?? "", check.timeZone, locale),
        cost: step.words,
      }),
    ),
  ]
    .filter(Boolean)
    .join(" ");
}

/** "Booked with Tess, Thu 4 Feb". */
export function bookedWith(
  made: { staffMember: { name: string | null } | null; startsAt: string; timeZone: string | null },
  forName?: string | null,
  locale?: string,
): string {
  const near = nearDay(made.startsAt, made.timeZone, locale);
  const day = near === "Today" || near === "Tomorrow" ? near.toLowerCase() : near;
  const name = made.staffMember?.name?.trim().split(/\s+/)[0];
  const when = forName ? `${day}, ${t("gym.oneToOne.forName", { name: forName })}` : day;
  return name
    ? t("gym.oneToOne.bookedWith", { name, day: when })
    : t("gym.oneToOne.bookedFor", { day: when });
}

/** "Thu 4 Feb, 6:30 am–7:30 am". */
export const oneToOneTime = classTime;

/** "45 min with Tess Walker", "45 min with anyone free". */
export function minutesWith(minutes: number, name: string | null | undefined): string {
  return t("gym.oneToOne.minutesWith", {
    minutes,
    name: name ?? t("gym.oneToOne.anyoneFreeLower"),
  });
}

/** What is paid, or how, on a booked one: "Uses 1 session of your pass", "$70 to pay when you come". */
export function paidLine(one: MyOneToOne, currency: string | null): string {
  if (one.owes !== null) {
    const price = shortPrice(one.owes, currency);
    return one.direct
      ? t("gym.oneToOne.toPayDirect", { price, name: firstOf(one.staffMember?.name) })
      : t("gym.oneToOne.toPay", { price });
  }
  if (one.state === "pending") return t("gym.oneToOne.notPaid");
  if (one.paid !== null) {
    return t("gym.oneToOne.paidByCard", { price: shortPrice(one.paid, currency) });
  }
  if (one.uses === null) return t("gym.oneToOne.paid");
  return t("gym.oneToOne.usesOfPass", { count: one.uses });
}

/** What a coach is told of what pays: "10 pack, 6 left, use by Fri 30 Apr". */
export function coachPaidLine(page: CoachSessionPage): string {
  const { pays } = page;
  if (pays.title) {
    const until = pays.until
      ? formatDay(pays.until, { zone: page.timeZone, weekday: "short", year: false })
      : "";
    return [
      pays.title,
      pays.left === null
        ? t("gym.oneToOne.noLimit").toLowerCase()
        : t("gym.coachDay.left", { count: pays.left }),
      until ? t("gym.coachDay.useBy", { day: until }) : "",
    ]
      .filter(Boolean)
      .join(", ");
  }
  if (pays.direct) return t("gym.coachDay.paysYou");
  if (pays.there) return t(pays.paid ? "gym.oneToOne.paid" : "gym.coachDay.toPay");
  return "";
}

/** "Until 6:30 am tomorrow": when cancelling and moving one stop being free. */
export const freeUntilLabel = (one: MyOneToOne): string =>
  cancelByLabel({ state: one.state, cancelBy: one.freeUntil, timeZone: one.timeZone });

/** The days of the strip: from the first asked for, `count` in a row, each with its times or none. */
export function dayStrip(
  times: { days: readonly { date: string }[] } | undefined,
  from: string,
  count: number,
): { date: string; weekday: string; day: string; label: string; free: boolean }[] {
  const free = new Set(times?.days.map((d) => d.date));
  return Array.from({ length: count }, (_, i) => {
    const at = new Date(`${from}T12:00:00Z`);
    at.setUTCDate(at.getUTCDate() + i);
    const date = at.toISOString().slice(0, 10);
    const said = formatDay(date, { weekday: "short", year: false });
    const [weekday = "", day = ""] = said.split(" ");
    return { date, weekday, day, label: dayHeading(date, null), free: free.has(date) };
  });
}

/** Under a page over the internet: what to say when a call got no answer at all. */
export const noAnswer = (error: unknown): string =>
  signingRefusal(error)?.message || (purchaseErrorWords(error) ?? t("gym.oneToOne.offline"));

/** "Paid. Booked with Tess, Thu 5 Feb". */
export const oneToOnePaidWords = (
  made: Parameters<typeof bookedWith>[0],
  forName?: string | null,
): string => t("gym.oneToOne.paidAnd", { booked: bookedWith(made, forName) });

// --- Booking one ------------------------------------------------------------------------------------

/** The app's `useState` (React's own): the runs below keep where the member is up to. */
export type UseState = <T>(initial: T | (() => T)) => [T, (next: T | ((was: T) => T)) => void];

type BookHooks = Pick<
  BookingsHooks,
  | "useFamily"
  | "useOneToOneTimes"
  | "useOneToOneCheck"
  | "useBookOneToOne"
  | "useWhatToBring"
  | "useChangeGear"
>;

export type OneToOneStep = "pick" | "time" | "check";
/**
 * A pass or membership's id; "there", paid for at the business; or by card in the phone app
 * (`cardWay`).
 */
export type OneToOnePay = string;

/** Paying by card in the phone app (stage 171): the card they have here, or the payment page. */
export type CardWay = "saved" | "page";

/** What the phone app gives a run that can be paid for by card. The website gives none. */
export interface PaysByCard {
  /** `order.inApp`: whether the business takes cards in the app, and the card they have. */
  offer: { on: boolean; card: SavedCard | null } | null | undefined;
  /** It was paid for and is booked, in words. */
  onPaid: (said: string) => void;
}

/** What is held while it is paid for: its order, and how they said they would pay. */
export interface HeldToPay {
  orderId: string;
  minutes: number | null;
  start: CardWay;
}

/** A way to pay by card, with the plan that covers the rest where one does. */
export const cardWay = (by: CardWay, holderId?: string): string => `card:${by}:${holderId ?? ""}`;

/** What a way to pay by card says as a choice: "$24 now", "Visa ending 4242". */
export function cardWayWords(
  by: CardWay,
  card: SavedCard | null | undefined,
  amount: number,
  currency: string | null | undefined,
): { title: string; detail: string } {
  return {
    title: t("gym.oneToOne.payNow", { price: shortPrice(amount, currency) }),
    detail:
      by === "saved" && card
        ? savedCardWords(card)
        : t(card ? "gym.oneToOne.payOtherCard" : "gym.oneToOne.payPage"),
  };
}

/** The ways to pay by card that the app can offer: their own card first. */
export const cardWays = (card: PaysByCard | undefined, holderId?: string): string[] =>
  card?.offer?.on
    ? [...(card.offer.card ? [cardWay("saved", holderId)] : []), cardWay("page", holderId)]
    : [];

/** What a way to pay by card says: null for every other way. */
export function readCardWay(way: string | null): { by: CardWay; holderId: string | null } | null {
  const [kind, by, holderId] = way?.split(":") ?? [];
  if (kind !== "card" || (by !== "saved" && by !== "page")) return null;
  return { by, holderId: holderId || null };
}
export type OneToOneBooked = Extract<Out<"x.bookings.bookOneToOne">, { result: "booked" }>;

/** A refusal that a date of birth settles, and whose it is. */
export type BirthDateAsked = AgeRefusal & { personId: string };

/**
 * Booking one, step by step: who for, how long and with whom (`pick`), a time (`time`), and what
 * pays (`check`). What is chosen is kept going back and forth; a time someone else took meanwhile
 * takes the member back to what is left, and says so.
 */
export function useOneToOneBooking(
  { useState }: { useState: UseState },
  bookings: BookHooks,
  service: OneToOneService,
  onBooked: (made: OneToOneBooked, forName: string | null) => void,
  /** Where it would be (stage 168); null while the business has one location. */
  location: string | null = null,
  /** Who it is with to begin with: whose page it was opened from. They can pick someone else. */
  withStaffMember?: string,
  card?: PaysByCard,
) {
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  const [step, setStep] = useState<OneToOneStep>("pick");
  const [personId, setPersonId] = useState<string | null>(null);
  const [lengthId, setLengthId] = useState<string | null>(service.lengths[0]?.id ?? null);
  const [staffMemberId, setStaffMemberId] = useState<string | null>(withStaffMember ?? null);
  const [date, setDate] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [payWith, setPayWith] = useState<OneToOnePay | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [due, setDue] = useState<RefusedDocument[] | null>(null);
  const [birth, setBirth] = useState<BirthDateAsked | null>(null);
  const [held, setHeld] = useState<HeldToPay | null>(null);
  const [sign, setSign] = useState<SigningRefusal | null>(null);
  const must = service.forTwo === "only";
  const [two, setTwo] = useState(must);
  /** Who comes too: one of the family, or somebody else by name. */
  const [secondId, setSecondId] = useState<string | null>(null);
  const [secondName, setSecondName] = useState({ first: "", last: "" });
  const [split, setSplit] = useState(false);
  const [secondProblem, setSecondProblem] = useState<string | null>(null);

  const child = people.find((p) => p.personId === personId && !p.self) ?? null;
  const length = service.lengths.find((l) => l.id === lengthId) ?? service.lengths[0];
  const booker = child?.personId ?? people.find((p) => p.self)?.personId ?? null;
  const others = people.filter((p) => p.personId !== booker);
  const second = !two
    ? null
    : others.some((p) => p.personId === secondId)
      ? { personId: secondId as string }
      : secondName.first.trim()
        ? { name: joinName(secondName.first, secondName.last) }
        : null;
  const halves = two && service.split && split;
  const asked = {
    serviceId: service.id,
    ...(length?.id ? { lengthId: length.id } : {}),
    ...(location ? { location } : {}),
    ...(child ? { personId: child.personId } : {}),
  };
  // Everyone's times: who gives it is read from them, and one person's are picked out here, so
  // choosing somebody never waits for the host.
  const times = bookings.useOneToOneTimes(asked);
  const staff = times.data?.staffMembers ?? [];
  const chosen = staff.find((s) => s.id === staffMemberId) ?? null;
  const days = (times.data?.days ?? [])
    .map((d) => ({
      ...d,
      times: chosen ? d.times.filter((s) => s.staffMemberIds.includes(chosen.id)) : d.times,
    }))
    .filter((d) => d.times.length > 0);
  const day = days.find((d) => d.date === date) ?? null;
  const check = bookings.useOneToOneCheck(
    step === "check" && startsAt
      ? {
          ...asked,
          startsAt,
          ...(chosen ? { staffMemberId: chosen.id } : {}),
          ...(two ? { two: true, split: halves } : {}),
        }
      : null,
  );
  const told = check.data?.result === "check" ? check.data : null;
  const ways: OneToOnePay[] = told
    ? [
        ...told.holders.map((h) => h.id),
        ...(told.now ? cardWays(card) : []),
        ...(told.there ? ["there"] : []),
      ]
    : [];
  const pay = payWith && ways.includes(payWith) ? payWith : (ways[0] ?? null);
  const book = bookings.useBookOneToOne();
  // Read once the length and the time are picked, so the page that asks has it ready.
  const bring = useBring(
    { useState },
    bookings,
    step === "pick"
      ? null
      : { serviceId: service.id, ...(child ? { forPersonId: child.personId } : {}) },
    { who: child?.name ?? null, later: !child && service.needs?.met === false },
  );

  /** Back to the times as they are now, with what happened said over them. */
  async function takenBack(words: string) {
    setStartsAt(null);
    setStep("time");
    setProblem(words);
    await times.refetch?.();
  }

  async function confirm(): Promise<void> {
    if (!told || !pay || !startsAt || book.isPending) return;
    setProblem(null);
    if (!bring.ready()) return;
    const there = pay === "there" ? told.there : null;
    const byCard = readCardWay(pay);
    let outcome: AgreementsOutcome<Out<"x.bookings.bookOneToOne">>;
    try {
      outcome = await withAgreements(() =>
        book.mutateAsync({
          ...asked,
          startsAt,
          // Who they were told, not whoever is free first by now.
          ...(told.staffMember ? { staffMemberId: told.staffMember.id } : {}),
          ...bring.gear,
          ...(second ? { second: { ...second, split: halves } } : {}),
          ...(there
            ? { payThere: true, amount: there.amount }
            : byCard
              ? { payNow: true, ...(told.now ? { amount: told.now.amount } : {}) }
              : { holderId: pay }),
        }),
      );
    } catch (error) {
      setDue(null);
      setBirth(null);
      const signs = signingRefusal(error);
      setSign(signs);
      if (!signs) setProblem(noAnswer(error));
      return;
    }
    // Whatever the answer, a date of birth or a signature given a moment ago is behind them.
    setBirth(null);
    setSign(null);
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
    if (answer.reason === "second_person") {
      setSecondProblem(answer.message);
      setStep("pick");
      return;
    }
    if (answer.reason === "taken" || answer.reason === "nobody_free") {
      await takenBack(answer.message);
      return;
    }
    setProblem(answer.message);
    await check.refetch?.();
  }

  return {
    step,
    people,
    child,
    length,
    staff,
    chosen,
    times,
    days,
    day,
    date,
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
      if (told) card?.onPaid(oneToOnePaidWords(told, child?.name));
    },
    /** The time ran out, or it was given up: to the times as they are now. */
    async payGone(words: string) {
      setHeld(null);
      await takenBack(words);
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
    booking: book.isPending,
    /** What they need to bring, and how they have it (stage 179). */
    bring,
    /** Whether one or two come, who the second is, and who pays for them; null: for one only. */
    two:
      service.forTwo === "no"
        ? null
        : {
            must,
            on: two,
            others,
            secondId,
            name: secondName,
            /** Who the second is, as the last page says it. */
            who: second?.name ?? others.find((p) => p.personId === secondId)?.name ?? "",
            problem: secondProblem,
            /** Whether each can pay their own half, and whether they do. */
            split: service.split ? split : null,
            count(next: 1 | 2) {
              setTwo(next === 2);
              setSecondProblem(null);
            },
            bringPerson(id: string | null) {
              setSecondId(id);
              setSecondProblem(null);
            },
            bringNamed(part: Partial<typeof secondName>) {
              setSecondId(null);
              setSecondName((name) => ({ ...name, ...part }));
              setSecondProblem(null);
            },
            payHalf: setSplit,
          },
    /** Why the time picked cannot be booked: the host's words, with the times left that day. */
    refused: check.data?.result === "refused" ? check.data : null,
    who(id: string | null) {
      setPersonId(id);
      setStaffMemberId(null);
      setDate(null);
      setProblem(null);
    },
    howLong(id: string | null) {
      setLengthId(id);
      setDate(null);
      setProblem(null);
    },
    withStaff(id: string | null) {
      setStaffMemberId(id);
      setDate(null);
      setProblem(null);
    },
    seeTimes() {
      setProblem(null);
      if (two && !second) {
        setSecondProblem(t("gym.oneToOne.secondMissing"));
        return;
      }
      setDate((was) => was ?? days[0]?.date ?? null);
      setStep("time");
    },
    onDay(next: string) {
      setProblem(null);
      setDate(next);
    },
    at(time: string) {
      setProblem(null);
      setStartsAt(time);
      setStep("check");
    },
    payWith: setPayWith,
    confirm,
    notNow() {
      setDue(null);
      setBirth(null);
      setSign(null);
    },
    back() {
      setProblem(null);
      if (step === "check") void times.refetch?.();
      setStep(step === "check" ? "time" : "pick");
    },
  };
}

export type OneToOneBooking = ReturnType<typeof useOneToOneBooking>;

// --- Cancelling or moving their own -------------------------------------------------------------------

type ChangeHooks = Pick<
  BookingsHooks,
  "useOneToOneTimes" | "useCancelOneToOne" | "useMoveOneToOne"
>;
export type OneToOneCancel = Extract<
  Out<"x.bookings.cancelOneToOne">,
  { result: "preview" | "cancelled" }
>;

/**
 * Cancelling one of their own, or moving it. A cancel is asked about first, with the host's answer
 * to what it costs now; one that has turned late meanwhile is asked about again, never taken.
 */
export function useOneToOneChange(
  { useState }: { useState: UseState },
  bookings: ChangeHooks,
  one: MyOneToOne,
  on: { changed: (said: string) => void; stale: () => void },
) {
  const cancel = bookings.useCancelOneToOne();
  const move = bookings.useMoveOneToOne();
  const [asked, setAsked] = useState<OneToOneCancel | null>(null);
  const [moving, setMoving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [birth, setBirth] = useState<(BirthDateAsked & { startsAt: string }) | null>(null);
  const times = bookings.useOneToOneTimes(
    moving && one.serviceId
      ? {
          serviceId: one.serviceId,
          appointmentId: one.id,
          ...(one.staffMember ? { staffMemberId: one.staffMember.id } : {}),
          ...(one.personId ? { personId: one.personId } : {}),
        }
      : null,
  );

  const refuse = (words: string) => {
    setAsked(null);
    setProblem(words);
    on.stale();
  };

  async function askCancel() {
    setProblem(null);
    try {
      const answer = await cancel.mutateAsync({ appointmentId: one.id });
      if (answer.result === "refused") refuse(answer.message);
      else setAsked(answer);
    } catch (error) {
      setProblem(noAnswer(error));
    }
  }

  return {
    asked,
    moving,
    problem,
    times,
    /** Whose date of birth a move needs first: asked in place, then `moveTo` its time again. */
    birth,
    notNow: () => setBirth(null),
    busy: cancel.isPending || move.isPending,
    askCancel,
    keep: () => setAsked(null),
    async confirmCancel() {
      if (!asked || cancel.isPending) return;
      setProblem(null);
      try {
        const answer = await cancel.mutateAsync({
          appointmentId: one.id,
          confirm: true,
          expect: asked.late ? "late" : "free",
          // What they were told, so a dearer step that has begun since is asked about again.
          ...(asked.now.charge === null ? {} : { charge: asked.now.charge }),
        });
        if (answer.result !== "refused") {
          setAsked(null);
          on.changed(answer.message);
        } else if (answer.reason === "late_now" || answer.reason === "changed") {
          await askCancel();
        } else refuse(answer.message);
      } catch (error) {
        setProblem(noAnswer(error));
      }
    },
    startMove() {
      setAsked(null);
      setProblem(null);
      setMoving(true);
    },
    stopMove() {
      setProblem(null);
      setMoving(false);
    },
    async moveTo(startsAt: string) {
      if (move.isPending) return;
      setProblem(null);
      try {
        const answer = await move.mutateAsync({ appointmentId: one.id, startsAt });
        // Whatever the answer, a date of birth given a moment ago is behind them.
        setBirth(null);
        if (answer.result === "refused") {
          const age = ageRefusal(answer);
          if (asksBirthDate(age)) {
            setBirth({ ...age, startsAt });
            return;
          }
          setProblem(answer.message);
          await times.refetch?.();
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

export type OneToOneChange = ReturnType<typeof useOneToOneChange>;
