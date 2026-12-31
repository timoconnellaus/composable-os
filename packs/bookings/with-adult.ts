// An adult with a child (stage 167, ADRs 2270 to 2272), as Bookings' tools read it and say it. The
// rules are the host's (index.ts, `agesOf.adult`): under what age, who may be named, how many
// children each, and the adult's own place, made and given back with the child's.
import type { AdultRefusal, ExtensionContext } from "@composable-os/sdk";
import { adultInput, OpsCallError, PERSON_RULES, tickedInput, z } from "@composable-os/sdk";
import { gearAfter, gearAgain } from "./gear-said.ts";

type Ctx = ExtensionContext;
type Values = Record<string, unknown>;
interface Row {
  id: string;
  values: Values;
}

const BOOKING = "bookings.booking";
const PLACE = ["pending", "booked", "attended", "no_show"];
const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);

/** What a tool that books takes for it. */
export const withInput = {
  adult: adultInput.optional(),
  ticked: tickedInput.optional(),
};

/** What a thing (a class type, a room) asks of an adult with a child. */
export const adultAsked = z
  .object({
    under: z.number().int().nullable().describe("Under this age an adult is with them; null: none"),
    most: z.number().int().describe("How many children one adult can bring"),
    place: z.boolean().describe("The adult needs a place too, booked with the child's"),
    tick: z.string().nullable().describe("The business's own words, ticked before booking"),
  })
  .describe("What it asks of an adult with a child, and what is ticked before booking");
export type AdultAsked = z.infer<typeof adultAsked>;

const NOTHING: AdultAsked = { under: null, most: 1, place: false, tick: null };

interface AdultsShape {
  items: (AdultAsked & { id: string; needed: boolean | null })[];
  adults: { personId: string; name: string; self: boolean }[];
}

/** The host's answer for some class types or rooms, by id. */
export async function adultsAsked(
  ctx: Ctx,
  object: string,
  ids: readonly (string | null)[],
): Promise<(id: string | null) => AdultAsked> {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!wanted.length) return () => NOTHING;
  const { items } = await ctx.ops.call<AdultsShape>("ages.adults", { object, ids: wanted });
  const found = new Map(
    items.map(({ id, under, most, place, tick }) => [id, { under, most, place, tick }]),
  );
  return (id) => (id ? found.get(id) : undefined) ?? NOTHING;
}

/** The same for one, for one person on a day: whether they need an adult, and who can come. */
export async function adultFor(
  ctx: Ctx,
  object: string,
  id: string,
  who: { personId?: string | undefined; day: string },
) {
  const { items, adults } = await ctx.ops.call<AdultsShape>("ages.adults", {
    object,
    ids: [id],
    ...(who.personId ? { personId: who.personId } : {}),
    day: who.day,
  });
  const { needed = false, id: _id, ...asked } = items[0] ?? { ...NOTHING, id, needed: false };
  return { ...asked, needed, adults };
}

/** Who comes with someone, as a booking keeps it: for the one made in its place. */
export const withOf = (values: Values): Values =>
  Object.fromEntries(
    ["adult", "adultName", "ticked"].flatMap((name) => {
      // The host writes the name of somebody on file itself.
      if (name === "adultName" && text(values.adult)) return [];
      const value = text(values[name]);
      return value === null ? [] : [[name, value]];
    }),
  );

/** The same for every week, with how the adult has what they need: what they bought is theirs now. */
export const weeklyOf = (values: Values): Values => {
  const gear = gearAfter(gearAgain(values.adultGear));
  return { ...withOf(values), ...(gear ? { adultGear: { items: gear } } : {}) };
};

/** The same for the next date: what the adult buys is bought once, as the child's is. */
export const comesAfter = <T extends Values | undefined>(comes: T): T => {
  const gear = gearAfter(gearAgain(comes?.adultGear));
  return gear ? { ...comes, adultGear: { items: gear } } : comes;
};

/** Who comes with someone, for a screen: null when nobody was asked for. */
export const adultShown = z
  .object({ personId: z.string().nullable(), name: z.string() })
  .nullable()
  .describe("The adult coming with them, by first name; null when nobody is needed");
export const adultOn = (values: Values): z.infer<typeof adultShown> => {
  const name = text(values.adultName);
  return name ? { personId: text(values.adult), name } : null;
};

/** The bookings of one class in which `adult` is the adult, through a read the caller may use. */
async function childrenWith(
  ctx: Ctx,
  list: "my.list" | "record.list",
  classId: string,
  adult: string,
): Promise<Row[]> {
  const { items } = await ctx.ops.call<{ items: Row[] }>(list, {
    object: BOOKING,
    filter: {
      and: [
        { field: "class", op: "eq", value: classId },
        { field: "adult", op: "eq", value: adult },
        { field: "state", op: "in", value: [...PLACE, "waiting"] },
      ],
    },
    limit: 50,
  });
  return items;
}

