// The transition engine's check (stage 146, ADR 2060): nobody is booked who may not book now. An
// object says its records book a Person (`personRules`); whoever makes one (the customer, staff,
// pack code, an AI, the host moving someone in from a waitlist or making a repeat) is asked, in one
// place, before the write's batch is planned.
//
// Two calls beside `enforceEntry`, in the order the gym app's pieces agreed: a hold first (before
// the object's own windows and the agreements), then the limit on what this one person can book.
// The batch carries `unchangedGuard`, so a hold set between the read and the commit fails it.
//
// A person on the staff may book anyway, with a reason that is kept on the record beside the rule
// they passed (`BookAnyway`, the shape every such rule shares). Nobody else may: not a customer, an
// AI, an automation, or a tool run a person only approved.
import { z } from "zod";
import { ForbiddenError, ValidationError } from "../errors.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import type { LoggedRefusal } from "../pipeline/audit.ts";
import { holdsPermission } from "../principals.ts";
import { type PathReader, pathReader, pathTarget, UNREADABLE } from "../records/windows.ts";
import { isTimezone, loadTimezone } from "../settings.ts";
import { localParts, parseLocalTime } from "../time/local.ts";
import { orgReader } from "../visibility/index.ts";
import {
  heldWordsNow,
  LIMITED_WORDS,
  type PersonLimit,
  type PersonMay,
  personMay,
  unchangedGuard,
} from "./may.ts";
import "./computed.ts";

/** Staff book someone a rule about them would refuse: why, kept on what they book. */
export const bookAnywaySchema = z
  .object({ reason: z.string().trim().max(500).optional() })
  .strict()
  .describe(
    "Book them although a rule about them says no (they are on hold, or it is outside what they " +
      "can book): why, kept on the booking. A person on the staff only; never an AI or a customer.",
  );
export type BookAnyway = z.infer<typeof bookAnywaySchema>;

export const HELD_RULE = "person_on_hold";
export const LIMITED_RULE = "person_limited";

/** A check under way: what `enforceHold` read, for `enforceLimit` and the record. */
export interface PersonCheck {
  personId: string;
  may: PersonMay;
  passed: string[];
  reason: string | null;
}

interface EntryOptions {
  imported?: boolean | undefined;
  anyway?: BookAnyway | undefined;
}

const textOf = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

/** The Person a write books now, or null when it books nobody (or nobody new). */
function bookedPerson(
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

/** Whether this call is a person on the staff acting themselves. */
function byStaffThemselves(ctx: HandlerContext): boolean {
  // A customer's write runs under the host's view: it is theirs, and has no staff member.
  if ((ctx.onBehalfOf ?? ctx.principal).kind !== "staff" || ctx.markStanding === "ai") return false;
  if (ctx.actor === "human") return true;
  return ctx.actor === "extension" && ctx.extension?.tool?.calledBy?.actor === "human";
}

/** Whether the caller may read why: the person (or their guardian), or staff with `people:hold`. */
function seesWhy(ctx: HandlerContext): boolean {
  const caller = ctx.onBehalfOf ?? ctx.principal;
  if (caller.kind === "customer") return true;
  return byStaffThemselves(ctx) && holdsPermission(ctx.user, ctx.permissionGrants, "people:hold");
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
  return Boolean(object.personRules?.anyway) && before === null && byStaffThemselves(ctx);
}

/** Goes past `rule` when the call may and says why; else throws `refusal`. */
function passOrRefuse(
  ctx: HandlerContext,
  object: ObjectDefinition,
  check: PersonCheck,
  rule: string,
  before: Record<string, unknown> | null,
  anyway: BookAnyway | undefined,
  refusal: () => ValidationError,
): void {
  const kept = object.personRules?.anyway;
  // Staff already decided it for this record and this Person (a held person put on a waitlist, now
  // moved in). Given to someone else, the record is asked about them afresh.
  const earlier =
    kept && before && sameKeptPerson(object, before, check.personId)
      ? textOf(before[kept.rules])?.split(" ")
      : undefined;
  if (earlier?.includes(rule)) return;
  if (!anyway || !kept) throw refusal();
  if (!byStaffThemselves(ctx)) {
    throw new ForbiddenError("Only a person on the staff can book them anyway", { rule });
  }
  const reason = anyway.reason?.trim();
  if (!reason) {
    throw new ValidationError("Say why you are booking them anyway", {
      field: "anyway.reason",
      rule: "anyway_reason",
    });
  }
  check.passed.push(rule);
  check.reason = reason.slice(0, 500);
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
  { imported, anyway }: EntryOptions = {},
): Promise<PersonCheck | null> {
  // Someone moving over from another system brings the bookings they already have.
  if (imported && before === null) return null;
  const personId = bookedPerson(object, before, after);
  if (!personId) return null;
  const may = await personMay(ctx.db, personId, ctx.now);
  const check: PersonCheck = { personId, may, passed: [], reason: null };
  if (!may.book) {
    const why = seesWhy(ctx);
    const message = await heldWordsNow(ctx.db, may, ctx.now, why);
    // The audit is read by more people than may know why, and by an AI: its row says they are on
    // hold and until when, as anyone else is told, and not the steps, which say what kind it is.
    const logged: LoggedRefusal | null = why
      ? {
          message: await heldWordsNow(ctx.db, may, ctx.now, false),
          details: { rule: HELD_RULE, until: may.bookFrom },
        }
      : null;
    passOrRefuse(
      ctx,
      object,
      check,
      HELD_RULE,
      before,
      anyway,
      () =>
        new ValidationError(message, {
          rule: HELD_RULE,
          until: may.bookFrom,
          steps: why
            ? [...new Set(may.reasons.filter((r) => r.covers !== "door").map((r) => r.step))]
            : [],
          anyway: mayAskAnyway(ctx, object, before),
          ...(logged ? { logged } : {}),
        }),
    );
  }
  ctx.write(unchangedGuard(ctx.db, personId, may.mark));
  return check;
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
 * Refuses a write that books something outside what this one person can book, and gives what the
 * record keeps when staff booked it anyway.
 */
export async function enforceLimit(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  check: PersonCheck | null,
  anyway?: BookAnyway,
): Promise<Record<string, unknown>> {
  const kept = object.personRules?.anyway;
  // Why someone was booked anyway is about them: a record given to another Person does not keep it.
  const stale =
    kept && before && (before[kept.reason] || before[kept.rules])
      ? !sameKeptPerson(object, before, textOf(after[object.personRules?.person ?? ""]))
      : false;
  const cleared = kept && stale ? { [kept.reason]: null, [kept.rules]: null } : {};
  if (!check) return cleared;
  const limit = check.may.limit;
  if (limit && !limitAllows(limit, await bookedThing(ctx, object, after))) {
    passOrRefuse(
      ctx,
      object,
      check,
      LIMITED_RULE,
      before,
      anyway,
      () =>
        new ValidationError(
          byStaffThemselves(ctx) ? "This is outside what they can book for now." : LIMITED_WORDS,
          {
            rule: LIMITED_RULE,
            until: limit.until,
            anyway: mayAskAnyway(ctx, object, before),
          },
        ),
    );
  }
  return kept && check.passed.length
    ? { [kept.reason]: check.reason, [kept.rules]: check.passed.join(" ") }
    : cleared;
}
