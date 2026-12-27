// A plan someone is getting too old for (stage 163, ADR 2233). A plan with ages says what happens on
// the birthday that takes its holder past them: they move to a plan and price it names, it ends, or
// the family is asked (`sellable.recurring.tooOld`; left unsaid, the business's setting).
//
// Some weeks before the birthday (Settings, Ages and families) whoever pays is told, once, with the
// date and the price: one row of core_age_step holds exactly what they were told, and what happens
// is read from it, never worked out again from a plan somebody has edited since.
//
//   move   the subscription's own agreed move (moves_at, then_*, then_plan_*): the provider is asked
//          near the day by subscriptions/moves.ts, as for any price that moves by itself
//   end    set to end with the period that covers the birthday, so nobody loses days they paid for
//   ask    the family chooses in their account, or staff do for them. No answer by the day: the plan
//          carries on, and staff are told
//
// A plan paid once upfront ends by itself, so nothing here is about one.

import type { CoreAgeStepTable, CoreDatabase } from "@composable-os/db";
import { flag } from "@composable-os/db";
import type { AgeRange } from "@composable-os/sdk";
import { withinAges } from "@composable-os/sdk";
import { type Kysely, type Selectable, sql } from "kysely";
import { agesOfRecords } from "../ages/enforce.ts";
import { loadAgeSettings, type TooOld } from "../ages/settings.ts";
import { birthDateOf, businessDayAt } from "../ages/store.ts";
import { firstNameOf, paperCopyAddress } from "../agreements/copy.ts";
import { ConflictError, ValidationError } from "../errors.ts";
import { listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { onSaleAt, priceLines } from "../orders/orders.ts";
import type { Principal } from "../principals.ts";
import { viewColumnOf } from "../records/columns.ts";
import { loadGeneralSettings } from "../settings.ts";
import { NO_MOVE } from "../subscriptions/changes.ts";
import type { SubscriptionRow } from "../subscriptions/events.ts";
import { planPrices } from "../subscriptions/prices.ts";
import { cancelAtPeriodEnd, resumeSubscription } from "../subscriptions/subscriptions.ts";
import { addPeriods } from "../subscriptions/terms.ts";
import { localDateStart, parseLocalDate } from "../time/local.ts";
import { type AnyRow, buyableSource, orgReader, visibleSource } from "../visibility/index.ts";
import { birthdayAt, queueFamilyMail, tooOldWords } from "./mail.ts";
import { tellFamilyStaff, tellFamilyStaffNow } from "./staff.ts";

type Db = Kysely<CoreDatabase>;
export type AgeStepRow = Selectable<CoreAgeStepTable>;

const DAY = 86_400_000;
const RUNNING = ["trialing", "active", "past_due"] as const;
/** A date of birth given after the birthday it brings is still acted on, for this long. */
const LATE_DAYS = 56;
/** The most people one sweep tells; the next takes the rest. */
export const AGE_STEPS_A_SWEEP = 50;

/** What a plan does for someone too old for it, and where they go: a price in minor units. */
export interface PlanTarget {
  planId: string;
  planTitle: string;
  priceId: string | null;
  amount: number;
  interval: "week" | "month" | "year";
  intervalCount: number;
}

/** The plan objects that have ages and say what happens past them. */
export function agedPlans(): ObjectDefinition[] {
  return listObjects().filter((o) => o.ages && o.sellable?.recurring?.tooOld);
}

const localMidnight = (day: string, zone: string): string => {
  const date = parseLocalDate(day);
  if (!date) throw new RangeError("Not a date");
  return new Date(localDateStart(date, zone)).toISOString();
};

/** A field's value on a row of the object's view. */
function fieldOf(object: ObjectDefinition, row: AnyRow, name: string | undefined): unknown {
  const field = object.fields.find((f) => f.name === name);
  const column = field ? viewColumnOf(field) : null;
  return column ? (row[column] ?? null) : null;
}

/** The plan and price someone may move to at `age`, priced as the host; null when it cannot be. */
export async function targetOf(
  db: Db,
  object: ObjectDefinition,
  target: { planId: string; priceId: string | null },
  age: number,
  currency: string,
  now: string,
  /** Whose home location's prices are read (ADR 2283). */
  holder: string | null,
  buyer?: Principal,
): Promise<PlanTarget | null> {
  try {
    const own = (await agesOfRecords(db, object, [target.planId])).get(target.planId)?.own ?? null;
    if (own && !fitsAt(own, age)) return null;
    const [line] = await priceLines(
      db,
      [
        {
          object: object.name,
          id: target.planId,
          quantity: 1,
          ...(target.priceId ? { priceId: target.priceId } : {}),
        },
      ],
      currency,
      now,
      buyer,
      { plans: "change", holder },
    );
    if (!line?.recurring || (line.unitPrice <= 0 && !line.price)) return null;
    return {
      planId: line.recordId,
      planTitle: line.title,
      priceId: line.price?.id ?? null,
      amount: line.unitPrice,
      interval: line.recurring.interval,
      intervalCount: line.recurring.count,
    };
  } catch (error) {
    // Not for sale any more, no price, several to choose from: there is nowhere to move them.
    if (error instanceof ValidationError) return null;
    throw error;
  }
}

/** Whether someone who turns `age` that day is inside the ages, whichever unit they are in. */
const fitsAt = (range: AgeRange, age: number) =>
  withinAges(range, range.in === "months" ? age * 12 : age);

/** The age that takes someone past a plan's ages; null where it has no oldest age. */
const pastAge = (range: AgeRange | null): number | null => {
  if (!range || range.to === null) return null;
  // Ages in months are a baby class's: nobody holds a plan by the month of their age for long
  // enough to be told weeks before, so the birthday after it is the day.
  return range.in === "months" ? Math.floor(range.to / 12) + 1 : range.to + 1;
};

/** When it happens: the birthday, or the end of what is paid when that is later. */
export function happensAt(
  what: TooOld,
  row: Pick<SubscriptionRow, "current_period_end" | "interval" | "interval_count">,
  day: string,
): string {
  const end = row.current_period_end;
  if (what === "ask" || !end) return day;
  if (what === "move") return Date.parse(end) > Date.parse(day) ? end : day;
  // It ends with a period, and the one that covers the day is the last.
  let last = end;
  for (let i = 0; i < 600 && Date.parse(last) < Date.parse(day); i += 1) {
    last = addPeriods(last, row.interval, row.interval_count);
  }
  return last;
}

/** Subscriptions to one plan whose holder's birthday is near and nobody has been told of. */
async function nearBirthday(
  db: Db,
  plan: { object: string; id: string },
  age: number,
  today: string,
  weeks: number,
) {
  const shift = (days: number) =>
    new Date(Date.parse(`${today}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
  // A birth date and an age give the birthday; both ends are a day wide of it for 29 February.
  const born = (day: string) => birthdayAt(day, -age);
  return db
    .selectFrom("core_subscription as s")
    .innerJoin("core_person as p", "p.id", "s.holder_person_id")
    .innerJoin("core_person_birth_date as b", "b.person_id", "s.holder_person_id")
    .selectAll("s")
    .select(["b.birth_date"])
    .where("s.plan_object", "=", plan.object)
    .where("s.plan_id", "=", plan.id)
    .where("s.state", "in", [...RUNNING])
    .where(sql<boolean>`NOT s.cancel_at_period_end`)
    .where("s.cancel_at", "is", null)
    .where("p.deleted_at", "is", null)
    .where("b.birth_date", "<=", born(shift(weeks * 7 + 1)))
    .where("b.birth_date", ">=", born(shift(-LATE_DAYS - 1)))
    .where(({ not, exists, selectFrom }) =>
      not(
        exists(
          selectFrom("core_age_step as a")
            .select("a.id")
            .whereRef("a.subscription_id", "=", "s.id")
            .whereRef("a.plan_id", "=", "s.plan_id")
            .whereRef("a.person_id", "=", "s.holder_person_id")
            .where("a.age", "=", age)
            .where(
              sql<boolean>`a.birthday = (b.birth_date + make_interval(years => a.age::int))::date
                OR (extract(day FROM b.birth_date) = 29 AND extract(month FROM b.birth_date) = 2)`,
            ),
        ),
      ),
    )
    .orderBy("s.id")
    .limit(AGE_STEPS_A_SWEEP)
    .execute();
}

/** The day they went onto the plan they are on: when it started, or their last change to it. */
async function onPlanSince(db: Db, row: SubscriptionRow): Promise<string> {
  const change = await db
    .selectFrom("core_subscription_change")
    .select("applied_at")
    .where("subscription_id", "=", row.id)
    .where("to_plan_id", "=", row.plan_id)
    .where("state", "=", "applied")
    .orderBy("applied_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return change?.applied_at ?? row.created_at;
}

/** Tells the families whose birthday is near: a row, an email, and nothing else yet. */
async function tellFamilies(ctx: HandlerContext, mails: string[]): Promise<number> {
  const { db } = ctx;
  const settings = await loadAgeSettings(db);
  const { timezone } = await loadGeneralSettings(db);
  const zone = timezone || "UTC";
  const today = await businessDayAt(db, ctx.now);
  const latest = Date.parse(ctx.now) + settings.tellWeeks * 7 * DAY;
  let told = 0;
  for (const object of agedPlans()) {
    const declared = object.sellable?.recurring?.tooOld;
    if (!declared || !object.ages) continue;
    const plans = (await db
      .selectFrom(visibleSource(orgReader(db), object))
      .selectAll()
      .execute()) as AnyRow[];
    const ages = await agesOfRecords(
      db,
      object,
      plans.map((p) => String(p.id)),
    );
    for (const plan of plans) {
      if (told >= AGE_STEPS_A_SWEEP) return told;
      const id = String(plan.id);
      const age = pastAge(ages.get(id)?.own ?? null);
      if (age === null) continue;
      const own = fieldOf(object, plan, declared.what);
      const wanted: TooOld =
        own === "move" || own === "end" || own === "ask" ? own : settings.tooOld;
      const near = await nearBirthday(
        db,
        { object: object.name, id },
        age,
        today,
        settings.tellWeeks,
      );
      for (const row of near) {
        const birthday = birthdayAt(row.birth_date, age);
        const starts = localMidnight(birthday, zone);
        if (Date.parse(starts) > latest) continue;
        // Someone already past it when they joined was let past by a person, or by nobody's rule.
        if (Date.parse(starts) <= Date.parse(await onPlanSince(db, row))) continue;
        // A date of birth given late still gets the weeks of notice.
        const day = birthday > today ? starts : new Date(latest).toISOString();
        const planId = fieldOf(object, plan, declared.plan);
        const target =
          wanted === "move" && planId
            ? await targetOf(
                db,
                object,
                {
                  planId: String(planId),
                  priceId: (fieldOf(object, plan, declared.price) as string | null) ?? null,
                },
                age,
                row.currency,
                ctx.now,
                row.holder_person_id,
              )
            : null;
        const what: TooOld = wanted === "move" && !target ? "ask" : wanted;
        await tell(ctx, row, { birthday, age, what, target, day }, mails);
        told += 1;
      }
    }
  }
  return told;
}

async function tell(
  ctx: HandlerContext,
  row: SubscriptionRow,
  step: { birthday: string; age: number; what: TooOld; target: PlanTarget | null; day: string },
  mails: string[],
): Promise<void> {
  const holder = row.holder_person_id as string;
  const id = newId("ageStep");
  ctx.write(
    ctx.db.insertInto("core_age_step").values({
      id,
      subscription_id: row.id,
      person_id: holder,
      plan_id: row.plan_id,
      plan_title: row.plan_title,
      birthday: step.birthday,
      age: step.age,
      what: step.what,
      happens_at: happensAt(step.what, row, step.day),
      ...targetColumns(step.target),
      state: "told",
      answered_by: null,
      answered_at: null,
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
  );
  const payer = row.payer_person_id ?? holder;
  const to = (await paperCopyAddress(ctx.db, payer)) ?? row.email;
  if (to) {
    mails.push(
      queueFamilyMail(ctx, {
        what: "too_old",
        childId: holder,
        personId: payer,
        subjectId: id,
        to,
      }),
    );
    return;
  }
  await tellFamilyStaff(ctx, {
    title: "Someone is getting too old for their plan",
    body: `${await firstNameOf(ctx.db, holder)} is getting too old for ${row.plan_title}, and there is no email address to tell whoever pays. Tell them, or add an address.`,
    personId: holder,
    dedupeKey: `family.too_old_unreachable:${id}`,
  });
}

const targetColumns = (target: PlanTarget | null) => ({
  to_plan_id: target?.planId ?? null,
  to_plan_title: target?.planTitle ?? null,
  to_price_id: target?.priceId ?? null,
  to_amount: target?.amount ?? null,
  to_interval: target?.interval ?? null,
  to_interval_count: target?.intervalCount ?? null,
});

/** Writes the move a step says onto its subscription, unless an earlier one is still to come. */
function arm(ctx: HandlerContext, step: AgeStepRow, row: SubscriptionRow): void {
  if (step.what !== "move" || row.plan_id !== step.plan_id) return;
  if (row.then_plan_id === step.to_plan_id && row.moves_at === step.happens_at) return;
  // Their own price moves first ("$14 for 7 weeks, then $50"): this waits for it.
  if (row.moves_at !== null && !row.then_plan_id && row.moves_at < step.happens_at) return;
  ctx.write(
    ctx.db
      .updateTable("core_subscription")
      .set({
        moves_at: step.happens_at,
        then_plan_id: step.to_plan_id,
        then_plan_title: step.to_plan_title,
        then_price_id: step.to_price_id,
        then_amount: step.to_amount,
        then_interval: step.to_interval,
        then_interval_count: step.to_interval_count,
      })
      .where("id", "=", row.id)
      .where("plan_id", "=", step.plan_id),
  );
}

/** Takes a move this module wrote off a subscription. */
function disarm(ctx: HandlerContext, row: SubscriptionRow): void {
  if (!row.then_plan_id) return;
  ctx.write(
    ctx.db
      .updateTable("core_subscription")
      .set(NO_MOVE)
      .where("id", "=", row.id)
      .where("then_plan_id", "is not", null),
  );
}

function settle(ctx: HandlerContext, step: AgeStepRow, state: "done" | "kept" | "cancelled"): void {
  ctx.write(
    ctx.db
      .updateTable("core_age_step")
      .set({ state, updated_at: ctx.now })
      .where("id", "=", step.id)
      .where("state", "=", "told"),
  );
}

/** Whether what is paid now covers the day an `end` comes, so the plan ends with this period. */
export const lastPeriod = (step: AgeStepRow, row: SubscriptionRow): boolean =>
  row.current_period_end !== null &&
  Date.parse(row.current_period_end) >= Date.parse(step.happens_at) - DAY / 2;

const isEnding = (row: SubscriptionRow) => flag(row.cancel_at_period_end) || row.cancel_at !== null;

/** Follows every birthday a family has been told of. Gives the ends to ask the provider for. */
async function followSteps(
  ctx: HandlerContext,
): Promise<{ stepId: string; row: SubscriptionRow }[]> {
  const steps = await ctx.db
    .selectFrom("core_age_step")
    .selectAll()
    .where("state", "=", "told")
    .orderBy("happens_at")
    .limit(200)
    .execute();
  const ends: { stepId: string; row: SubscriptionRow }[] = [];
  for (const step of steps) {
    const row = await ctx.db
      .selectFrom("core_subscription")
      .selectAll()
      .where("id", "=", step.subscription_id)
      .executeTakeFirst();
    if (!row) continue;
    const running = (RUNNING as readonly string[]).includes(row.state) || row.state === "paused";
    if (!running) {
      settle(ctx, step, step.what === "end" ? "done" : "cancelled");
      continue;
    }
    if (row.plan_id !== step.plan_id) {
      settle(
        ctx,
        step,
        step.what === "move" && row.plan_id === step.to_plan_id ? "done" : "cancelled",
      );
      continue;
    }
    const held = await birthDateOf(ctx.db, step.person_id);
    if (!held || birthdayAt(held.birthDate, Number(step.age)) !== step.birthday) {
      disarm(ctx, row);
      settle(ctx, step, "cancelled");
      continue;
    }
    const ending = isEnding(row);
    if (step.what === "end") {
      // Asked for in the period that covers the day, so it never ends before what was said.
      if (!ending && lastPeriod(step, row) && row.state !== "paused") {
        ends.push({ stepId: step.id, row });
      }
      continue;
    }
    if (step.resume_asked_at) {
      // They chose this after it was set to end, and the provider was asked to keep it going: it
      // reads as ending until the provider's event, and what they chose waits for that.
      if (ending) continue;
      ctx.write(
        ctx.db
          .updateTable("core_age_step")
          .set({ resume_asked_at: null, updated_at: ctx.now })
          .where("id", "=", step.id),
      );
    }
    if (ending) {
      disarm(ctx, row);
      settle(ctx, step, "cancelled");
      continue;
    }
    if (step.what === "move") {
      arm(ctx, step, row);
      continue;
    }
    if (step.happens_at > ctx.now) continue;
    settle(ctx, step, "kept");
    await tellFamilyStaff(ctx, {
      title: "Too old for their plan, and nobody chose",
      body: `${await firstNameOf(ctx.db, step.person_id)} is now too old for ${step.plan_title}. The family was asked what should happen and didn't answer, so the plan carries on. Change or end it if it should not.`,
      personId: step.person_id,
      dedupeKey: `family.too_old_kept:${step.id}`,
    });
  }
  return ends;
}

