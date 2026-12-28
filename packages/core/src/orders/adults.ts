// An adult with a young child at something booked by name (stage 183, ADRs 2270 and 2433). The rule is
// what is bought's own, and where it leaves one empty the business's, as it is for a class
// (ages/adults.ts). Nobody is named here: who is coming is already on the booking, so it is counted
// over everybody one buyer has booked in to the same thing.
//
// - Under the age set, a child has a place only with an adult: the buyer and each guest they bring.
//   Where the adult "just stays", the buyer is with them whether or not they have a place.
// - One adult brings so many of them.
// - Where the adult needs a place, theirs isn't given up while a child would be left without one.
//
// What is read here is asked again as the batch commits (`core_limit_guard`), so two bookings at once
// cannot pass it.
import { type CompiledQuery, sql } from "kysely";
import { type AdultRule, adultRulesOf, firstNames } from "../ages/adults.ts";
import { ageOn } from "../ages/dates.ts";
import { birthDateOf, businessDayAt } from "../ages/store.ts";
import { isMinor, peopleFacts } from "../agreements/due.ts";
import { ConflictError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { callerOf } from "../records/transitions.ts";
import { bookedAt, bookedBy, type LinePerson } from "./people.ts";

interface Coming {
  children: number;
  adults: number;
}

interface At {
  of: { object: string; id: string };
  /** Whose booking it is (`bookedBy`). */
  by: string;
  under: number;
  today: string;
  /** The adult just stays, so only guests' places are counted here: the buyer is there anyway. */
  stays: boolean;
  /** A place being given up in this batch. */
  except?: string;
}

/** Who one buyer has at a thing already, in SQL: young children, and adults. */
const comingAlready = (ctx: Pick<HandlerContext, "now">, at: At) => sql`
  SELECT count(*) FILTER (WHERE w.young) AS children, count(*) FILTER (WHERE w.adult) AS adults
  FROM (SELECT
      p.kind <> 'guest' AND coalesce(core_age_on(b.birth_date, CAST(${at.today} AS date)) < ${at.under}, false) AS young,
      p.kind = 'guest' OR NOT (${at.stays} OR core_person_child(p.person_id, CAST(${ctx.now} AS timestamptz))
        OR EXISTS (SELECT 1 FROM core_agreement_minor m WHERE m.person_id = p.person_id)) AS adult
    FROM core_order_person p LEFT JOIN core_person_birth_date b ON b.person_id = p.person_id
    WHERE p.of_object = ${at.of.object} AND p.of_id = ${at.of.id} AND p.booked_by = ${at.by}
      AND p.state <> 'gone' AND p.id <> ${at.except ?? ""}) w`;

async function already(ctx: HandlerContext, at: At): Promise<Coming> {
  const { rows } = await sql<{
    children: number;
    adults: number;
  }>`${comingAlready(ctx, at)}`.execute(ctx.db);
  return { children: Number(rows[0]?.children ?? 0), adults: Number(rows[0]?.adults ?? 0) };
}

/** Fails the batch when, once it runs, the children are more than the adults there can bring. */
const stillEnough = (
  ctx: HandlerContext,
  record: { object: string; id: string },
  at: At,
  more: Coming,
  most: number,
): CompiledQuery =>
  sql`INSERT INTO core_limit_guard (object_type, record_id, rule, most, others)
    SELECT ${record.object}, ${record.id}, 'with_adult', 1,
      CASE WHEN c.children + CAST(${more.children} AS bigint) > (c.adults + CAST(${more.adults} AS bigint)) * CAST(${most} AS bigint)
        THEN 1 ELSE 0 END
    FROM (${comingAlready(ctx, at)}) c`.compile(ctx.db);

interface Line {
  object: string;
  recordId: string;
  people?: readonly LinePerson[];
}

/**
 * Refuses a young child's place on an order when no adult comes with them, or the adults coming
 * already bring as many as they can. `past` are the rules a person on the staff let them past.
 */
export async function enforceAdultPurchase(
  ctx: HandlerContext,
  lines: readonly Line[],
  personId: string,
  buyer: { personId: string | null; past: readonly string[] | undefined },
): Promise<void> {
  const past = new Set(buyer.past);
  for (const line of lines) {
    const object = getObject(line.object);
    if (!object?.sellable?.people || !line.people?.some((p) => p.personId === personId)) continue;
    const rule = (await adultRulesOf(ctx.db, object, [line.recordId])).get(line.recordId);
    const born = rule?.under ? await birthDateOf(ctx.db, personId) : null;
    if (!rule?.under || !born) continue;
    const today = await businessDayAt(ctx.db, ctx.now);
    const age = ageOn(born.birthDate, today);
    if (age >= rule.under) continue;
    const of = await bookedAt(ctx.db, object, line.recordId);
    const at: At = {
      of,
      by: bookedBy({ personId: buyer.personId, email: null }),
      under: rule.under,
      today,
      stays: !rule.place,
    };
    const here: LinePerson[] = [];
    for (const other of lines) {
      const its = getObject(other.object);
      if (!its || !other.people) continue;
      const where = await bookedAt(ctx.db, its, other.recordId);
      if (where.object === of.object && where.id === of.id) here.push(...other.people);
    }
    const more = await countNew(ctx, here, rule, buyer.personId, today);
    const booked = await already(ctx, at);
    const children = booked.children + more.children;
    const adults = booked.adults + more.adults;
    const name = (await firstNames(ctx.db, [personId])).get(personId) ?? "This person";
    const caller = callerOf(ctx);
    const self = caller.kind === "customer" && caller.personId === personId;
    const refuse = (code: string, message: string): never => {
      throw new ValidationError(message, {
        rule: code,
        personId,
        name,
        self,
        age,
        under: rule.under,
        most: rule.most,
        place: rule.place,
        adults: [],
      });
    };
    if (!adults) {
      const code = rule.place ? "adult_place" : "adult_needed";
      if (past.has(code)) continue;
      const old = self ? `You are ${age}.` : `${name} is ${age}.`;
      refuse(
        code,
        rule.place
          ? `${old} An adult must come with ${self ? "you" : "them"}. Add one to this booking.`
          : `${old} An adult must be with ${self ? "you" : "them"}.`,
      );
    }
    if (children > adults * rule.most && !past.has("adult_full")) {
      refuse(
        "adult_full",
        `One adult can bring ${rule.most} under ${rule.under}. Add another adult to this booking.`,
      );
    }
    if (!past.has("adult_full") && !ctx.simulation) {
      ctx.write(stillEnough(ctx, { object: object.name, id: line.recordId }, at, more, rule.most));
    }
  }
}

/** The young children and the adults among the places being booked now. */
async function countNew(
  ctx: HandlerContext,
  people: readonly LinePerson[],
  rule: AdultRule,
  buyerId: string | null,
  today: string,
): Promise<Coming> {
  const known = [
    ...new Set([
      ...people.flatMap((p) => (p.kind !== "guest" && p.personId ? [p.personId] : [])),
      ...(rule.place || !buyerId ? [] : [buyerId]),
    ]),
  ];
  const facts = await peopleFacts(ctx.db, known, ctx.now);
  const out: Coming = { children: 0, adults: people.filter((p) => p.kind === "guest").length };
  for (const id of known) {
    const person = facts.get(id);
    if (person?.exists && !isMinor(person)) out.adults += 1;
    const born = await birthDateOf(ctx.db, id);
    const coming = people.some((p) => p.personId === id);
    if (coming && born && rule.under !== null && ageOn(born.birthDate, today) < rule.under) {
      out.children += 1;
    }
  }
  return out;
}

/**
 * Refuses giving up an adult's place while a young child on the same booking needs one there. The
 * child's goes first, or both with the order.
 */
export async function adultGivesUp(
  ctx: HandlerContext,
  granted: { object: string; id: string },
): Promise<void> {
  const row = await ctx.db
    .selectFrom("core_order_person")
    .selectAll()
    .where("object_type", "=", granted.object)
    .where("record_id", "=", granted.id)
    .executeTakeFirst();
  if (!row || row.kind === "child") return;
  if (row.kind === "self" && row.person_id) {
    const facts = (await peopleFacts(ctx.db, [row.person_id], ctx.now)).get(row.person_id);
    if (facts && isMinor(facts)) return;
  }
  const theirs = await ctx.db
    .selectFrom("core_order_person as p")
    .innerJoin("core_order_line as l", "l.id", "p.line_id")
    .select(["p.person_id", "l.object_type", "l.record_id"])
    .where("p.of_object", "=", row.of_object)
    .where("p.of_id", "=", row.of_id)
    .where("p.booked_by", "=", row.booked_by)
    .where("p.state", "!=", "gone")
    .where("p.kind", "!=", "guest")
    .where("p.id", "!=", row.id)
    .execute();
  const today = await businessDayAt(ctx.db, ctx.now);
  const asked = new Set<string>();
  for (const one of theirs) {
    const object = getObject(one.object_type);
    if (!object || !one.person_id || asked.has(one.record_id)) continue;
    const rule = (await adultRulesOf(ctx.db, object, [one.record_id])).get(one.record_id);
    if (!rule?.under || !rule.place) continue;
    const born = await birthDateOf(ctx.db, one.person_id);
    if (!born || ageOn(born.birthDate, today) >= rule.under) continue;
    asked.add(one.record_id);
    const at: At = {
      of: { object: row.of_object, id: row.of_id },
      by: row.booked_by,
      under: rule.under,
      today,
      stays: false,
      except: row.id,
    };
    const left = await already(ctx, at);
    if (left.children > left.adults * rule.most) {
      const name = (await firstNames(ctx.db, [one.person_id])).get(one.person_id) ?? "This person";
      throw new ConflictError(
        `${name} needs an adult there. Give up ${name}'s place first, or add another adult.`,
        {
          rule: "adult_has_children",
          children: [{ id: one.record_id, personId: one.person_id, name }],
        },
      );
    }
    ctx.write(
      stillEnough(
        ctx,
        { object: object.name, id: one.record_id },
        at,
        { children: 0, adults: 0 },
        rule.most,
      ),
    );
  }
}
