// The transition engine's check (stage 146, ADR 2060): nobody is booked who may not book now. An
// object says its records book a Person (`personRules`); whoever makes one (the customer, staff,
// pack code, an AI, the host moving someone in from a waitlist or making a repeat) is asked, in one
// place, before the write's batch is planned.
//
// Two calls beside `enforceEntry`, in the order the gym app's pieces agreed: a hold first (before
// the object's own windows and the agreements), then the limit on what this one person can book.
// The batch carries `unchangedGuard`, so a hold set between the read and the commit fails it.
//
// A health check (stage 177, ADR 2371) stands apart in one way: nobody is booked past it, by anyone.
// Somebody who may read health answers says the person is OK, and that is on record.
//
// A person on the staff may book anyway (ADR 2041, records/anyway.ts: the shape every such rule
// shares), and these two rules need a reason. Nobody else may: not a customer, an AI, an
// automation, or a tool run a person only approved.
import { PERSON_RULES } from "@composable-os/sdk";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import type { LoggedRefusal } from "../pipeline/audit.ts";
import {
  anywayCleared,
  assertPersonLetsPast,
  isStaffPersonsCall,
  rulesIn,
} from "../records/anyway.ts";
import { type PathReader, pathReader, pathTarget, UNREADABLE } from "../records/windows.ts";
import { isTimezone, loadTimezone } from "../settings.ts";
import { localParts, parseLocalTime } from "../time/local.ts";
import { orgReader } from "../visibility/index.ts";
import { hearsOf } from "./hears.ts";
import {
  type Hears,
  heldThingWords,
  heldWordsNow,
  holdingThese,
  LIMITED_WORDS,
  type PersonLimit,
  type PersonMay,
  personMay,
  type StopReason,
  toldOf,
  unchangedGuard,
} from "./may.ts";
import "./computed.ts";

export const [HELD_RULE, LIMITED_RULE] = PERSON_RULES;

/** A check under way: what `enforceHold` read, for `enforceLimit` and the record. */
export interface PersonCheck {
  personId: string;
  may: PersonMay;
  /** The rules a person on the staff let them past, for this Person. */
  past: ReadonlySet<string>;
}

const textOf = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

/** The Person a write books now, or null when it books nobody (or nobody new). */
export function bookedPerson(
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): string | null {
  const rules = object.personRules;
  const states = object.states;
  if (!rules || !states) return null;
  const claims = object.claims;
  const counts = (state: string | null) =>
    state !== null &&
    (rules.enter.includes(state) ||
      claims?.held.includes(state) === true ||
      claims?.confirmed.includes(state) === true);
  const to = textOf(after[states.field]) ?? states.initial;
  if (!counts(to)) return null;
  const personId = textOf(after[rules.person]);
  if (!personId) return null;
  if (before) {
    const from = textOf(before[states.field]);
    const waiting = claims?.waitlist?.state;
    const taken = from !== null && from === waiting && to !== waiting;
    const was = textOf(before[rules.person]);
    if (counts(from) && !taken && was === personId) return null;
    // A visitor's paid place given its Person: the address could not be refused without saying whose
    // it is, so the purchase stands and staff are told (orders/moves.ts, settle).
    if (!was && from !== null && claims?.held.includes(from)) return null;
  }
  return personId;
}

/** Whether what staff said on the record, when they booked it anyway, was about `personId`. */
function sameKeptPerson(
  object: ObjectDefinition,
  before: Record<string, unknown>,
  personId: string | null,
): boolean {
  const field = object.personRules?.person;
  return field !== undefined && textOf(before[field]) === personId;
}

/** Whether the caller may ask again with a reason: staff, making the record (a change takes none). */
function mayAskAnyway(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
): boolean {
  return Boolean(object.personRules?.anyway) && before === null && isStaffPersonsCall(ctx);
}

/**
 * The rules someone was let past, as this write leaves them. Said now, it is a person's word, and
 * these rules need a reason; said before, it holds for the same Person (a held person put on a
 * waitlist, now moved in). Given to someone else, the record is asked about them afresh.
 */
