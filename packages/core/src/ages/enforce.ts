// Ages, checked wherever someone books or buys (stage 144, ADR 2041). The host asks at two seams,
// beside the agreements' (agreements/enforce.ts), so the web, an app, the desk, a waitlist, a pack's
// tool and an AI get one answer:
//
// - `enforceAgesEntry`: a record that declares `agesOf` (a booking) entering a state it lists. The
//   age counts on the day of the class, in its own zone, so someone who turns 16 the day before
//   books a month ahead.
// - `enforceAgesPurchase`: something that declares `ages` being bought (a plan, a pass type), for the
//   person who will hold it, never who pays, on the day it starts.
//
// A business that sets no ages is never asked: with nothing to check, no date is read and nobody is
// asked for one. A refusal is `invalid_input` with one of two rules:
//
// - `ages`: too young or too old, with the age and the ages in words. Only ever about the caller,
//   someone they act for, or someone staff may see;
// - `birth_date_needed`: no date of birth is held. The person gives it once, in place, and goes on.
//   A visitor with no account has no record to keep one on: `signIn` says so, and they sign in.

import type { CoreDatabase } from "@composable-os/db";
import {
  type AgeRange,
  type AgeRule,
  agePhrase,
  ageRange,
  ageWords,
  withinAges,
} from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { anywayCleared, assertPersonLetsPast, rulesIn } from "../records/anyway.ts";
import { callerOf, type Mover } from "../records/transitions.ts";
import { pathReader, UNREADABLE } from "../records/windows.ts";
import { isTimezone, loadGeneralSettings } from "../settings.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import {
  type AdultRule,
  adultLeaves,
  assertAdultNamed,
  enforceAdult,
  firstNames,
  readAdultRule,
} from "./adults.ts";
import { ageInWords, ageOn } from "./dates.ts";
import { loadAgeSettings } from "./settings.ts";
import { birthDateOf, businessDayAt } from "./store.ts";

type Db = Kysely<CoreDatabase>;

/** Whom an age is asked of, and for what. */
interface Asked {
  /** The person it is for; null for a visitor, or an address that is several people's. */
  personId: string | null;
  /** What it is, as people know it: "Barbell Basics". */
  title: string;
  /** Its own ages; null when it gives none. */
  own: AgeRange | null;
  /** The day the age counts on, worked out only when it is needed. */
  day: () => Promise<string>;
  /** The rules a person on the staff let them past. */
  past: ReadonlySet<string>;
  /** Under this age an adult comes with them (ADR 2270), so a date of birth is needed for that. */
  adultUnder?: number | null;
}

/**
 * The ages that hold for something: its own, and where it gives no youngest age, the youngest who
 * may join. Something only for the very young (a class up to 3) is not held to a joining age above
 * it. `joining`: the youngest age is the business's, not this thing's.
 */
export function agesInForce(
  own: AgeRange | null,
  joinFrom: number | null,
): { range: AgeRange; joining: boolean } | null {
  if (joinFrom === null || (own && own.from !== null)) {
    return own ? { range: own, joining: false } : null;
  }
  if (!own) return { range: { from: joinFrom, to: null, in: "years" }, joining: true };
  if (own.in === "months" || (own.to !== null && own.to < joinFrom)) {
    return { range: own, joining: false };
  }
  return { range: { ...own, from: joinFrom }, joining: false };
}

/** A person's first name for a sentence about them: given, else the name they are shown by. */
async function shortName(db: Db, personId: string): Promise<string> {
  return (await savedName(db, personId)) ?? "This person";
}

/** The same; null for someone not saved yet: a walk-in made in this very write. */
async function savedName(db: Db, personId: string): Promise<string | null> {
  const row = await db
    .selectFrom("core_person")
    .select(["given_name", "display_name"])
    .where("id", "=", personId)
    .executeTakeFirst();
  if (!row) return null;
  return row.given_name?.trim() || row.display_name?.trim() || "This person";
}

/** Whether the caller is the person asked about: they are told "you", not their name. */
function isSelf(ctx: HandlerContext, personId: string): boolean {
  const caller = callerOf(ctx);
  return caller.kind === "customer" && caller.personId === personId;
}

