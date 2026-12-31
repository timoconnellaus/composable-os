// An adult with a child (stage 167, ADRs 2270 to 2272), as a member's screens read it: what a class
// or a room asks, the host's refusal until somebody is named or something is ticked, and who a
// booking says is coming. Who may be named, how many children each brings and the adult's own place
// are the host's; these only read its answers.
import { agreementRefusal, hostDetails } from "@composable-os/client";
import { t } from "../messages/en.ts";
import { type Bring, type ReactState, useBring, type WhatToBring } from "./bring.ts";
import type { BookingsHooks, CancelResult, MyBooking } from "./index.ts";
import { noAnswer, type UseState } from "./one-to-ones.ts";

/** The ages the "Under 8 an adult must be with them" sentences offer. */
export const ADULT_UNDER = [6, 8, 10, 12, 13, 14, 16] as const;
/** As many as one adult can ever be set to bring: said as any number. */
export const ADULT_ANY = 20;

/** The age in the sentence: null follows the business's setting, 0 is nobody. */
export const adultUnderWords = (age: number | null): string =>
  age === null ? t("gym.adult.rule.usualAge") : age === 0 ? t("gym.adult.rule.noAge") : String(age);

export const adultMostWords = (most: number | null): string =>
  most === null
    ? t("gym.adult.rule.usualMost")
    : most >= ADULT_ANY
      ? t("gym.adult.rule.anyMost")
      : String(most);

/** What a class or a room asks of an adult with a child. */
export interface AdultAsked {
  under: number | null;
  most: number;
  place: boolean;
  tick: string | null;
}

/** What the host needs before it books: who comes, or a tick. */
export interface AdultRefused {
  reason:
    | "adult_needed"
    | "adult_is_child"
    | "adult_full"
    | "adult_place"
    | "adult_gear"
    | "tick_needed";
  /** The host's sentence: "Leo is 9. An adult must be with Leo." */
  message: string;
  /** Who it is for, by first name; null: the one asking. */
  name: string | null;
  /** The adult needs a place of their own. */
  place: boolean;
  adults: { personId: string; name: string; self: boolean }[];
  /** The business's own words to tick. */
  tick: string | null;
  /** With `adult_gear`: the adult who says how they have what it needs. */
  adult?: { personId: string };
}

/** What the host answers before a booking: whether an adult is needed, and who can come. */
export interface AdultFound extends AdultAsked {
  needed: boolean | null;
  adults: AdultRefused["adults"];
}

/** What they answered, sent with the booking. */
export interface AdultAnswer {
  adult?: ({ personId: string } | { name: string }) & Bring["gear"];
  ticked?: string;
}

const ASKS: readonly AdultRefused["reason"][] = [
  "adult_needed",
  "adult_is_child",
  "adult_full",
  "adult_place",
  "adult_gear",
  "tick_needed",
];

/** What a refused booking still needs to know of an adult; null when it was refused for another. */
export function adultAsk(answer: {
  result: string;
  reason?: string;
  message?: string;
  adult?:
    | {
        personId: string | null;
        name: string | null;
        self: boolean;
        place: boolean;
        tick: string | null;
        adults: AdultRefused["adults"];
      }
    | undefined;
}): AdultRefused | null {
  const reason = ASKS.find((one) => one === answer.reason);
  if (answer.result !== "refused" || !reason || !answer.adult) return null;
  const { personId, name, self, place, tick, adults } = answer.adult;
  return {
    reason,
    message: answer.message ?? "",
    name: self ? null : name,
    place,
    tick,
    adults,
    ...(reason === "adult_gear" && personId ? { adult: { personId } } : {}),
  };
}

/**
 * The rule about an adult staff may book past ("Book anyway", ADR 2270), as the refusal names it: the
 * code goes in `anyway.rules`. Null when refused for another, for a child named as the adult, which
 * nobody passes, or for the adult's gear, which staff are never refused for.
 */
export function adultRule(answer: { reason?: string }) {
  const rule = ASKS.find((one) => one === answer.reason);
  return rule && rule !== "adult_is_child" && rule !== "adult_gear" ? rule : null;
}

/**
 * What staff are told when something must be agreed to first, and by whom when it is the adult who
 * needs a place (ADR 2271). Null for any other error.
 */
export function agreeFirstWords(error: unknown): string | null {
  const refusal = agreementRefusal(error);
  if (refusal?.kind !== "due") return null;
  const what = refusal.documents.map((one) => one.title).join(", ");
  const adult = hostDetails(error)?.forAdult as { name?: string } | undefined;
  return adult?.name
    ? t("gym.adult.agreesFirst", { name: adult.name, what })
    : t("gym.adult.agreeFirst", { what });
}