function rulesPast(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  written: Record<string, unknown>,
): ReadonlySet<string> {
  const kept = object.personRules?.anyway;
  if (!kept) return new Set();
  const same =
    before && sameKeptPerson(object, before, textOf(after[object.personRules?.person ?? ""]));
  const had = same ? rulesIn(before[kept]) : new Set<string>();
  if (!Object.hasOwn(written, kept)) return had;
  const now = rulesIn(written[kept]);
  const added = [...now].filter((rule) => !had.has(rule));
  if (added.length) assertPersonLetsPast(ctx);
  if (
    added.some((rule) => rule === HELD_RULE || rule === LIMITED_RULE) &&
    !textOf(written.anywayReason)?.trim()
  ) {
    throw new ValidationError("Say why you are booking them anyway", {
      field: "anyway.reason",
      rule: "anyway_reason",
    });
  }
  return now;
}

/**
 * Whether someone stopped only from booking ahead (too many missed, stage 164) takes a place on the
 * day itself, where the business lets them: a place, never the waitlist.
 */
async function freeOnTheDay(
  ctx: HandlerContext,
  object: ObjectDefinition,
  after: Record<string, unknown>,
  may: PersonMay,
): Promise<boolean> {
  const setting = object.cancelRule?.tooMany?.sameDay;
  const stopped = may.reasons.filter((r) => r.covers !== "door");
  if (!setting || stopped.some((r) => r.kind !== "missed")) return false;
  if (after[object.states?.field ?? ""] === object.claims?.waitlist?.state) return false;
  const reader = pathReader(orgReader(ctx.db), object, after);
  if ((await reader.setting(setting)) !== true) return false;
  const { at, zone } = await bookedThing(ctx, object, after, reader);
  if (!at) return false;
  const day = (instant: string) => {
    const p = localParts(instant, zone);
    return `${p.year}-${p.month}-${p.day}`;
  };
  return day(at) === day(ctx.now);
}

/**
 * Refuses a write that books someone on hold. Returns what `enforceLimit` goes on with, or null
 * when the write books nobody.
 */
export async function enforceHold(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  { written, imported }: { written: Record<string, unknown>; imported: boolean },
): Promise<PersonCheck | null> {
  // Someone moving over from another system brings the bookings they already have.
  if (imported && before === null) return null;
  const past = rulesPast(ctx, object, before, after, written);
  const personId = bookedPerson(object, before, after);
  if (!personId) return null;
  const may = await personMay(ctx.db, personId, ctx.now);
  const health = may.reasons.some((r) => r.private && r.covers !== "door");
  if (
    !may.book &&
    (health || !past.has(HELD_RULE)) &&
    !(await freeOnTheDay(ctx, object, after, may))
  ) {
    throw await heldRefusal(ctx, personId, may, !health && mayAskAnyway(ctx, object, before));
  }
  if (may.some.length) {
    const held = holdingThese(may, (await bookedThing(ctx, object, after)).what);
    if (held.length) {
      const hears = await hearsOf(ctx, personId);
      const plain = heldThingWords(held, { why: false });
      throw refusal(held, hears, {
        message: heldThingWords(held, hears),
        logged: plain,
        until: null,
        anyway: false,
      });
    }
  }
  ctx.write(unchangedGuard(ctx.db, personId, may.mark));
  return { personId, may, past };
}

/**
 * Refuses a place booked by name (`sellable.people`: an event's ticket) to someone on hold, as a
 * booking of theirs would be. What a health answer keeps them from was refused before this
 * (health/purchase.ts), and nobody is let past it. `past`: what a person on the staff let them past,
 * who gave a reason (orders' `anyway`).
 */
export async function enforceHoldPurchase(
  ctx: HandlerContext,
  objects: readonly string[],
  personId: string | null,
  past: readonly string[] = [],
): Promise<void> {
  if (!personId || !objects.some((name) => getObject(name)?.sellable?.people)) return;
  const may = await personMay(ctx.db, personId, ctx.now);
  if (!may.book && !past.includes(HELD_RULE)) {
    throw await heldRefusal(ctx, personId, may, isStaffPersonsCall(ctx));
  }
  ctx.write(unchangedGuard(ctx.db, personId, may.mark));
}

/**
 * Refuses for somebody on hold, whatever stops them from booking, where what they ask for is no
 * booking: taking a locker themselves (lends/index.ts). Nobody is let past it here.
 */
export async function assertNotHeld(ctx: HandlerContext, personId: string): Promise<void> {
  const may = await personMay(ctx.db, personId, ctx.now);
  if (!may.book) throw await heldRefusal(ctx, personId, may, false);
  ctx.write(unchangedGuard(ctx.db, personId, may.mark));
}