async function judge(ctx: HandlerContext, asked: Asked): Promise<void> {
  const { joinFrom } = await loadAgeSettings(ctx.db);
  const force = agesInForce(asked.own, joinFrom);
  const under = asked.adultUnder ?? null;
  if (!force && under === null) return;
  const range: AgeRange = force?.range ?? { from: null, to: null, in: "years" };
  const details = { title: asked.title, from: range.from, to: range.to, unit: range.in };
  const forWhom = force
    ? `${asked.title} is for ${agePhrase(range)}.`
    : `Under ${under}, an adult must be with them.`;
  const inWords = force ? ageWords(range) : `Under ${under} with an adult`;
  const { personId } = asked;
  if (!personId) {
    const visitor = callerOf(ctx).kind === "public";
    throw new ValidationError(
      visitor
        ? `${forWhom} Sign in to carry on: we need a date of birth first.`
        : `${forWhom} That address belongs to more than one person: merge them first.`,
      { rule: "birth_date_needed", signIn: visitor, ...details, words: inWords },
    );
  }
  const self = isSelf(ctx, personId);
  const held = await birthDateOf(ctx.db, personId);
  if (!held) {
    if (asked.past.has("birth_date_needed")) return;
    const name = await savedName(ctx.db, personId);
    const staff = callerOf(ctx).kind === "staff";
    if (name === null) {
      // Nobody to add a date to yet, so nobody is named: they are let in, or added first.
      throw new ValidationError(
        `${forWhom} We don't have their date of birth: add them as a person first, or go ahead anyway.`,
        {
          rule: "birth_date_needed",
          personId: null,
          name: null,
          self,
          signIn: false,
          ...details,
          words: inWords,
        },
      );
    }
    throw new ValidationError(
      staff
        ? `${name} has no date of birth. ${forWhom}`
        : `${forWhom} Add ${self ? "your date of birth" : `a date of birth for ${name}`} to carry on.`,
      {
        rule: "birth_date_needed",
        personId,
        name,
        self,
        signIn: false,
        ...details,
        words: inWords,
      },
    );
  }
  if (!force) return;
  const day = await asked.day();
  const age = ageOn(held.birthDate, day, range.in);
  if (withinAges(range, age) || asked.past.has("ages")) return;
  const name = await shortName(ctx.db, personId);
  // Their age that day, said as theirs today where it is the same.
  const today = ageOn(held.birthDate, await businessDayAt(ctx.db, ctx.now), range.in);
  const words = ageInWords(age, range.in);
  const who =
    today === age
      ? self
        ? `You are ${words}.`
        : `${name} is ${words}.`
      : self
        ? `You will be ${words} that day.`
        : `${name} will be ${words} that day.`;
  const business = force.joining ? (await loadGeneralSettings(ctx.db)).orgName : null;
  const rule = force.joining
    ? `You can join${business ? ` ${business}` : ""} from ${range.from}.`
    : forWhom;
  throw new ValidationError(`${who} ${rule}`, {
    rule: "ages",
    personId,
    name,
    self,
    age,
    today,
    joining: force.joining,
    ...details,
    words: ageWords(range),
  });
}

const idIn = (value: unknown): string | null => {
  if (typeof value === "string") return value || null;
  if (value && typeof value === "object" && "id" in value) {
    return String((value as { id: unknown }).id) || null;
  }
  return null;
};

const textIn = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

/** Ages of something that has none: read as no rule. */
const AGE_FIELDS_NONE = { from: "", to: "", in: "" };

/** What the check leaves the host to write: fields of the record, and an adult's place with it. */
export interface AgedEntry {
  values: Record<string, unknown>;
  /** The adult who needs a place of their own, taken in this batch (ages/adults.ts). */
  place: string | null;
}

const setting = (values: Record<string, unknown>): AgedEntry => ({ values, place: null });

/**
 * Checks a record that declares `agesOf` as it enters a state it lists, for every actor:
 *
 * - a caller's own: made in one, moved into one, or in one while its person, what it is for or its
 *   day changes;
 * - the host's own only where a person is still being told: a place held while they pay
 *   (`sellable.moves.held`, before any money moves), and a place given to the next on a waitlist
 *   (they were asked when they joined it; a date corrected since is caught, and the next is tried).
 *   What a paid order books or grants was asked when the order started, and is never refused after.
 *
 * A record the import makes is someone moving over, and is not asked.
 *
 * Returns the values the host sets with the write: what someone was let past, emptied once the
 * record is for someone or something else.
 *
 * A record that says who comes with a child (`agesOf.adult`, stage 167) is checked for that next,
 * and again when the adult on it changes. `asPerson`: the host makes it, and it is the Person's own
 * as if they had pressed Book (a place every week).
 */
