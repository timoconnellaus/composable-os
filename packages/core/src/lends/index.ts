// The `lends` behaviour (stage 185, ADR 2453): what the host writes on a record that lends one of
// something people bring back, and when it charges for it.
//
//   made      the host picks a free unit (or takes the one named, when it is free), says when it is
//             due back, works out the price for this person and adds it to their next payment, all in
//             the batch that makes the record. Whoever asks, nobody can name a price.
//   kept      a week or a month at a time until it is given up: charged when each starts
//             (`renewLoan`, the minute cron), once for each however often it is asked. A period whose
//             charge has nowhere to go (the plan has ended) is not started: it is due back instead.
//   late      a timed move of the pack's own (`states.after`): told once, never charged by itself.
//   back      the claim on the unit goes with the state (`occupies`), so it is free at once, and
//             nothing more is charged.
//
// One lent with a booking is made by lends/booked.ts, already priced on the booking.
import { LENT_EACH, LENT_UNTIL_GIVEN_UP, type LentEach } from "@composable-os/sdk";
import { formatDay } from "@composable-os/sdk/display";
import { businessName } from "../agreements/copy.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { MembersNow, memberPriceIn } from "../orders/member-price.ts";
import { loadOrderCurrency, noOrderCurrency, toMinorUnits } from "../orders/settings.ts";
import { addPendingCharge, hasPaymentComing } from "../owing/charges.ts";
import type { Mover } from "../records/transitions.ts";
import { queueNotice } from "../staffing/rosterers.ts";
import { toldOf } from "../stock/low.ts";
import { orgReader } from "../visibility/index.ts";
import {
  dueBack,
  endless,
  type FreeUnit,
  freeUnits,
  fullPrice,
  type Lender,
  lenderOf,
  memberPrice,
  paidUntil,
  type Values,
} from "./free.ts";

export { lenderFor, lenderOf, lenders } from "./free.ts";

const NOTHING: Values = {};
const text = (value: unknown) => (typeof value === "string" && value ? value : null);
const eachOf = (value: unknown): LentEach => LENT_EACH.find((each) => each === value) ?? "once";
const truthy = (value: unknown) => value === true || value === 1;

/** The hire's own values, while it can be lent; a retired one, or one in the Trash, is not. */
export async function loadHire(
  ctx: Pick<HandlerContext, "db">,
  { hire }: Lender,
  id: string,
): Promise<{ id: string; title: string; values: Values } | null> {
  const found = await loadRecord(orgReader(ctx.db), hire, id);
  const state = hire.states?.field;
  if (!found || (state && found.values[state] !== hire.states?.initial)) return null;
  return { id, title: found.title ?? hire.label, values: found.values };
}

/** What one costs `personId` that way now, in the major unit; null when it is not lent that way. */
export async function priceFor(
  ctx: Pick<HandlerContext, "db" | "now">,
  lender: Lender,
  hire: Values,
  each: LentEach,
  personId: string | null,
  members = new MembersNow(ctx.db, ctx.now),
): Promise<{ price: number; full: number } | null> {
  const full = fullPrice(lender, hire, each);
  if (full === null) return null;
  const less = memberPrice(lender, hire, each);
  if (less === null || less >= full) return { price: full, full };
  const currency = (await loadOrderCurrency(ctx.db)) ?? "AUD";
  const plans = memberPriceIn(less, hire[lender.lends.terms.memberPlans ?? ""], currency)?.plans;
  return { price: (await members.has(personId, plans ?? [])) ? less : full, full };
}

const noneFree = (title: string, unit: string | undefined) =>
  new ConflictError(unit ? "Somebody has that one: choose another." : `No ${title} is free then.`, {
    rule: "none_free",
    ...(unit ? { unit } : {}),
  });

/**
 * What the host fills on a new loan before its values are checked: the unit, when it is out and when
 * it is due back. Null for a record that lends nothing, or one the host makes itself (booked.ts).
 */
