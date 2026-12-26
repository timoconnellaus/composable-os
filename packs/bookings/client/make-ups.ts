// Make-up classes, and what pays for a class (stage 182), for a screen: the words that say them and
// the steps a member goes through, which the phone and the website share. As the rest of this entry
// it holds no rule: what a make-up can be used for and until when, and what can pay, are the host's
// answers, shown as they come.
import { formatDay, purchaseErrorWords, signingRefusal } from "@composable-os/client";
import { t } from "../messages/en.ts";
import type { BookingsHooks, BookingsOperations } from "./index.ts";
import { refusalMessage } from "./index.ts";
import { dayAndTime, type UseState } from "./one-to-ones.ts";
import { makeUpsWords } from "./settings.ts";

type Out<N extends keyof BookingsOperations> = BookingsOperations[N]["output"];

/** Someone with a make-up to use: the member, or a child of theirs. */
export type MakeUpPerson = Out<"x.bookings.makeUps">["people"][number];
export type MakeUp = MakeUpPerson["makeUps"][number];
/** A class that takes one. */
export type MakeUpClass = Out<"x.bookings.makeUpClasses">["classes"][number];
/** What can pay for a class. */
export type PayOption = Out<"x.bookings.payWith">["options"][number];

const listOf = (names: readonly string[], word: "or" | "and"): string =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} ${word} ${names[names.length - 1]}`;

const dayWords = (lastDay: string): string => formatDay(lastDay, { weekday: "short", year: false });

/** "Use by Wed 31 Mar", or that it has no last day. */
export const lastDayWords = (makeUp: Pick<MakeUp, "lastDay">): string =>
  makeUp.lastDay
    ? t("gym.makeUp.useBy", { day: dayWords(makeUp.lastDay) })
    : t("gym.makeUp.noLastDay");

/** "For Strength or Mobility": the class types it can be used in. */
export const makeUpForWords = (makeUp: Pick<MakeUp, "classTypes">): string =>
  makeUp.classTypes.length
    ? t("gym.makeUp.for", {
        classTypes: listOf(
          makeUp.classTypes.map((one) => one.name),
          "or",
        ),
      })
    : "";

/** "Missed Strength, Tue 2 Feb": what it is in place of; nothing when staff added it. */
export const missedWords = (makeUp: Pick<MakeUp, "missed">, zone: string | null = null): string =>
  makeUp.missed?.title
    ? t("gym.makeUp.missed", {
        className: makeUp.missed.title,
        day: formatDay(makeUp.missed.startsAt, { zone, weekday: "short", year: false }),
      })
    : "";

/** "2 make-ups", said with whose: "Leo has 1 make-up". */
export const haveWords = (person: Pick<MakeUpPerson, "name" | "self" | "makeUps">): string => {
  const count = makeUpsWords(person.makeUps.length);
  return person.self
    ? t("gym.makeUp.youHave", { count })
    : t("gym.makeUp.theyHave", { name: person.name, count });
};

/** When the first of them ends: "Use one by Wed 31 Mar". */
export const soonestWords = (person: Pick<MakeUpPerson, "makeUps">): string => {
  const [first] = person.makeUps;
  if (!first?.lastDay) return t("gym.makeUp.noLastDay");
  return t(person.makeUps.length > 1 ? "gym.makeUp.useOneBy" : "gym.makeUp.useBy", {
    day: dayWords(first.lastDay),
  });
};

/** "Takes a make-up from Tue 9 Feb, 6:00 am", for a class that takes one only shortly before. */
export const takesFromWords = (klass: Pick<MakeUpClass, "takesFrom" | "timeZone">): string =>
  klass.takesFrom
    ? t("gym.makeUp.takesFrom", { when: dayAndTime(klass.takesFrom, klass.timeZone) })
    : "";

/** Using a make-up: the classes that take it, and the press that books one with it. */
export function useMakeUpBooking(
  { useState }: { useState: UseState },
  bookings: Pick<BookingsHooks, "useMakeUpClasses" | "useBook">,
  /** The make-up being used and whose it is; null while none is open. */
  chosen: { makeUp: Pick<MakeUp, "id">; person: Pick<MakeUpPerson, "personId" | "self"> } | null,
  on: { booked: (said: string) => void; stale: () => void },
) {
  const read = bookings.useMakeUpClasses(chosen ? { makeUpId: chosen.makeUp.id } : null);
  const book = bookings.useBook();
  const [problem, setProblem] = useState<string | null>(null);
  // The one pressed, whose button is busy.
  const [to, setTo] = useState<string | null>(null);
  return {
    loading: read.isPending && !read.error,
    failed: Boolean(read.error),
    again: () => void read.refetch?.(),
    classes: read.data?.classes ?? [],
    problem,
    to: book.isPending ? to : null,
    async bookIt(klass: MakeUpClass) {
      if (!chosen || book.isPending) return;
      setProblem(null);
      setTo(klass.id);
      try {
        const answer = await book.mutateAsync({
          classId: klass.id,
          holderId: chosen.makeUp.id,
          ...(chosen.person.self ? {} : { forPersonId: chosen.person.personId }),
          // One filled meanwhile is said, not waited for: the make-up may end before a place frees.
          waitlist: false,
        });
        if (answer.result === "refused") {
          setProblem(refusalMessage(answer));
          on.stale();
          void read.refetch?.();
          return;
        }
        on.booked(
          t("gym.makeUp.booked", {
            className: klass.title ?? "Class",
            when: klass.startsAt ? dayAndTime(klass.startsAt, klass.timeZone) : "",
          }),
        );
        on.stale();
      } catch (error) {
        setProblem(
          signingRefusal(error)?.message || purchaseErrorWords(error) || t("gym.repeat.noAnswer"),
        );
      }
    },
  };
}

// --- What pays ------------------------------------------------------------------------------------

/** "4 left, until Wed 31 Mar": what is on one, beside its name. */
export function payOptionWords(option: PayOption, zone: string | null): string {
  const until = option.until
    ? t("gym.payWith.until", {
        day: formatDay(option.until, { zone, weekday: "short", year: false }),
      })
    : "";
  const left = option.left === null ? "" : t("gym.payWith.left", { count: option.left });
  return [left, until].filter(Boolean).join(", ");
}

/**
 * What pays for a class: nothing to show unless they hold more than one thing that can. The first
 * is the host's own pick; one they picked themselves is sent with the booking (`holderFor`).
 */
export function usePaying(
  { useState }: { useState: UseState },
  bookings: Partial<Pick<BookingsHooks, "usePayWith">>,
  asked: { classId: string; forPersonId?: string | undefined } | null,
) {
  // Which it is does not change while the screen is up.
  const read = bookings.usePayWith?.(
    asked && {
      classId: asked.classId,
      ...(asked.forPersonId ? { forPersonId: asked.forPersonId } : {}),
    },
  );
  const [picked, setPicked] = useState<{
    classId: string;
    forPersonId: string | undefined;
    holderId: string;
  } | null>(null);
  /** What `book` is given: the one they picked for this class and person, if they picked. */
  const holderFor = (classId: string, forPersonId?: string): string | undefined =>
    picked?.classId === classId && picked.forPersonId === forPersonId ? picked.holderId : undefined;
  const options = asked ? (read?.data?.options ?? []) : [];
  const own = asked && holderFor(asked.classId, asked.forPersonId);
  const chosen = options.find((one) => one.id === own) ?? options[0] ?? null;
  return {
    options: options.length > 1 ? options : [],
    chosen,
    holderFor,
    pick(id: string) {
      if (asked) {
        setPicked({ classId: asked.classId, forPersonId: asked.forPersonId, holderId: id });
      }
    },
  };
}