export async function enforceAgesEntry(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: Mover,
  options: { written: Record<string, unknown>; imported?: boolean; asPerson?: boolean },
): Promise<AgedEntry> {
  const spec = object.agesOf;
  const states = object.states;
  await assertAdultNamed(ctx, object, options.written, after);
  if (!spec || !states || (options.imported && before === null)) return setting({});
  // Someone let past was let past for one thing on one day. When who it is for, what it is for or
  // its day changes, what was kept no longer counts and is taken off the record, unless this very
  // write is a person letting them past again.
  const moved =
    before !== null &&
    [spec.person, spec.of.split(".")[0], spec.on?.split(".")[0]].some(
      (name) => name && String(idIn(before[name]) ?? "") !== String(idIn(after[name]) ?? ""),
    );
  const again = rulesIn(spec.anyway ? options.written[spec.anyway] : null).size > 0;
  const stale = moved && !again;
  const cleared = stale ? anywayCleared(object, spec.anyway) : {};
  const field = states.field;
  const to = textIn(after[field]);
  const from = textIn(before?.[field]);
  if (to === null) return setting(cleared);
  const held = object.sellable?.moves?.held;
  const waiting = object.claims?.waitlist?.state;
  const counts = (state: string | null) =>
    state !== null &&
    (spec.enter.includes(state) ||
      object.claims?.held.includes(state) === true ||
      object.claims?.confirmed.includes(state) === true);
  const reader = pathReader(ctx, object, after);
  const target = targetOf(object, spec.of);
  // A class type in the Trash reads as no ages: its classes are closed to members already, and
  // staff see the class says so.
  const read = async (path: string) => {
    const value = await reader.read(path);
    return value === UNREADABLE ? null : value;
  };
  const adultRule = (from = read): Promise<AdultRule> =>
    readAdultRule(ctx.db, target?.ages ?? AGE_FIELDS_NONE, (name) => from(`${spec.of}.${name}`));
  if (!counts(to)) {
    if (before && counts(from)) {
      const was = pathReader(ctx, object, before);
      await adultLeaves(ctx, object, id, before, by, () =>
        adultRule(async (path) => {
          const value = await was.read(path);
          return value === UNREADABLE ? null : value;
        }),
      );
    }
    return setting(cleared);
  }
  const created = before === null;
  // The adult is there with a child (`as`): the class is not theirs to be the right age for.
  if (spec.adult?.as && after[spec.adult.as] === true) return setting(cleared);
  const past = rulesIn(spec.anyway && !stale ? after[spec.anyway] : null);
  // Who was let past, and by whom, is a person's word: checked whenever the record says so anew.
  const had = rulesIn(spec.anyway ? before?.[spec.anyway] : null);
  if ((moved && again) || [...past].some((rule) => !had.has(rule))) assertPersonLetsPast(ctx);
  const promoted = by === "host" && !created && from !== null && from === waiting && to !== from;
  const adultChanged =
    before !== null &&
    by !== "host" &&
    [spec.adult?.with, spec.adult?.name].some(
      (name) =>
        name &&
        Object.hasOwn(options.written, name) &&
        String(idIn(before[name]) ?? "") !== String(idIn(after[name]) ?? ""),
    );
  let entering = true;
  if (by === "host") {
    const paying = created && (to === held || options.asPerson === true);
    if (!paying && !promoted) return setting(cleared);
  } else if (!created) {
    // Between two states that both hold the place it is the same booking, unless who it is for,
    // what it is for or its day moved.
    const entered = from !== to && spec.enter.includes(to) && (!counts(from) || from === waiting);
    entering = entered || moved;
    if (!entering && !adultChanged) return setting(cleared);
  }
  if (!target?.ages) return setting(cleared);
  const { ages } = target;
  const [youngest, oldest, unit, title] = [
    await read(`${spec.of}.${ages.from}`),
    await read(`${spec.of}.${ages.to}`),
    await read(`${spec.of}.${ages.in}`),
    target.titleField ? await read(`${spec.of}.${target.titleField}`) : null,
  ];
  const personId = idIn(after[spec.person]);
  // Only a visitor's held place has nobody yet; anything else with no person is refused elsewhere.
  if (!personId && to !== held) return setting(cleared);
  const day = async () => {
    const at = spec.on ? textIn(await read(spec.on)) : ctx.now;
    if (at && /^\d{4}-\d{2}-\d{2}$/.test(at)) return at;
    const zone = spec.zone ? textIn(await read(spec.zone)) : null;
    return businessDayAt(ctx.db, at ?? ctx.now, zone && isTimezone(zone) ? zone : null);
  };
  const own = ageRange(youngest, oldest, unit);
  const rule = await adultRule();
  // Everyone it is for is older than that already: no date of birth is asked for it.
  const adultUnder =
    spec.adult && rule.under !== null && !(own?.in === "years" && (own.from ?? 0) >= rule.under)
      ? rule.under
      : null;
  const named = textIn(title) ?? target.label;
  if (entering) await judge(ctx, { personId, title: named, own, past, adultUnder, day });
  const born = adultUnder !== null && personId ? await birthDateOf(ctx.db, personId) : null;
  const aged = await enforceAdult(ctx, {
    object,
    id,
    after,
    by,
    rule: { ...rule, under: adultUnder },
    title: named,
    age: born
      ? {
          thatDay: ageOn(born.birthDate, await day()),
          today: ageOn(born.birthDate, await businessDayAt(ctx.db, ctx.now)),
        }
      : null,
    self: personId !== null && isSelf(ctx, personId),
    name: personId
      ? ((await firstNames(ctx.db, [personId])).get(personId) ?? "This person")
      : "This person",
    past,
    promoted,
    ticks: entering && !promoted,
  });
  return { values: { ...cleared, ...aged.values }, place: aged.place };
}