/** The host's step: families told, moves written, and the plans whose last period has come. */
export async function sweepTooOld(
  ctx: HandlerContext,
): Promise<{ told: number; mails: string[]; end: () => Promise<void> }> {
  const mails: string[] = [];
  const told = await tellFamilies(ctx, mails);
  const ends = await followSteps(ctx);
  return {
    told,
    mails,
    end: async () => {
      for (const { stepId, row } of ends) {
        // The family may have chosen something else since it was read.
        const still = await ctx.db
          .selectFrom("core_age_step")
          .select("id")
          .where("id", "=", stepId)
          .where("state", "=", "told")
          .where("what", "=", "end")
          .executeTakeFirst();
        if (!still) continue;
        // A refusal is asked again at the next sweep; the next family's still ends.
        await cancelAtPeriodEnd(ctx, row, "Too old for the plan").catch((error: unknown) => {
          console.error(
            "a plan someone is too old for was not ended now; the next sweep asks again",
            error instanceof Error ? error.name : "error",
          );
        });
      }
    },
  };
}

// --- The family's answer --------------------------------------------------------------------------

export type TooOldChoice =
  | { what: "keep" | "end" }
  | { what: "move"; planId: string; priceId: string | null };

/** The plans someone may move to on the birthday, each at each price they may choose. */
export async function tooOldOptions(
  ctx: HandlerContext,
  step: AgeStepRow,
  row: SubscriptionRow,
): Promise<PlanTarget[]> {
  const object = agedPlans().find((o) => o.name === row.plan_object);
  if (!object) return [];
  const age = Number(step.age);
  const { timezone } = await loadGeneralSettings(ctx.db);
  const buyer = ctx.principal.kind === "staff" ? undefined : ctx.principal;
  const source = buyer
    ? buyableSource({ principal: buyer }, object)
    : visibleSource(orgReader(ctx.db), object);
  const plans = (await ctx.db.selectFrom(source).selectAll().limit(100).execute()) as AnyRow[];
  const out: PlanTarget[] = [];
  for (const plan of plans) {
    const planId = String(plan.id);
    if (planId === row.plan_id) continue;
    const prices = object.sellable?.recurring?.prices
      ? (
          await planPrices(ctx.db, object, planId, {
            currency: row.currency,
            buyer,
            onSale: onSaleAt(ctx.now, timezone || "UTC"),
          })
        )
          .filter((price) => price.every && !price.next && (price.shown || !buyer))
          .map((price) => price.id)
      : [null];
    for (const priceId of prices) {
      const target = await targetOf(
        ctx.db,
        object,
        { planId, priceId },
        age,
        row.currency,
        ctx.now,
        row.holder_person_id,
        buyer,
      );
      if (target) out.push(target);
    }
  }
  return out;
}