export async function loanValues(
  ctx: HandlerContext,
  object: ObjectDefinition,
  given: Values,
  by: Mover,
  imported: boolean,
): Promise<Values> {
  const lender = lenderOf(object);
  if (!lender || by === "host" || imported) return given;
  const { lends, occupies, hire: hires } = lender;
  const hireId = text(given[lends.of]);
  // Left out: the field's own check says it is required.
  if (!hireId) return given;
  const hire = await loadHire(ctx, lender, hireId);
  if (!hire) throw new NotFoundError(hires.name, hireId);
  const customer = by === "customer";
  if (customer && !truthy(hire.values[lends.terms.open])) {
    throw new ForbiddenError(`Ask the front desk for ${hire.title}.`, { rule: "ask_desk" });
  }
  const each = eachOf(given[lends.each]);
  if (fullPrice(lender, hire.values, each) === null) {
    throw new ValidationError(
      each === "once"
        ? `${hire.title}: choose by the week or the month.`
        : `${hire.title} can't be kept by the ${each}.`,
      { field: lends.each, rule: "not_lent_so" },
    );
  }
  const { timezone } = await businessName(ctx.db);
  // Somebody who takes one takes it now.
  const starts = (customer ? null : text(given[occupies.starts])) ?? ctx.now;
  const ends =
    each !== "once"
      ? LENT_UNTIL_GIVEN_UP
      : ((customer ? null : text(given[occupies.ends])) ??
        dueBack(lender, hire.values, starts, timezone));
  if (ends <= starts) {
    throw new ValidationError("It is due back before it goes out.", { field: occupies.ends });
  }
  const wanted = text(given[occupies.thing]) ?? undefined;
  const free = await freeUnits(ctx, lender, {
    hire: hireId,
    from: starts,
    to: ends,
    ...(wanted ? { unit: wanted } : {}),
  });
  const unit = free[0];
  if (!unit) throw noneFree(hire.title, wanted);
  return {
    ...given,
    [lends.each]: each,
    [occupies.starts]: starts,
    [occupies.ends]: ends,
    [occupies.thing]: unit.id,
    ...(object.titleField ? { [object.titleField]: unit.title } : {}),
  };
}

/** "Locker 12, week to 9 Jan 2027", as a payment says it. */
const chargeTitle = (title: string, each: LentEach, to: string | null, zone: string) =>
  each === "once" || !to ? title : `${title}, ${each} to ${formatDay(to, { zone })}`;

async function charge(
  ctx: HandlerContext,
  object: ObjectDefinition,
  loan: { id: string; person: string; price: number; title: string; from: string },
): Promise<void> {
  const currency = await loadOrderCurrency(ctx.db);
  if (!currency) throw noOrderCurrency();
  const amount = toMinorUnits(loan.price, currency);
  if (amount === null) throw new ValidationError("That price can't be charged");
  if (amount === 0) return;
  await addPendingCharge(ctx, {
    personId: loan.person,
    amount,
    title: loan.title.slice(0, 120),
    rule: object.extension ?? "lends",
    // Once for each period, however often it is asked.
    occasion: `lends:${loan.id}:${loan.from}`,
  });
}

/**
 * What the host writes on a loan as it is written, and what it charges, in the same batch. Made:
 * its price, and until when a kept one is paid. Given up in the app: the staff who clear lockers are
 * told.
 */