/**
 * The same question asked before a booking is tried (several dates at once), or to change who comes
 * with one made already: what is still to be answered, or null.
 */
export function adultStill(
  found: AdultFound | undefined,
  name: string | null,
  given: AdultAnswer = {},
  /** What the class asks everyone to have: an adult with a place says theirs too. */
  needs?: Pick<WhatToBring, "gear">,
): AdultRefused | null {
  if (!found) return null;
  const { place, tick, adults, under } = found;
  if (found.needed && under !== null && !given.adult) {
    const message = t(place ? "gym.adult.neededToo" : "gym.adult.needed", { age: under });
    return { reason: "adult_needed", message, name, place, tick: null, adults };
  }
  if (tick && given.ticked !== tick) {
    return { reason: "tick_needed", message: "", name, place, tick, adults };
  }
  const { adult } = given;
  if (place && adult && "personId" in adult && !adult.gear && needs?.gear.some((g) => g.must)) {
    const { personId } = adult;
    return { reason: "adult_gear", message: "", name, place, tick, adults, adult: { personId } };
  }
  return null;
}

/** What a booking made already was told, to book the same again. */
export function adultAnswerOf(booking: {
  adult?: { personId: string | null; name: string } | null;
  asked?: Pick<AdultAsked, "tick">;
}): AdultAnswer {
  const { adult, asked } = booking;
  return {
    ...(adult
      ? { adult: adult.personId ? { personId: adult.personId } : { name: adult.name } }
      : {}),
    ...(asked?.tick ? { ticked: asked.tick } : {}),
  };
}

/** What the page that asks is called: "Who is staying with Leo?" */
export function adultQuestion(asked: Pick<AdultRefused, "reason" | "place" | "name">): string {
  if (asked.reason === "tick_needed") return t("gym.adult.beforeYouBook");
  if (asked.reason === "adult_gear") return t("gym.adult.whatYouNeed");
  const name = asked.name ?? t("gym.adult.you");
  return t(asked.place ? "gym.adult.whoComes" : "gym.adult.whoStays", { name });
}

/** What it says first: why it is asked, or what was wrong with the last answer. */
export function adultLine(asked: AdultRefused): string | null {
  if (asked.reason === "tick_needed") return null;
  if (asked.reason === "adult_gear") return t("gym.adult.yourGear");
  return asked.reason === "adult_needed" && asked.place
    ? `${asked.message} ${t("gym.adult.bothBooked")}`
    : asked.message;
}

/** The choices: the member first, as "Me", then the other adults linked to the child. */
export const adultChoices = (asked: AdultRefused) =>
  asked.adults.map((one) => ({
    personId: one.personId,
    name: one.self ? t("gym.adult.me") : one.name,
  }));

/**
 * What a member answered for each booking they are making, kept while they go through what else it
 * asks (a date of birth, a waiver): sent with every try, and forgotten once it is booked.
 */
export function useAdultAnswers(react: { useRef: <T>(value: T) => { current: T } }) {
  const kept = react.useRef<Record<string, AdultAnswer>>({});
  const key = (thing: string, who: string | null | undefined) => `${thing}:${who ?? ""}`;
  return {
    of: (thing: string, who?: string | null): AdultAnswer => kept.current[key(thing, who)] ?? {},
    add(thing: string, who: string | null | undefined, answer: AdultAnswer) {
      const at = key(thing, who);
      kept.current = { ...kept.current, [at]: { ...kept.current[at], ...answer } };
    },
    forget(thing: string, who?: string | null) {
      const { [key(thing, who)]: _gone, ...rest } = kept.current;
      kept.current = rest;
    },
  };
}

/**
 * Asks the host what cancelling a booking would do. An adult whose child can't stay without them is
 * asked about both at once: "Leo is there with you. Cancel Leo too?", with what each costs.
 */
export async function askToCancel(
  send: (input: { bookingId: string; withChildren?: boolean }) => Promise<CancelResult>,
  bookingId: string,
): Promise<{ answer: CancelResult; withChildren: boolean }> {
  const answer = await send({ bookingId });
  if (answer.result !== "refused" || answer.reason !== "adult_has_children") {
    return { answer, withChildren: false };
  }
  const both = await send({ bookingId, withChildren: true });
  return {
    answer:
      both.result === "refused" ? both : { ...both, message: `${answer.message} ${both.message}` },
    withChildren: true,
  };
}