/**
 * The family's or the staff's choice for a birthday: written over what was going to happen. Gives
 * whether the provider has to be asked to keep the plan going, since it was set to end by then.
 */
export async function answerTooOld(
  ctx: HandlerContext,
  step: AgeStepRow,
  row: SubscriptionRow,
  choice: TooOldChoice,
  by: string,
): Promise<{ resume: boolean }> {
  if (step.state !== "told" || row.plan_id !== step.plan_id) {
    throw new ConflictError("This is already settled. Look at the plan to change it.", {
      rule: "too_old_settled",
    });
  }
  // In its last period the end may be asked for and the provider's event still on its way, so the
  // provider is asked to keep it going whether or not it reads as ending yet.
  const resume =
    choice.what !== "end" &&
    (step.resume_asked_at !== null ||
      (step.what === "end" && (isEnding(row) || lastPeriod(step, row))));
  if (choice.what === "keep") {
    disarm(ctx, row);
    keepOn(ctx, step, by);
    return { resume };
  }
  const target =
    choice.what === "move"
      ? (await tooOldOptions(ctx, step, row)).find(
          (o) => o.planId === choice.planId && (o.priceId ?? null) === choice.priceId,
        )
      : null;
  if (choice.what === "move" && !target) {
    throw new ValidationError("That plan can't be chosen. Pick another one.", {
      field: "planId",
      rule: "not_for_sale",
    });
  }
  // From the birthday, or from now when the day has gone by.
  const { timezone } = await loadGeneralSettings(ctx.db);
  const birthday = localMidnight(step.birthday, timezone || "UTC");
  const day = birthday > ctx.now ? birthday : step.happens_at > ctx.now ? step.happens_at : ctx.now;
  const next: AgeStepRow = {
    ...step,
    what: choice.what,
    happens_at: happensAt(choice.what, row, day),
    ...targetColumns(target ?? null),
  };
  const { what, happens_at } = next;
  ctx.write(
    ctx.db
      .updateTable("core_age_step")
      .set({
        what,
        happens_at,
        ...targetColumns(target ?? null),
        answered_by: by,
        answered_at: ctx.now,
        resume_asked_at: resume ? ctx.now : null,
        updated_at: ctx.now,
      })
      .where("id", "=", step.id)
      .where("state", "=", "told"),
  );
  if (choice.what === "move") arm(ctx, next, row);
  else disarm(ctx, row);
  return { resume };
}

