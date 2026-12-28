// What stands between somebody and a class before they press Book (stage 157): a level or a skill
// they do not have, a class whose places are asked for, or one nobody books (stage 173). The web's and the phone's timetable say
// it the same way; the answers are the host's (x.bookings.timetable, and book's refusal).

export type { Needs } from "@composable-os/sdk/needs-words";
export { needsIn, needsStored } from "@composable-os/sdk/needs-words";

import { t } from "../messages/en.ts";
import type { TimetableClass } from "./index.ts";

/** Somewhere to go for what is missing: a class type to see, or a one to one to book. */
export interface NeedsPlace {
  key: string;
  /** "Book Reformer Intro". */
  label: string;
  kind: "class" | "oneToOne";
  id: string;
}

/** "Reformer Intro", of "Needs Reformer Intro" and "Under 17 needs Reformer Intro". */
export const neededNames = (words: string): string =>
  words.replace(/^(Needs|Under \d+ needs) /, "");

/** Beside a name on a class's list: "Needs Reformer Intro", for somebody without it (any more). */
export const missingLabel = (
  needs: string | null | undefined,
  booking: { missing?: boolean },
): string | null =>
  needs && booking.missing ? t("gym.needs.without", { needs: neededNames(needs) }) : null;

/** What a class needs, for its page: "Reformer Intro ✓" for somebody who has it. */
export function needsValue(klass: Pick<TimetableClass, "needs">): string | null {
  const { needs } = klass;
  if (!needs) return null;
  const said = needs.words.replace(/^Needs /, "");
  return needs.met ? t("gym.needs.have", { needs: said }) : said;
}

/**
 * What a one to one or a room needs, on its own page: with a tick for somebody who has it, and the host's
 * sentence for somebody who does not. It was read for whoever is signed in, so for a child of
 * theirs it only says what is needed: the host answers for the child when a time is checked.
 */
export function oneToOneNeeds(
  { needs }: { needs: TimetableClass["needs"] },
  forChild: boolean,
): string | null {
  if (!needs) return null;
  if (forChild || needs.met === null) return needs.words;
  return needs.met
    ? t("gym.needs.have", { needs: needs.words })
    : (needs.message ?? `${needs.words}.`);
}

/** Where they get what they are missing, each with its button. */
export const needsPlaces = (
  from: readonly { object: string; id: string; title: string }[],
): NeedsPlace[] =>
  from.map(({ object, id, title }) => ({
    key: `${object}:${id}`,
    label: t("gym.needs.book", { name: title }),
    kind: object === "bookings.service" ? "oneToOne" : "class",
    id,
  }));

/** Why a class cannot be booked with one press: something is missing, or its places are asked for. */
export type InTheWay =
  | { kind: "needs"; status: string; line: string; places: NeedsPlace[] }
  | { kind: "turnUp" }
  | { kind: "ask" }
  | { kind: "asked"; askId: string }
  | { kind: "no" };

export function inTheWay(
  klass: Pick<TimetableClass, "needs" | "askFirst" | "asked" | "turnUp">,
): InTheWay | null {
  const { needs, asked } = klass;
  if (asked) return asked.state === "no" ? { kind: "no" } : { kind: "asked", askId: asked.id };
  if (needs?.met === false) {
    return {
      kind: "needs",
      status: t("gym.needs.first", { needs: neededNames(needs.words) }),
      line: needs.message ?? `${needs.words}.`,
      places: needsPlaces(needs.from),
    };
  }
  if (klass.turnUp) return { kind: "turnUp" };
  return klass.askFirst ? { kind: "ask" } : null;
}