/** The refusal of somebody who may not book at all now. */
async function heldRefusal(
  ctx: HandlerContext,
  personId: string,
  may: PersonMay,
  anyway: boolean,
): Promise<ValidationError> {
  const hears = await hearsOf(ctx, personId);
  return refusal(
    may.reasons.filter((r) => r.covers !== "door"),
    hears,
    {
      message: await heldWordsNow(ctx.db, may, ctx.now, hears),
      // The audit is read by more people than may know why, and by an AI: its row says they are
      // on hold and until when, as anyone else is told, and not the steps, which say what kind.
      logged: await heldWordsNow(ctx.db, may, ctx.now, { why: false }),
      until: may.bookFrom,
      anyway,
    },
  );
}

/** The refusal of a hold: its words for this caller, and plainer ones for its audit row. */
function refusal(
  reasons: readonly StopReason[],
  hears: Required<Hears>,
  said: { message: string; logged: string; until: string | null; anyway: boolean },
): ValidationError {
  const { until } = said;
  const logged: LoggedRefusal | null =
    said.message === said.logged
      ? null
      : { message: said.logged, details: { rule: HELD_RULE, until } };
  return new ValidationError(said.message, {
    rule: HELD_RULE,
    until,
    steps: [...new Set(toldOf(reasons, hears).map((r) => r.step))],
    anyway: said.anyway,
    ...(logged ? { logged } : {}),
  });
}

/** Whether `limit` lets one thing be booked: what it is, and when it starts. */
export function limitAllows(
  limit: PersonLimit,
  booked: { what: readonly { object: string; id: string }[]; at: string | null; zone: string },
): boolean {
  if (
    limit.only.length &&
    !limit.only.some((o) => booked.what.some((w) => w.object === o.object && w.id === o.id))
  ) {
    return false;
  }
  if (!limit.hours.length) return true;
  if (!booked.at) return false;
  const local = localParts(booked.at, booked.zone);
  const weekday = new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay() || 7;
  const minute = local.hour * 60 + local.minute;
  return limit.hours.some((h) => {
    const from = parseLocalTime(h.from);
    const to = h.to === "24:00" ? 1440 : parseLocalTime(h.to);
    return (
      from !== null && to !== null && h.days.includes(weekday) && minute >= from && minute < to
    );
  });
}

/** What a record books: the kinds of thing it is of, when it starts, and the zone that is in. */
export async function bookedThing(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  values: Record<string, unknown>,
  reader: PathReader = pathReader(orgReader(ctx.db), object, values),
): Promise<{ what: { object: string; id: string }[]; at: string | null; zone: string }> {
  const rules = object.personRules;
  const read = async (path: string | undefined) => {
    const value = path ? await reader.read(path) : null;
    return value === UNREADABLE ? null : textOf(value);
  };
  const what: { object: string; id: string }[] = [];
  for (const path of rules?.what ?? []) {
    const id = await read(path);
    const to = pathTarget(object, path);
    if (id && to) what.push({ object: to, id });
  }
  const zone = await read(rules?.zone);
  return {
    what,
    at: await read(rules?.at),
    zone: zone && isTimezone(zone) ? zone : (await loadTimezone(ctx.db)).timezone,
  };
}

/**
 * Refuses a write that books something outside what this one person can book. Gives the values the
 * host sets with the write: what someone was let past, emptied once the record is for someone else.
 */
export async function enforceLimit(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  check: PersonCheck | null,
  written: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const kept = object.personRules?.anyway;
  // Why someone was booked anyway is about them: a record given to another Person does not keep it.
  const stale =
    kept !== undefined &&
    before !== null &&
    rulesIn(written[kept]).size === 0 &&
    rulesIn(before[kept]).size > 0 &&
    !sameKeptPerson(object, before, textOf(after[object.personRules?.person ?? ""]));
  const cleared = stale ? anywayCleared(object, kept) : {};
  if (!check || check.past.has(LIMITED_RULE)) return cleared;
  const limit = check.may.limit;
  if (limit && !limitAllows(limit, await bookedThing(ctx, object, after))) {
    throw new ValidationError(
      isStaffPersonsCall(ctx) ? "This is outside what they can book for now." : LIMITED_WORDS,
      { rule: LIMITED_RULE, until: limit.until, anyway: mayAskAnyway(ctx, object, before) },
    );
  }
  return cleared;
}