/** The plan carries on past the birthday, as `by` chose. */
function keepOn(ctx: HandlerContext, step: Pick<AgeStepRow, "id">, by: string): void {
  ctx.write(
    ctx.db
      .updateTable("core_age_step")
      .set({ state: "kept", answered_by: by, answered_at: ctx.now, updated_at: ctx.now })
      .where("id", "=", step.id)
      .where("state", "=", "told"),
  );
}

/**
 * Asks the provider to keep a plan going that was set to end for the birthday, once the choice is
 * saved. When it can't be asked the plan would end although they chose otherwise: staff are told.
 */
export async function resumeChosen(
  ctx: HandlerContext,
  step: AgeStepRow,
  row: SubscriptionRow,
): Promise<void> {
  const asked = await resumeSubscription(ctx, row, { mayBeEnding: true }).catch(
    (error: unknown) => {
      console.error(
        "a plan kept past a birthday was not resumed at the provider",
        error instanceof Error ? error.name : "error",
      );
      return "refused" as const;
    },
  );
  if (asked !== "sent") await tellFamilyStaffNow(ctx.db, ctx.now, await notResumed(ctx, step));
}

/** What staff are told when a plan was kept and the provider may not know it. */
async function notResumed(ctx: HandlerContext, step: AgeStepRow) {
  const name = (await firstNameOf(ctx.db, step.person_id)) || "Someone";
  return {
    title: "A plan may end although it was kept",
    body: `${step.plan_title} was set to end because ${name} is getting too old for it. It was then chosen to carry on, but the payment provider didn't confirm it. Look at the subscription: if it still says it ends, press Keep it going.`,
    personId: step.person_id,
    dedupeKey: `family.too_old_resume:${step.id}:${ctx.now}`,
  };
}

