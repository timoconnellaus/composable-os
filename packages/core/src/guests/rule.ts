// Whether a member may bring somebody, and what it costs (stage 181, ADRs 2410 and 2411). One answer
// for the member's app, the desk, the guest's own link and the door.
//
// What is refused is said in this order: guests are off, the member is on hold or has no plan that
// may, the thing takes no guests, the guest themselves (on hold, too young, booked already), how
// often they have come, how many at a time, and what is left to pay with.
//
// The counts are held by the write. Guests are booked one at a time (a lock), and the batch counts
// again once it has it, by the database's own `core_same_people`, so two members who bring the same
// friend at once never both get their last visit.
import type { CoreDatabase, CoreGuestVisitTable } from "@composable-os/db";
import { ageWords, withinAges } from "@composable-os/sdk";
import { type CompiledQuery, type Kysely, type RawBuilder, type Selectable, sql } from "kysely";
import { ageOn } from "../ages/dates.ts";
import { agesOfRecord } from "../ages/enforce.ts";
import { birthDateOf } from "../ages/store.ts";
import { payOptions } from "../allowance/records.ts";
import { codesOf, codesOfPerson, type Given, peopleTyped } from "../customers/same-person.ts";
import { bookedBetween } from "../door/booked.ts";
import { OperationError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { refusalFor } from "../needs/enforce.ts";
import { askedItems, needFacts, needsOfRecords } from "../needs/facts.ts";
import type { HandlerContext } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { hearsOf } from "../person-stops/hears.ts";
import { heldWordsNow, personMay, unchangedGuard } from "../person-stops/may.ts";
import { getsInUnbooked, heldAt, heldPasses } from "./plans.ts";
import { type GuestSettings, planRule, type SameLimits } from "./settings.ts";
import { guestPlace, type Target } from "./target.ts";

type Db = Kysely<CoreDatabase>;
export type GuestVisit = Selectable<CoreGuestVisitTable>;
/** What the codes of a guest's details are kept for. */
export const GUEST_CODES = "guest";
/** The states of a visit that count: booked, and come. */
export const COUNTS = ["coming", "came"] as const;

/** Every rule a refusal here can carry. Staff may let them past those in `GUEST_PAST`. */
export const GUEST_PAST = [
  "guest_plan",
  "guest_thing",
  "guest_age",
  "guest_needs",
  "guest_times",
  "guest_at_once",
  "guest_cost",
] as const;
export type GuestPast = (typeof GUEST_PAST)[number];

export interface Cost {
  pay: "free" | "pass" | "price" | "none" | "room";
  /** Minor units, for `price`. */
  amount: number | null;
  currency: string | null;
  /** For `free`: which plan's, how many are left with this one used, and of how many. */
  free: { plan: string; left: number; of: number; per: "month" | "year" } | null;
  /** For `pass`. */
  pass: { object: string; id: string; title: string; left: number | null } | null;
}

export const refuse = (rule: string, message: string, more: Record<string, unknown> = {}) =>
  new ValidationError(message, { rule, ...more });

/** "once", "twice", "3 times". */
export const timesWords = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

// --- Counting ------------------------------------------------------------------------------------

export interface Same {
  /** Their Person, when there is one. */
  personId: string | null;
  /** Others on file who could be them, and what they gave, as codes. */
  people: readonly string[];
  codes: readonly string[];
}

/** Who a guest is, from their Person and what was typed for them. */
export async function sameAs(
  db: Db,
  personId: string | null,
  given: Given,
  kept: readonly string[] = [],
): Promise<Same> {
  const held = personId ? await birthDateOf(db, personId) : null;
  const birthDate = held?.birthDate ?? given.birthDate ?? null;
  const [people, typed, own] = await Promise.all([
    peopleTyped(db, { ...given, birthDate }),
    codesOf(GUEST_CODES, {
      emails: given.email ? [given.email] : [],
      mobiles: given.mobile ? [given.mobile] : [],
      name: given.name ?? null,
      birthDate,
    }),
    personId ? codesOfPerson(db, GUEST_CODES, personId, birthDate) : [],
  ]);
  return { personId, people, codes: [...new Set([...kept, ...typed, ...own])] };
}

const list = (values: readonly string[]) =>
  sql`CAST(ARRAY[${values.length ? sql.join([...values]) : sql`NULL`}] AS text[])`;

/** As SQL, on `g`: a visit that counts, of anybody who is `same`. */
function theirs(same: Same): RawBuilder<boolean> {
  const people = same.people.length ? sql`OR g.person_id = ANY(${list(same.people)})` : sql``;
  const codes = same.codes.length ? sql`OR jsonb_exists_any(g.codes, ${list(same.codes)})` : sql``;
  return sql<boolean>`g.state IN ('coming', 'came') AND (${
    same.personId
      ? sql`g.person_id IN (SELECT s.person_id FROM core_same_people(${same.personId}) s)`
      : sql`false`
  } ${people} ${codes})`;
}

export type Period = "month" | "year" | "ever";
interface Limit {
  period: Period;
  most: number;
  /** Only visits of this class type or room. */
  thing: { object: string; id: string; title: string } | null;
}

/** The limits on one person for this, the gym's and the thing's own. */
export function limitsFor(
  settings: GuestSettings,
  thing: { object: string; id: string; title: string } | null,
): Limit[] {
  const own = thing
    ? (settings.things.find((t) => t.object === thing.object && t.id === thing.id)?.same ?? null)
    : null;
  const of = (same: SameLimits | null, at: Limit["thing"]) =>
    (["ever", "year", "month"] as const).flatMap((period) => {
      const most = same?.[period];
      return most ? [{ period, most, thing: at }] : [];
    });
  return [...of(own, thing), ...of(settings.same, null)];
}

/** As SQL, on `g`: within the limit's time around `day`, and of what it is for. */
function within(limit: Limit, day: string, except: string | null): RawBuilder<boolean> {
  const at = sql`CAST(${day} AS date)`;
  const when =
    limit.period === "month"
      ? sql`g.day >= date_trunc('month', ${at}) AND g.day < date_trunc('month', ${at}) + interval '1 month'`
      : limit.period === "year"
        ? sql`g.day > ${at} - interval '1 year' AND g.day < ${at} + interval '1 year'`
        : sql`true`;
  const what = limit.thing
    ? sql`AND g.thing_type = ${limit.thing.object} AND g.thing_id = ${limit.thing.id}`
    : sql``;
  return sql<boolean>`${when} ${what} ${except ? sql`AND g.id <> ${except}` : sql``}`;
}

async function count(db: Db, where: RawBuilder<boolean>): Promise<number> {
  const { rows } = await sql<{ n: number }>`SELECT count(*) AS n FROM core_guest_visit g
    WHERE ${where}`.execute(db);
  return Number(rows[0]?.n ?? 0);
}

/** The first limit somebody is at, with how often they have come. */
export async function limitReached(
  db: Db,
  settings: GuestSettings,
  same: Same,
  on: { day: string; thing: Target["thing"]; except?: string | null; before?: GuestVisit },
): Promise<{ limit: Limit; times: number } | null> {
  for (const limit of limitsFor(settings, on.thing)) {
    // At the door only the visits before this one count: one booked for later took none from it.
    const earlier = on.before
      ? sql`AND (g.starts_at, g.id) < (CAST(${on.before.starts_at} AS timestamptz), ${on.before.id})`
      : sql``;
    const times = await count(
      db,
      sql<boolean>`${theirs(same)} AND ${within(limit, on.day, on.except ?? null)} ${earlier}`,
    );
    if (times >= limit.most) return { limit, times };
  }
  return null;
}

/** "Tom has been 3 times this year. Tom can join, or buy a visit." With no name, to themselves. */
export function timesSaid(
  name: string | null,
  { limit, times }: { limit: Limit; times: number },
): string {
  const where = limit.thing ? ` to ${limit.thing.title}` : "";
  const when =
    limit.period === "month" ? " this month" : limit.period === "year" ? " this year" : "";
  const who = name ?? "You";
  const as = limit.period === "ever" ? " as a guest" : "";
  return `${who} ${name ? "has" : "have"} been${where} ${timesWords(times)}${when}${as}. ${who} can join, or buy a visit.`;
}

// --- The check -----------------------------------------------------------------------------------

export interface Asked {
  memberId: string;
  /** The member's first name, for staff; null when they are asking for themselves. */
  memberName: string | null;
  guest: { name: string; same: Same; known: boolean };
  target: Target;
  settings: GuestSettings;
  /** The rules a person on the staff let them past. */
  past: ReadonlySet<string>;
}

/** What the write holds to, once its lock is taken. */
export interface Judged {
  cost: Cost;
  /** The statements that count again in the batch, for the visit `id`. */
  guards: (id: string, guestId: string) => CompiledQuery[];
}

/** Judges bringing one person to one thing. Throws the first that stops it. */
export async function judge(ctx: HandlerContext, asked: Asked): Promise<Judged> {
  const { settings, target, past, guest, memberId } = asked;
  const { cost, atOnce, stays } = await judgeMember(ctx, asked);
  const at = target.thing;
  if (guest.same.personId === memberId) {
    throw refuse("guest_self", "That's the same person. Bring somebody else.");
  }
  stays.push(...(await judgeGuest(ctx, asked)));
  const then = await bookedThen(ctx.db, guest.same, target, null);
  if (then.length) {
    // Whoever else brings them is not said to a member: only that this time can't be.
    throw refuse(
      "guest_booked",
      asked.memberName !== null
        ? `${guest.name} is somebody's guest then already.`
        : then.every((visit) => visit.member_id === memberId)
          ? `You're already bringing ${guest.name} then.`
          : `${guest.name} can't come as a guest then. Pick another time, or ask us.`,
      { name: guest.name },
    );
  }
  if (!past.has("guest_times")) {
    const reached = await limitReached(ctx.db, settings, guest.same, {
      day: target.day,
      thing: at,
    });
    if (reached) {
      throw refuse("guest_times", timesSaid(guest.name, reached), {
        times: reached.times,
        most: reached.limit.most,
        period: reached.limit.period,
        name: guest.name,
      });
    }
  }
  return {
    cost,
    guards: (id, guestId) => [
      ...stays,
      onceThen(ctx.db, { ...guest.same, personId: guestId }, target, id),
      ...(past.has("guest_times")
        ? []
        : limitsFor(settings, at).map((limit) =>
            guard(
              ctx.db,
              id,
              limit.most,
              sql<boolean>`${theirs({ ...guest.same, personId: guestId })}
                AND ${within(limit, target.day, id)}`,
            ),
          )),
      ...(past.has("guest_at_once")
        ? []
        : [guard(ctx.db, id, atOnce, together(memberId, target, id))]),
      ...(cost.free
        ? [
            guard(
              ctx.db,
              id,
              cost.free.of,
              freeUsed(memberId, cost.free.plan, cost.free.per, target.day, id),
            ),
          ]
        : []),
      ...(target.host && target.people !== null
        ? [guard(ctx.db, id, target.people - 1, inside(target.host, id))]
        : []),
    ],
  };
}

/** The member's own part: whether they may bring anybody to this, and what it costs them. */
export async function judgeMember(
  ctx: HandlerContext,
  asked: Pick<Asked, "memberId" | "memberName" | "target" | "settings" | "past">,
): Promise<{ cost: Cost; atOnce: number; stays: CompiledQuery[] }> {
  const { settings, target, past, memberId, memberName } = asked;
  if (!settings.on) throw refuse("guests_off", "Guests can't be brought here.");
  const may = await personMay(ctx.db, memberId, ctx.now);
  if (!may.book || !may.comeIn) {
    const hears = await hearsOf(ctx, memberId);
    throw refuse("on_hold", await heldWordsNow(ctx.db, may, ctx.now, hears), { anyway: false });
  }
  const stays = [unchangedGuard(ctx.db, memberId, may.mark)];
  const held = await heldAt(ctx, memberId, target.startsAt);
  const plans = [...new Set(held.map((one) => one.plan))].map((key) => planRule(settings, key));
  const bringing = plans.filter((plan) => plan.may);
  if (!bringing.length && !past.has("guest_plan")) {
    throw refuse(
      "guest_plan",
      plans.length
        ? memberName
          ? `${memberName}'s plan doesn't let them bring a guest.`
          : "Your plan doesn't let you bring a guest."
        : memberName
          ? `${memberName} needs a plan or a pass to bring a guest.`
          : "You need a plan or a pass to bring a guest.",
    );
  }
  // A visit the member could not make themselves would stop them both at the door.
  if (
    !target.booked &&
    !past.has("guest_plan") &&
    !(await getsInUnbooked(ctx, held, target.location)) &&
    !(await bookedBetween(ctx, memberId, target.startsAt, target.endsAt, target.location)).length
  ) {
    throw refuse(
      "guest_plan",
      memberName
        ? `${memberName}'s plan gets them in for what they have booked. Book ${memberName} into something first, then their guest.`
        : "Your plan gets you in for what you have booked. Book something first, then bring somebody to it.",
    );
  }
  const thing = target.thing;
  const own = thing && settings.things.find((t) => t.object === thing.object && t.id === thing.id);
  if ((own ? !own.may : !thing && !settings.visits) && !past.has("guest_thing")) {
    throw refuse(
      "guest_thing",
      thing ? `Guests can't come to ${thing.title}.` : "A guest needs a class or a room booked.",
    );
  }
  const most = bringing.flatMap((plan) => plan.atOnce ?? settings.atOnce);
  const atOnce = Math.max(...(most.length ? most : [settings.atOnce]));
  if (!past.has("guest_at_once")) {
    const already = await count(ctx.db, together(memberId, target, null));
    if (already >= atOnce) {
      throw refuse(
        "guest_at_once",
        `${memberName ? `${memberName} can` : "You can"} bring ${atOnce === 1 ? "one guest" : `${atOnce} guests`} at a time.`,
        { most: atOnce },
      );
    }
  }
  if (target.host && target.people !== null) {
    const named = await count(ctx.db, inside(target.host, null));
    if (named >= target.people - 1) {
      throw refuse(
        "guest_room",
        target.people === 1
          ? "This booking is for 1. Book it for 2 to bring somebody."
          : `This booking is for ${target.people}, and everybody has been named.`,
        { people: target.people },
      );
    }
  }
  return { cost: await costFor(ctx, asked, bringing), atOnce, stays };
}

/** The guest's own part. A stranger's record is never spoken of: only somebody they brought before. */
async function judgeGuest(ctx: HandlerContext, asked: Asked): Promise<CompiledQuery[]> {
  const { guest, target, settings, past } = asked;
  const { personId } = guest.same;
  const staff = asked.memberName !== null;
  if (!personId) return [];
  const neutral = () =>
    refuse("guest_refused", `${guest.name} can't be booked as a guest. Ask us.`, {
      name: guest.name,
    });
  const may = await personMay(ctx.db, personId, ctx.now);
  if (!may.book || !may.comeIn) {
    if (!staff) throw neutral();
    const hears = await hearsOf(ctx, personId);
    throw refuse("on_hold", await heldWordsNow(ctx.db, may, ctx.now, hears), { anyway: false });
  }
  try {
    await guestFits(ctx, personId, target, settings, past, guest.name);
  } catch (error) {
    if (staff || guest.known || !(error instanceof OperationError)) throw error;
    throw neutral();
  }
  return [unchangedGuard(ctx.db, personId, may.mark)];
}

/** Old enough, and with what it needs first. With no date of birth held, they are asked on their link. */
export async function guestFits(
  ctx: HandlerContext,
  personId: string,
  target: Pick<Target, "thing" | "day" | "location">,
  settings: GuestSettings,
  past: ReadonlySet<string>,
  name: string,
  /** The date they give now, where none is held. */
  given?: string | null,
): Promise<void> {
  const born = (await birthDateOf(ctx.db, personId))?.birthDate ?? given ?? null;
  const age = born ? ageOn(born, target.day) : null;
  if (age !== null && !past.has("guest_age")) assertOldEnough(age, settings, name);
  const thing = target.thing && getObject(target.thing.object);
  if (!thing || !target.thing) return;
  if (age !== null && !past.has("guest_age")) {
    const { own } = await agesOfRecord(ctx.db, thing, target.thing.id, target.location);
    if (own && born && !withinAges(own, ageOn(born, target.day, own.in))) {
      throw refuse("guest_age", `${target.thing.title} is for ages ${ageWords(own)}.`, { name });
    }
  }
  const asks = (await needsOfRecords(ctx.db, thing, [target.thing.id])).get(target.thing.id);
  if (!asks?.needs || past.has("guest_needs") || !askedItems(asks.needs).length) return;
  const refusal = await refusalFor(
    ctx,
    await needFacts(ctx.db, [asks.needs], [personId], target.day),
    {
      title: asks.title,
      needs: asks.needs,
      who: { personId, name, self: false },
      age: async () => age,
    },
  );
  if (refusal && refusal.rule !== "birth_date_needed") {
    throw refuse("guest_needs", refusal.message, { name });
  }
}

export function assertOldEnough(age: number, settings: GuestSettings, name: string): void {
  if (settings.youngest === null || age >= settings.youngest) return;
  throw refuse("guest_age", `Guests are ${settings.youngest} and over.`, {
    name,
    from: settings.youngest,
  });
}

// --- What it costs -------------------------------------------------------------------------------

/** What it costs: a free one, a visit of a pass, then the price. */
async function costFor(
  ctx: HandlerContext,
  asked: Pick<Asked, "memberId" | "target" | "settings" | "past">,
  plans: readonly ReturnType<typeof planRule>[],
): Promise<Cost> {
  const { settings, target, memberId, past } = asked;
  const none: Cost = { pay: "none", amount: null, currency: null, free: null, pass: null };
  // The room's own price is for everybody it is booked for.
  if (target.people !== null && settings.price !== "no") return { ...none, pay: "room" };
  for (const plan of plans) {
    if (!plan.free) continue;
    const used = await count(ctx.db, freeUsed(memberId, plan.plan, plan.per, target.day, null));
    if (used < plan.free) {
      return {
        ...none,
        pay: "free",
        free: { plan: plan.plan, left: plan.free - used - 1, of: plan.free, per: plan.per },
      };
    }
  }
  const pass = await payingPass(ctx, memberId, target, settings);
  if (pass) return { ...none, pay: "pass", pass };
  if (settings.price === "none") return none;
  if (settings.price !== "no") {
    const currency = await loadOrderCurrency(ctx.db);
    const casual = settings.price === "casual" ? await target.casual() : null;
    const amount = settings.price === "casual" && target.booked ? casual : settings.amount;
    if (amount === 0) return none;
    if (amount && currency) return { ...none, pay: "price", amount, currency };
  }
  if (past.has("guest_cost")) return none;
  const had = plans.some((plan) => plan.free);
  throw refuse(
    "guest_cost",
    settings.price === "no"
      ? had
        ? "The free guest visits are used up."
        : "This plan has no guest visits."
      : "There is no price for a guest yet. Message us.",
  );
}

/** The member's pass a visit is taken from: one the business chose, that could pay for this. */
async function payingPass(
  ctx: HandlerContext,
  memberId: string,
  target: Target,
  settings: GuestSettings,
): Promise<Cost["pass"]> {
  if (!settings.passes.length) return null;
  const held = await heldPasses(ctx, memberId, target);
  const chosen = held.filter((pass) => settings.passes.includes(pass.plan));
  if (!chosen.length) return null;
  if (target.booked && target.what) {
    const { options } = await payOptions(
      ctx,
      target.booked,
      guestPlace(target, memberId, memberId),
    );
    const can = options.find(
      (o) =>
        o.reason === null && chosen.some((pass) => pass.object === o.object && pass.id === o.id),
    );
    const pass = chosen.find((one) => one.object === can?.object && one.id === can?.id);
    return pass && can
      ? {
          object: pass.object,
          id: pass.id,
          title: pass.title,
          left: can.left === null ? null : can.left - 1,
        }
      : null;
  }
  const pass = chosen.find((one) => one.left === null || one.left > 0);
  return pass
    ? {
        object: pass.object,
        id: pass.id,
        title: pass.title,
        left: pass.left === null ? null : pass.left - 1,
      }
    : null;
}

// --- As SQL --------------------------------------------------------------------------------------

/** A member's visits that are on at the same time as this one. */
const together = (
  memberId: string,
  at: Pick<Target, "startsAt" | "endsAt">,
  except: string | null,
) =>
  sql<boolean>`g.member_id = ${memberId} AND g.state IN ('coming', 'came')
    AND g.starts_at < CAST(${at.endsAt} AS timestamptz)
    AND g.ends_at > CAST(${at.startsAt} AS timestamptz)
    ${except ? sql`AND g.id <> ${except}` : sql``}`;

type Then = Pick<Target, "startsAt" | "endsAt">;

/** As SQL, on `g`: a visit of theirs that is on at the same time, whoever brings them. */
const theirsThen = (same: Same, at: Then, except: string | null) =>
  sql<boolean>`${theirs(same)} AND g.starts_at < CAST(${at.endsAt} AS timestamptz)
    AND g.ends_at > CAST(${at.startsAt} AS timestamptz)
    ${except ? sql`AND g.id <> ${except}` : sql``}`;

/** Their other visits that are on at the same time: one person comes once. */
export const bookedThen = async (db: Db, same: Same, at: Then, except: string | null) =>
  (
    await sql<{ member_id: string | null }>`SELECT g.member_id FROM core_guest_visit g
      WHERE ${theirsThen(same, at, except)} LIMIT 20`.execute(db)
  ).rows;

/** The same, counted by the batch. */
export const onceThen = (db: Db, same: Same, at: Then, id: string): CompiledQuery =>
  guard(db, id, 1, theirsThen(same, at, id));

/** The free ones of a plan a member has used in the calendar month or year of a day. */
function freeUsed(
  memberId: string,
  plan: string,
  per: "month" | "year",
  day: string,
  except: string | null,
) {
  const unit = sql.lit(per);
  return sql<boolean>`g.member_id = ${memberId} AND g.pay = 'free' AND g.plan_id = ${plan}
    AND g.state IN ('coming', 'came')
    AND date_trunc(${unit}, g.day) = date_trunc(${unit}, CAST(${day} AS date))
    ${except ? sql`AND g.id <> ${except}` : sql``}`;
}

/** How many free ones a plan has left in the month or year of a day. */
export const freeLeft = async (
  db: Db,
  memberId: string,
  plan: { plan: string; free: number; per: "month" | "year" },
  day: string,
) => Math.max(plan.free - (await count(db, freeUsed(memberId, plan.plan, plan.per, day, null))), 0);

/** Those named on one booking of a room. */
const inside = (host: { object: string; id: string }, except: string | null) =>
  sql<boolean>`g.host_type = ${host.object} AND g.host_id = ${host.id}
    AND g.booking_id IS NULL AND g.state IN ('coming', 'came')
    ${except ? sql`AND g.id <> ${except}` : sql``}`;

/** Guests are booked one at a time: what the batch counts after this is there to count. */
export const guestLock = (db: Db): CompiledQuery =>
  sql`SELECT pg_advisory_xact_lock(hashtextextended('core_guest_visit', 0))`.compile(db);

/** A guard row: the batch fails when `where` finds `most` or more once it runs. */
function guard(db: Db, id: string, most: number, where: RawBuilder<boolean>): CompiledQuery {
  return sql`INSERT INTO core_limit_guard (object_type, record_id, rule, most, others)
    SELECT 'guest', CAST(${id} AS text), 'at_once', CAST(${most} AS bigint), count(*)
    FROM core_guest_visit g WHERE ${where}`.compile(db);
}

/** Counts a guest again in the batch, once more is known of who they are (their own link). */
export const countAgain = (
  db: Db,
  settings: GuestSettings,
  visit: GuestVisit,
  same: Same,
  thing: Target["thing"],
): CompiledQuery[] =>
  limitsFor(settings, thing).map((limit) =>
    guard(
      db,
      visit.id,
      limit.most,
      sql<boolean>`${theirs(same)} AND ${within(limit, visit.day, visit.id)}`,
    ),
  );