/** The object a path of one or two relations ends at. */
function targetOf(object: ObjectDefinition, path: string): ObjectDefinition | null {
  let on: ObjectDefinition | undefined = object;
  for (const part of path.split(".")) {
    const to: string | undefined = on?.fields.find((f) => f.name === part)?.options?.to;
    on = to ? getObject(to) : undefined;
  }
  return on ?? null;
}

/**
 * Checks what is being bought against the age of the person who will hold it, today: a plan
 * started or changed to, a pass bought. `past` is what a person on the staff let them past.
 */
export async function enforceAgesPurchase(
  ctx: HandlerContext,
  items: readonly { object: string; id: string }[],
  participantId: string | null,
  past: readonly AgeRule[] = [],
): Promise<void> {
  const seen = new Set<string>();
  for (const item of items) {
    const object = getObject(item.object);
    if (!object?.ages || seen.has(`${item.object}:${item.id}`)) continue;
    seen.add(`${item.object}:${item.id}`);
    const { title, own } = await agesOfRecord(ctx.db, object, item.id);
    await judge(ctx, {
      personId: participantId,
      title,
      own,
      past: new Set(past),
      day: () => businessDayAt(ctx.db, ctx.now),
    });
  }
}

/** A record's title and ages, read as the host: what it says is what the business published. */
export async function agesOfRecord(
  db: Db,
  object: ObjectDefinition,
  id: string,
): Promise<{ title: string; own: AgeRange | null }> {
  return (await agesOfRecords(db, object, [id])).get(id) ?? { title: object.label, own: null };
}

export async function agesOfRecords(
  db: Db,
  object: ObjectDefinition,
  ids: readonly string[],
): Promise<Map<string, { title: string; own: AgeRange | null }>> {
  const { ages } = object;
  if (!ages || !ids.length) return new Map();
  const column = (name: string | undefined) =>
    object.fields.find((f) => f.name === name)?.column ?? null;
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), object))
    .selectAll()
    .where("id", "in", [...new Set(ids)])
    .execute()) as Record<string, unknown>[];
  const value = (row: Record<string, unknown>, name: string | undefined) => {
    const at = column(name);
    return at ? row[at] : null;
  };
  return new Map(
    rows.map((row) => [
      String(row.id),
      {
        title: textIn(value(row, object.titleField)) ?? object.label,
        own: ageRange(value(row, ages.from), value(row, ages.to), value(row, ages.in)),
      },
    ]),
  );
}