/**
 * The ordinary Resume on a plan the birthday is ending: on its own the next sweep would end it
 * again. From staff it is the answer, that the plan carries on. Whoever pays can't keep a plan its
 * holder is too old for, so they are told where to choose another. Null: nothing to say about it;
 * else what to do once the provider was asked, given whether that was sent.
 */
export async function resumeTooOld(
  ctx: HandlerContext,
  row: SubscriptionRow,
): Promise<((sent: boolean) => Promise<void>) | null> {
  if (!isEnding(row)) return null;
  const step = await ctx.db
    .selectFrom("core_age_step")
    .selectAll()
    .where("subscription_id", "=", row.id)
    .where("plan_id", "=", row.plan_id)
    .where("state", "=", "told")
    .where("what", "=", "end")
    .executeTakeFirst();
  if (!step || !lastPeriod(step, row)) return null;
  const principal = ctx.principal;
  if (principal.kind === "staff") {
    return async (sent) => {
      keepOn(ctx, step, ctx.user.id);
      if (!sent) await tellFamilyStaff(ctx, await notResumed(ctx, step));
    };
  }
  const { timezone } = await loadGeneralSettings(ctx.db);
  const says = tooOldWords(step, {
    name: (await firstNameOf(ctx.db, step.person_id)) || "Your child",
    self: principal.kind === "customer" && principal.personId === step.person_id,
    currency: row.currency,
    zone: timezone || "UTC",
  });
  throw new ConflictError(`${says} To choose another plan, open Family in your account.`, {
    subscription: row.id,
    rule: "too_old_ends",
  });
}
