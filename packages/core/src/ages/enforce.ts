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
import { homeOf } from "../locations/home.ts";
import { byLocationFields, everyValue } from "../locations/values.ts";
import type { HandlerContext } from "../operation.ts";
import { entryAsked, idIn, textIn } from "../records/entry-asked.ts";
import { callerOf, type Mover } from "../records/transitions.ts";
import { pathReader, UNREADABLE } from "../records/windows.ts";
import { isTimezone, loadGeneralSettings } from "../settings.ts";
import { orgReader, type Reader, visibleSource } from "../visibility/index.ts";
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
export async function savedName(db: Db, personId: string): Promise<string | null> {
  const row = await db
    .selectFrom("core_person")
    .select(["given_name", "display_name"])
    .where("id", "=", personId)
    .executeTakeFirst();
  if (!row) return null;
  return row.given_name?.trim() || row.display_name?.trim() || "This person";
}

/** Whether the caller is the person asked about: they are told "you", not their name. */
export function isSelf(ctx: HandlerContext, personId: string): boolean {
  const caller = callerOf(ctx);
  return caller.kind === "customer" && caller.personId === personId;
}

async function judge(ctx: HandlerContext, asked: Asked): Promise<void> {
  const { joinFrom } = await loadAgeSettings(ctx.db);
  const force = agesInForce(asked.own, joinFrom);
  if (!force) return;
  const { range } = force;
  const details = { title: asked.title, from: range.from, to: range.to, unit: range.in };
  const forWhom = `${asked.title} is for ${agePhrase(range)}.`;
  const { personId } = asked;
  if (!personId) {
    const visitor = callerOf(ctx).kind === "public";
    throw new ValidationError(
      visitor
        ? `${forWhom} Sign in to carry on: we need a date of birth first.`
        : `${forWhom} That address belongs to more than one person: merge them first.`,
      { rule: "birth_date_needed", signIn: visitor, ...details, words: ageWords(range) },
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
          words: ageWords(range),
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
        words: ageWords(range),
      },
    );
  }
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

/**
 * Checks a record that declares `agesOf` as it enters a state it lists, for every actor, at the
 * moments `entryAsked` gives (records/entry-asked.ts).
 *
 * Returns the values the host sets with the write: what someone was let past, emptied once the
 * record is for someone or something else.
 */
export async function enforceAgesEntry(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: Mover,
  options: { written: Record<string, unknown>; imported?: boolean },
): Promise<Record<string, unknown>> {
  const { asked, past, cleared } = entryAsked(ctx, object, before, after, by, options);
  const spec = object.agesOf;
  if (!asked || !spec) return cleared;
  const reader = pathReader(ctx, object, after);
  const target = targetOf(object, spec.of);
  if (!target?.ages) return cleared;
  const { ages } = target;
  // A class type in the Trash reads as no ages: its classes are closed to members already, and
  // staff see the class says so.
  const read = async (path: string) => {
    const value = await reader.read(path);
    return value === UNREADABLE ? null : value;
  };
  const [youngest, oldest, unit, title] = [
    await read(`${spec.of}.${ages.from}`),
    await read(`${spec.of}.${ages.to}`),
    await read(`${spec.of}.${ages.in}`),
    target.titleField ? await read(`${spec.of}.${target.titleField}`) : null,
  ];
  await judge(ctx, {
    personId: idIn(after[spec.person]),
    title: textIn(title) ?? target.label,
    own: ageRange(youngest, oldest, unit),
    past,
    day: () => dayOfEntry(ctx, object, after),
  });
  return cleared;
}

/** The day a record that declares `agesOf` asks an age on: the class's, in the class's own zone. */
export async function dayOfEntry(
  ctx: Reader & Pick<HandlerContext, "now">,
  object: ObjectDefinition,
  after: Record<string, unknown>,
): Promise<string> {
  const spec = object.agesOf;
  const reader = pathReader(ctx, object, after);
  const read = async (path: string) => {
    const value = await reader.read(path);
    return value === UNREADABLE ? null : textIn(value);
  };
  const at = spec?.on ? await read(spec.on) : ctx.now;
  if (at && /^\d{4}-\d{2}-\d{2}$/.test(at)) return at;
  const zone = spec?.zone ? await read(spec.zone) : null;
  return businessDayAt(ctx.db, at ?? ctx.now, zone && isTimezone(zone) ? zone : null);
}

/** The object a path of one or two relations ends at. */
export function targetOf(object: ObjectDefinition, path: string): ObjectDefinition | null {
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
    // A location with ages of its own: the one they call home (ADR 2280).
    const at = differsByLocation(object) ? await homeOf(ctx.db, participantId) : null;
    const { title, own } = await agesOfRecord(ctx.db, object, item.id, at);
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
  location: string | null = null,
): Promise<{ title: string; own: AgeRange | null }> {
  return (
    (await agesOfRecords(db, object, [id], location)).get(id) ?? { title: object.label, own: null }
  );
}

/** Whether an object's ages can differ at a location (ADR 2280). */
export function differsByLocation(object: ObjectDefinition): boolean {
  const { ages } = object;
  return (
    ages !== undefined && byLocationFields(object).some((f) => Object.values(ages).includes(f))
  );
}

/** Records' ages, as they are at `location` where it has its own. */
export async function agesOfRecords(
  db: Db,
  object: ObjectDefinition,
  ids: readonly string[],
  location: string | null = null,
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
  const own = new Map(
    (location && differsByLocation(object) ? await everyValue(db, object.name, ids) : [])
      .filter((v) => v.location === location)
      .map((v) => [`${v.record}:${v.field}`, v.value]),
  );
  const value = (row: Record<string, unknown>, name: string | undefined) => {
    const here = own.get(`${String(row.id)}:${name}`);
    if (here !== undefined) return here;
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