export async function settleLoan(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Values | null,
  after: Values,
  by: Mover,
  imported: boolean,
): Promise<Values> {
  const lender = lenderOf(object);
  if (!lender || imported) return NOTHING;
  const { lends, occupies, unit } = lender;
  const customer = by === "customer";
  const title = text(after[object.titleField ?? ""]) ?? object.label;
  if (before === null) {
    // Lent with a booking: made and priced already.
    if (by === "host") return NOTHING;
    const hire = await loadHire(ctx, lender, String(after[lends.of]));
    if (!hire) throw new NotFoundError(lender.hire.name, String(after[lends.of]));
    const person = text(after[lends.person]);
    const each = eachOf(after[lends.each]);
    const priced = await priceFor(ctx, lender, hire.values, each, person);
    const price = priced?.price ?? 0;
    const { timezone } = await businessName(ctx.db);
    const starts = String(after[occupies.starts]);
    // The first is from when it was taken: one made late still pays for its own week.
    const paidTo = each === "once" ? null : paidUntil(starts, each, starts, timezone);
    if (price > 0 && person) {
      if (customer && each !== "once" && !(await hasPaymentComing(ctx.db, person))) {
        throw new ConflictError(
          "This is paid with a plan, and you have no payment coming. Ask the front desk.",
          { rule: "no_payment_coming" },
        );
      }
      await charge(ctx, object, {
        id,
        person,
        price,
        title: chargeTitle(title, each, paidTo, timezone),
        from: starts,
      });
    }
    const thing = await loadRecord(orgReader(ctx.db), unit, String(after[occupies.thing]));
    return {
      [lends.price]: price,
      [lends.paidTo]: paidTo,
      [lends.given]: customer ? null : true,
      [lends.pooled]: truthy(thing?.values[occupies.people?.shared ?? ""]) ? true : null,
    };
  }
  const stateField = object.states?.field ?? "";
  if (
    customer &&
    after[stateField] === lends.states.back &&
    before[stateField] !== after[stateField]
  ) {
    if (eachOf(before[lends.each]) === "once") {
      throw new ForbiddenError("Give it back at the front desk.", { rule: "ask_desk" });
    }
    await queueNotice(ctx, {
      to: await toldOf(ctx.db, object, lends.notify),
      title: `${title} was given up`,
      body: `Check that ${title} is empty. It can be taken again now.`,
      link: { kind: "record", object: object.name, id },
      dedupeKey: `lends.back:${id}`,
    });
  }
  return NOTHING;
}

/**
 * The next week or month of a kept one, when the one before has ended: charged, and paid until its
 * end. With nothing to charge it to any more (the plan has ended, or it was free with one), it stops
 * being kept: it is due back now, and the staff are told. Returns the values to write.
 */
export async function renewed(
  ctx: HandlerContext,
  { object, lends, occupies, ...rest }: Lender,
  id: string,
  loan: Values,
): Promise<{ values: Values; ended: boolean }> {
  const lender: Lender = { object, lends, occupies, ...rest };
  const { timezone } = await businessName(ctx.db);
  const paidTo = String(loan[lends.paidTo]);
  const each = eachOf(loan[lends.each]);
  const person = text(loan[lends.person]);
  const price = Number(loan[lends.price] ?? 0) || 0;
  const title = text(loan[object.titleField ?? ""]) ?? object.label;
  let goesOn = person !== null;
  if (person && price > 0) goesOn = await hasPaymentComing(ctx.db, person);
  else if (person) {
    // Free because of a plan: only while they are on one. What it costs others was never agreed.
    const hire = await loadRecord(orgReader(ctx.db), lender.hire, String(loan[lends.of]));
    const now = hire ? await priceFor(ctx, lender, hire.values, each, person) : null;
    goesOn = now === null || now.price === 0;
  }
  if (!goesOn || !person) {
    await queueNotice(ctx, {
      to: await toldOf(ctx.db, object, lends.notify),
      title: `${title} is due back`,
      body: `It is no longer paid for with a plan. Ask for it back, or lend it again at the desk.`,
      link: { kind: "record", object: object.name, id },
      dedupeKey: `lends.ended:${id}`,
    });
    // Its time ends as the paid one did: the pack's timed move tells them it is due.
    return { values: { [occupies.ends]: paidTo, [lends.paidTo]: null }, ended: true };
  }
  const next = paidUntil(String(loan[occupies.starts]), each, paidTo, timezone);
  if (price > 0) {
    await charge(ctx, object, {
      id,
      person,
      price,
      title: chargeTitle(title, each, next, timezone),
      from: paidTo,
    });
  }
  return { values: { [lends.paidTo]: next }, ended: false };
}

export { endless, type FreeUnit };