/** The children there with the person a booking is for, whose bookings can't stay without theirs. */
export async function childrenThere(
  ctx: Ctx,
  list: "my.list" | "record.list",
  { values }: Row,
): Promise<Row[]> {
  const classId = text(values.class);
  const person = text(values.person);
  if (!classId || !person) return [];
  const children = await childrenWith(ctx, list, classId, person);
  if (!children.length) return [];
  const type = text(values.classType);
  return (await adultsAsked(ctx, "bookings.classtype", [type]))(type).place ? children : [];
}

/** The adult whose own place goes with a child's, and whether they get a make-up class for it. */
export interface AdultToo {
  name: string;
  self: boolean;
  makeUp: boolean;
}

/** Said with a cancel: the adult's own place, made for this child, goes back with theirs. */
export const goesToo = (adult: AdultToo, done: boolean, late = false): string => {
  const whose = adult.self ? "Your" : `${adult.name}'s`;
  // One fee for the two of them (ADR 2271), and the adult's class is used as the child's is.
  const goes = `${whose} place ${done ? "is cancelled" : "goes"} too`;
  // Their class is theirs, so the make-up for it is too (ADR 2422).
  const gets = adult.makeUp
    ? `, and ${adult.self ? "you" : "they"} get a make-up class${late ? "" : " for it"}`
    : "";
  return `${goes}${late ? ", with no fee of its own" : ""}${gets}.`;
};

/** Whose places go when a booking is cancelled or changed: said before they say yes to it. */
export const guestsIn = z
  .array(z.string())
  .describe("The first names of the guests they bring to it, whose places go when it is changed");

/** The guests whose places go with a booking when it is given up; nobody once it cannot be. */
export async function guestsLosing(ctx: Ctx, object: string, id: string): Promise<string[]> {
  try {
    const found = await ctx.ops.call<{ guests?: string[] }>("state.resolve", {
      object,
      id,
      request: "cancel",
    });
    return found.guests ?? [];
  } catch (error) {
    // Too late, or no longer booked, since the list was read.
    if (error instanceof OpsCallError) return [];
    throw error;
  }
}

/** "Tom's place goes too." */
export const guestsGoToo = (names: readonly string[]): string =>
  names.length === 1
    ? `${names[0]}'s place goes too.`
    : `The places of ${namesList(names)} go too.`;

/** Cancels the children's bookings before the adult's; one that cannot be stops there. */
export async function cancelChildren(
  ctx: Ctx,
  update: "my.update" | "record.update",
  children: readonly Row[],
  state: string,
): Promise<void> {
  for (const child of children) {
    const from = text(child.values.state) ?? "booked";
    await ctx.ops.call(update, {
      object: BOOKING,
      id: child.id,
      from,
      values: { state: from === "waiting" ? "left" : state },
    });
  }
}

/** The names of the people some bookings are for, as the host gives them for these. */
export const namesList = (names: readonly string[]): string =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** Rules about the person booked, which say what the adult is without when it is their place. */
const ABOUT_THE_PERSON = ["needs", ...PERSON_RULES] as const;

/**
 * A refusal that is about the adult's place and not the child's: nothing they hold pays for it, they
 * are without what it needs, or there is room for one of the two. Null for any other.
 */
export function pairRefusal(error: unknown): {
  reason: "no_use" | "adult_place" | "adult_gear";
  message: string;
  /** With `adult_gear`: the adult to ask, who is asked nothing else. */
  adult?: AdultRefusal;
} | null {
  if (!(error instanceof OpsCallError)) return null;
  const details = (error.details ?? {}) as Values;
  const other = details.forAdult as { personId?: unknown; name?: unknown } | undefined;
  if (!other) return null;
  const name = text(other.name) ?? "The adult";
  if (details.rule === "allowance") {
    return {
      reason: "no_use",
      message: `${name} needs a place too, and nothing they hold pays for it. Neither is booked.`,
    };
  }
  // Said on the page that asks, with the choices: what the adult needs to have for it (ADR 2390).
  if (details.rule === "gear") {
    return {
      reason: "adult_gear",
      message: error.message,
      adult: {
        personId: text(other.personId),
        name,
        // Staff are never refused for it, and a customer takes a place for nobody but themselves.
        self: true,
        under: null,
        most: null,
        place: true,
        adults: [],
        tick: null,
        children: [],
      },
    };
  }
  if (ABOUT_THE_PERSON.some((rule) => rule === details.rule)) {
    return {
      reason: "adult_place",
      message: `${name} needs a place too. ${error.message} Neither is booked.`,
    };
  }
  if (details.rule === "unique") {
    return {
      reason: "adult_place",
      message: `${name} needs a place too, and is still waiting for one. Neither is booked.`,
    };
  }
  return null;
}