/** Where the adult's own gear is asked about: the class they have a place in too. */
export interface AdultGearOf {
  bookings: Pick<BookingsHooks, "useWhatToBring" | "useChangeGear">;
  classId: string;
}

/**
 * What the adult says about their own gear, asked after the child's (ADR 2271): only what is asked,
 * since the class's page has said the rest. `answer` is null until each must-have is said.
 */
export function useAdultGear(react: ReactState, of: AdultGearOf, asked: AdultRefused) {
  const bring = useBring(react, of.bookings, { classId: of.classId });
  return {
    bring: { ...bring, know: [], rules: [] },
    answer: (): AdultAnswer | null =>
      asked.adult && bring.data && bring.ready()
        ? { adult: { ...asked.adult, ...bring.gear } }
        : null,
  };
}

/** Changing which adult comes with a child on a booking made already. */
export function useAdultChange(
  { useState }: { useState: UseState },
  bookings: Pick<BookingsHooks, "useWithAdult" | "useSetAdult">,
  booking: Pick<MyBooking, "id" | "classId" | "adult"> | undefined,
  /** The child it is for. */
  child: { personId: string; name: string | null } | null,
  on: { changed: (said: string) => void },
) {
  const [open, setOpen] = useState(false);
  // What the host said to the last answer: that adult has no more room, or no place.
  const [refused, setRefused] = useState<AdultRefused | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const may = Boolean(booking?.adult && booking.classId && child);
  const found = bookings.useWithAdult(
    open && may && booking?.classId && child
      ? { classId: booking.classId, personId: child.personId }
      : null,
  );
  const saving = bookings.useSetAdult();
  const asked = refused ?? adultStill(found.data, child?.name ?? null);
  return {
    may,
    /** The question, once it is open and read; a tick given when it was booked is not asked again. */
    asked: open && asked && asked.reason !== "tick_needed" ? asked : null,
    busy: saving.isPending || (open && !found.data && !found.error),
    problem: problem ?? (open && found.error ? noAnswer(found.error) : null),
    start() {
      setProblem(null);
      setRefused(null);
      setOpen(true);
    },
    stop: () => setOpen(false),
    async save(answer: AdultAnswer) {
      if (!booking || !answer.adult || saving.isPending) return;
      try {
        const done = await saving.mutateAsync({ bookingId: booking.id, adult: answer.adult });
        if (done.result === "refused") {
          const again = adultAsk(done);
          setRefused(again);
          if (!again) {
            setProblem(done.message);
            setOpen(false);
          }
          return;
        }
        setOpen(false);
        on.changed(t("gym.adult.changed", { name: child?.name ?? "" }));
      } catch (error) {
        setOpen(false);
        setProblem(noAnswer(error));
      }
    },
  };
}

/** "Under 8": "An adult stays"; null where nothing asks for an adult. */
export function adultFact(
  asked: Pick<AdultAsked, "under" | "place"> | null | undefined,
): { label: string; value: string } | null {
  if (!asked || asked.under === null) return null;
  return {
    label: t("gym.adult.under", { age: asked.under }),
    value: t(asked.place ? "gym.adult.booksToo" : "gym.adult.stays"),
  };
}

/** Who a booking says is coming with the child, as its page says it: "Staying": "You". */
export function comingFact(
  booking: {
    adult?: { personId: string | null; name: string } | null;
    asked?: Pick<AdultAsked, "place">;
  },
  me: string | null | undefined,
): { label: string; value: string } | null {
  if (!booking.adult) return null;
  return {
    label: t(booking.asked?.place ? "gym.adult.adult" : "gym.adult.staying"),
    value: me && booking.adult.personId === me ? t("gym.adult.youCapital") : booking.adult.name,
  };
}

/** "Leo, with Priya", on a class list; "Leo, with you" on a member's own calendar. */
export function withAdultLine(
  name: string,
  adult: { personId: string | null; name: string } | null | undefined,
  me?: string | null,
): string {
  if (!adult) return name;
  return t("gym.adult.with", {
    name,
    adult: me && adult.personId === me ? t("gym.adult.you") : adult.name,
  });
}

/**
 * "Tom's place goes too.": said before a booking a guest is coming to is cancelled or changed.
 * Nothing from a host older than guests, which an app can be newer than.
 */
export const guestsGoLine = (names: readonly string[] = []): string =>
  names.length < 2
    ? names.map((name) => t("gym.guest.goesToo", { name })).join("")
    : t("gym.guest.goToo", {
        names: `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`,
      });
