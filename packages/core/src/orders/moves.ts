// A paid line moves a record that already exists (stage 31a step 8, `sellable.moves`, ADR 0560):
// a drop-in booking, held while its order is unpaid. Three pieces, all the host's:
//
//   order.startHeld (`startHeld`)   makes the record in its `held` state and starts its order, in
//                                   one batch, as the host, after judging the caller's input as
//                                   the record's own rules would judge them (closed for everyone;
//                                   the create window and staff-only rule unless staff), and
//                                   prices the line from the record's declared path or setting
//
//   the order's move hook           pending -> paid: the record `held` -> `paid` (a guest's given
//                                   its Person then, or refunded as a second place); pending ->
//                                   expired or cancelled: `held` -> `expired`; expired -> paid
//                                   (a late payment staff honour): refused, what it held has gone
//
//   the record's move hook          leaving `held` any other way (a class the gym cancels):
//                                   its unpaid order is cancelled; entering a `refund` state with
//                                   its order paid: a refund is owed (core_sellable_refund_due)
//
// No extension code runs, and nothing here moves money: an owed refund is asked of the payments
// gatekeeper by the minute cron (`order.refundDue`), as the outbound action `payments.refund`,
// which only a person with `orders:refund` approves (ADR 0429).

import { listWords } from "@composable-os/sdk";
import { aboutAdult } from "../ages/adults.ts";
import { type GuestAcceptance, guestMinorNotice } from "../agreements/enforce.ts";
import { gearForHeld } from "../bring/enforce.ts";
import { requireContact } from "../care/enforce.ts";
import { normaliseCustomerEmail, sameEmailPeople } from "../customers/accounts.ts";
import type { Deal } from "../discounts/deal.ts";
import {
  ConfigError,
  ConflictError,
  NotFoundError,
  UnknownOperationError,
  ValidationError,
} from "../errors.ts";
import { requireSigned } from "../family/signed.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { MovesDefinition, ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { creditGiven } from "../misses/rule.ts";
import { notifyStatements } from "../notifications/send.ts";
import { assertThingBookable } from "../occupies/open.ts";
import { type HandlerContext, type RecordChange, recordHostChange } from "../operation.ts";
import { createRecord, updateRecord } from "../operations/record.ts";
import { bookedThing, enforceHold } from "../person-stops/enforce.ts";
import { personMay } from "../person-stops/may.ts";
import { type Principal, placedAs } from "../principals.ts";
import { viewColumnOf } from "../records/columns.ts";
import { type MoveHook, onEveryRecordMove, onRecordMove } from "../records/lifecycle.ts";
import { assertCreateRules } from "../records/states.ts";
import { boundMoment, type PathReader, pathReader, UNREADABLE } from "../records/windows.ts";
import { guardStatement } from "../recurring/bookkeeping.ts";
import { erasedAddresses } from "../sync/ingest.ts";
import { isLiveDependant, linkGuardStatement } from "../visibility/guardians.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { paymentsTarget } from "./gateway.ts";
import { hashOrderToken, newOrderToken, resolveBuyer } from "./guests.ts";
import { assertPaysInApp, usedInPerson } from "./in-app.ts";
import { MembersNow, memberPriceIn } from "./member-price.ts";
import {
  changeOrder,
  createOrder,
  loadOrderRow,
  type OrderRow,
  type PricedLine,
} from "./orders.ts";
import { viewRow } from "./sellable.ts";
import { currencyDecimals, loadOrderCurrency, noOrderCurrency, toMinorUnits } from "./settings.ts";

/** An object whose records an order moves, with its declaration. */
export function movesOf(object: ObjectDefinition | undefined): MovesDefinition | undefined {
  return object?.sellable?.moves;
}

// --- Starting one -------------------------------------------------------------------------------

export interface StartHeldInput {
  object: string;
  values: Record<string, unknown>;
  /** A customer's live dependant (a child staff linked to them), or for staff any live Person. */
  forPersonId?: string | undefined;
  /** The buyer's address: a guest's, or staff's for whom they start it. */
  email?: string | undefined;
  /** A visitor's acceptances, carried in the buying call (stage 44 step 3). */
  agreements?: readonly GuestAcceptance[] | undefined;
  /** A promo code the buyer typed (ADR 0693): the host decides what, if anything, it takes off. */
  code?: string | undefined;
  /**
   * Paid for in the phone app (stage 171): only what is used in person, only while the business
   * takes payment there, and held for the object's own time (`moves.hold`).
   */
  inApp?: boolean | undefined;
  /** The price of one, in the major unit, from a tool whose object lets it say (`moves.tool`). */
  price?: number | undefined;
}

export interface StartedHeld {
  row: OrderRow;
  lines: PricedLine[];
  /** The order's one deal (ADR 0693), and whether the code given applied. */
  deal: Deal | null;
  codeApplied: boolean | null;
  recordId: string;
  token: string | null;
}

/** The price of one now, in the major unit: the declared path, else the setting (ADR 0505). */
export async function priceNow(reader: PathReader, moves: MovesDefinition): Promise<unknown> {
  const price = moves.price?.field === undefined ? null : await reader.read(moves.price.field);
  if ((price === null || price === "") && moves.price?.setting !== undefined) {
    return reader.setting(moves.price.setting);
  }
  return price;
}

/** Whether one of these may cost nothing (ADR 2431). */
const mayBeFree = (object: ObjectDefinition, member: boolean) =>
  object.sellable?.mayBeFree === true || (member && object.sellable?.mayBeFree === "members");

/**
 * A paid one its customer moves to another time keeps what it cost (ADR 2262). One that costs more
 * now is refused with both prices: they cancel it, in time for a refund, and buy the other.
 */
export async function assertNotDearer(
  ctx: HandlerContext,
  object: ObjectDefinition,
  after: Record<string, unknown>,
  paid: unknown,
): Promise<void> {
  const moves = movesOf(object);
  // One priced by its pack's tool (a one to one, a room) has no price to read here: the tool that
  // moves it says what it costs then.
  if (!moves?.price) return;
  const now = await priceNow(pathReader(ctx, object, after), moves);
  const price = now === null || now === "" || now === UNREADABLE ? Number.NaN : Number(now);
  if (price <= Number(paid ?? 0)) return;
  throw new ValidationError(
    `This ${object.label.toLowerCase()} costs more than the one it would replace. Cancel that one and book this.`,
    {
      rule: "dearer",
      paid: Number(paid ?? 0),
      price: Number.isNaN(price) ? null : price,
      currency: await loadOrderCurrency(ctx.db),
    },
  );
}

/**
 * What one costs `personId` now: what members pay when they are on a plan it is for (ADR 2430), read
 * through the declared paths, else the price. `member` says which it is.
 */
async function priceFor(
  ctx: HandlerContext,
  reader: PathReader,
  object: ObjectDefinition,
  currency: string,
  personId: string | null,
): Promise<{ price: unknown; member: boolean }> {
  const spec = object.sellable?.memberPrice;
  if (spec && personId) {
    const [amount, plans] = [
      await reader.read(spec.price),
      spec.plans ? await reader.read(spec.plans) : null,
    ];
    const forMembers =
      amount === UNREADABLE || plans === UNREADABLE ? null : memberPriceIn(amount, plans, currency);
    if (forMembers && (await new MembersNow(ctx.db, ctx.now).has(personId, forMembers.plans))) {
      return { price: amount, member: true };
    }
  }
  const moves = movesOf(object);
  return { price: moves ? await priceNow(reader, moves) : null, member: false };
}

const notForSale = () => new ValidationError("This cannot be bought", { rule: "not_for_sale" });

/**
 * Whether `principal` reads the record `id` of `target` (a booking's class): a buyer may point
 * the new record only at what they can see, as a customer's own write may (ADR 0447). One answer
 * for one they cannot see and one that does not exist.
 */
async function buyerSees(
  ctx: HandlerContext,
  principal: Principal,
  target: ObjectDefinition,
  id: string,
): Promise<boolean> {
  try {
    const row = await ctx.db
      .selectFrom(visibleSource({ principal }, target))
      .select("id")
      .where("id", "=", id)
      .executeTakeFirst();
    return Boolean(row);
  } catch {
    return false;
  }
}

/** Refuses values that point at a record the buyer cannot see, as one that does not exist. */
async function assertBuyerSees(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<void> {
  for (const [name, value] of Object.entries(values)) {
    const field = object.fields.find((f) => f.name === name);
    const to = field?.fieldType === "relation" ? field.options?.to : undefined;
    // The adult with a child is asked about where the record is made (ages/adults.ts).
    if (!to || value === null || value === undefined || name === object.agesOf?.adult?.with) {
      continue;
    }
    const target = getObject(to);
    if (
      !target ||
      typeof value !== "string" ||
      !(await buyerSees(ctx, ctx.principal, target, value))
    ) {
      throw new NotFoundError(to, String(value));
    }
  }
}

/**
 * What a customer would pay in the app for a record they have not made yet (one class), in the
 * currency's minor unit: null when it has no price, or is used online. Nothing is made or held.
 */
export async function priceInApp(
  ctx: HandlerContext,
  of: { object: string; values: Record<string, unknown>; personId: string | null },
): Promise<number | null> {
  const object = getObject(of.object);
  const moves = movesOf(object);
  if (!object?.customer || !moves?.price) return null;
  for (const name of Object.keys(of.values)) {
    if (!object.customer.write.includes(name)) {
      throw new ValidationError(`${object.name}.${name} cannot be set here`, { field: name });
    }
  }
  await assertBuyerSees(ctx, object, of.values);
  const currency = await loadOrderCurrency(ctx.db);
  const host = hostView(ctx);
  if (!currency || !(await usedInPerson(host, object, of.values))) return null;
  const { price, member } = await priceFor(
    ctx,
    pathReader(host, object, of.values),
    object,
    currency,
    of.personId,
  );
  if (price === UNREADABLE) return null;
  const minor = toMinorUnits(typeof price === "string" ? Number(price) : price, currency);
  if (minor === 0 && mayBeFree(object, member)) return 0;
  return minor !== null && minor > 0 ? minor : null;
}

/**
 * A view of the context the host writes the record with: org-wide reads (a class type the public
 * cannot read is still the host's to read for the rules), its change recorded as the host's own
 * (ADR 0428), and an author for the row. Not a spread: on a guest's call the context has members
 * that throw when read.
 */
export function hostView(ctx: HandlerContext): HandlerContext {
  if (ctx.principal.kind === "staff") return ctx;
  const caller = ctx.principal;
  return Object.create(ctx, {
    principal: { value: orgReader(ctx.db).principal },
    onBehalfOf: { value: caller },
    actor: { value: "automation" },
    user: {
      value: {
        id: caller.kind === "customer" ? caller.customerId : "public",
        email: "",
        name: caller.kind,
        role: "viewer",
      },
    },
    recordChange: { value: (change: RecordChange) => recordHostChange(ctx, change) },
  }) as HandlerContext;
}

/** The least and the most minutes `moves.hold` may say, and what it is while it says nothing. */
const HOLD_MINUTES = { least: 5, most: 60, unset: 10 } as const;

/** The share of a class's places guests may hold unpaid when the setting is empty. */
export const DEFAULT_HOLD_PERCENT = 50;

/**
 * Makes a record of an object that declares `sellable.moves` in its held state and starts its
 * order, in the calling operation's batch (ADR 0560). Refuses whatever the record's own rules
 * refuse, before anything is written; the database refuses the rest in the batch (places past
 * the class's, a second live booking for a signed-in Person, a class cancelled meanwhile, more
 * unpaid guest holds than the class may carry).
 *
 * A guest (the public) is matched to no Person here: their record is held with no Person and
 * their order with none, so the answer is the same whatever the address matches, and their hold
 * is nobody's own and blocks nobody's own booking. The Person is found when the payment is
 * verified (`settleGuest`).
 */
export async function startHeld(ctx: HandlerContext, input: StartHeldInput): Promise<StartedHeld> {
  const object = getObject(input.object);
  const moves = movesOf(object);
  const states = object?.states;
  const customer = object?.customer;
  if (!object || !moves || !states || !customer || !object.sellable) throw notForSale();
  const sellable = object.sellable;
  const caller = ctx.principal;
  // For everyone a pack's tool only (ADR 0560): the pipeline holds customers and the public to it,
  // and here staff, the assistant and MCP too.
  if (caller.kind === "staff" && !ctx.extension) {
    throw new UnknownOperationError("order.startHeld");
  }
  if (caller.kind === "public" && !moves.guest) throw notForSale();
  // What only this pack's own tool, run for a customer, may send (stage 171): a price it worked out,
  // and the fields its declaration lists. The tool is the host's reviewed code; whoever called it cannot reach these.
  const tool = ctx.callingTool?.extension === object.extension ? moves.tool : undefined;
  if (input.price !== undefined && !tool?.price) {
    throw new ValidationError("The price is the host's to say", { field: "price" });
  }
  if (input.inApp && caller.kind !== "customer") throw notForSale();

  // What the caller may set: the fields a customer writes, never the state, whose record it is,
  // who made it, or what pays for it (a drop-in holds no allowance).
  const spender =
    object.allowance && object.allowance.kind === "spender" ? object.allowance : undefined;
  // A plan that covers the person themselves, while they pay for what it does not (the people they
  // bring): the held record spends from it as a booked one does, where the object declares that.
  const holderId = spender ? input.values[spender.holder] : undefined;
  const covered = Boolean(holderId) && spender?.spendIn.includes(moves.held) === true;
  const reserved = new Set(
    [
      states.field,
      customer.field,
      customer.guardians?.madeBy,
      covered ? undefined : spender?.holder,
      spender?.waived,
      sellable.price,
      moves.order,
      moves.paidAt,
    ].filter((f): f is string => typeof f === "string"),
  );
  const writable = new Set([...customer.write, ...(tool?.sets ?? [])]);
  for (const name of Object.keys(input.values)) {
    if (reserved.has(name) || !writable.has(name)) {
      throw new ValidationError(`${object.name}.${name} cannot be set here`, { field: name });
    }
  }
  // A relation may point only at a record the buyer reads (staff read everything).
  if (caller.kind !== "staff") await assertBuyerSees(ctx, object, input.values);

  // Who pays (the order's Person) and who it is for (the record's Person).
  let payer: string | null;
  let email: string;
  let token: string | null = null;
  let created = false;
  if (caller.kind === "customer") {
    if (input.email !== undefined) {
      throw new ValidationError("You are signed in: the order uses your account's address", {
        field: "email",
      });
    }
    const account = await ctx.db
      .selectFrom("core_customer")
      .select("email")
      .where("id", "=", caller.customerId)
      .executeTakeFirst();
    if (!account) throw new NotFoundError("customer", caller.customerId);
    payer = caller.personId;
    email = account.email;
  } else if (caller.kind === "public") {
    // A guest: the address is checked as an address, never matched to a Person (ADR 0428).
    if (input.forPersonId !== undefined) throw new NotFoundError("person", input.forPersonId);
    const address = input.email ? normaliseCustomerEmail(input.email) : null;
    if (!input.email) {
      throw new ValidationError("An order needs the buyer's email address", { field: "email" });
    }
    if (!address || (await erasedAddresses(ctx.db, [address])).size > 0) {
      throw new ValidationError("That email address cannot be used", { field: "email" });
    }
    // No per-address limit: addresses cost nothing to vary. The per-class cap, counted in the
    // batch, is the guard (ADR 0560); the edge limits calls per client address.
    payer = null;
    email = address;
    token = newOrderToken();
  } else {
    if (!input.email) {
      throw new ValidationError("An order needs the buyer's email address", { field: "email" });
    }
    const buyer = await resolveBuyer(ctx, input.email);
    payer = buyer.personId;
    email = buyer.email;
    created = buyer.created;
  }
  let holder: string | null = payer;
  if (input.forPersonId !== undefined && input.forPersonId !== payer) {
    // A customer acts for a live dependant only, on an object that lets guardians write; staff
    // for any live Person. Anyone else is a Person that is not there.
    const ok =
      caller.kind === "customer"
        ? customer.guardians?.write === true &&
          (await isLiveDependant(ctx.db, caller.personId, input.forPersonId))
        : caller.kind === "staff"
          ? Boolean(
              await ctx.db
                .selectFrom("core_person")
                .select("id")
                .where("id", "=", input.forPersonId)
                .where("deleted_at", "is", null)
                .executeTakeFirst(),
            )
          : false;
    if (!ok) throw new NotFoundError("person", input.forPersonId);
    holder = input.forPersonId;
  }
  if (!holder && caller.kind !== "public") {
    // Staff naming an address several People share: an order may wait for staff to say whose,
    // a held place for a known caller may not.
    throw new ValidationError("That address belongs to more than one person: name the person", {
      rule: "buyer_unclear",
      field: "email",
    });
  }

  const currency = await loadOrderCurrency(ctx.db);
  if (!currency) throw noOrderCurrency();

  const orderId = newId("order");
  const host = hostView(ctx);
  const madeBy = customer.guardians?.madeBy;
  const after: Record<string, unknown> = {
    ...input.values,
    ...(holder ? { [customer.field]: holder } : {}),
    [states.field]: moves.held,
    ...(spender?.waived && !covered ? { [spender.waived]: true } : {}),
    ...(madeBy && payer && caller.kind === "customer" ? { [madeBy]: payer } : {}),
    ...(moves.order ? { [moves.order]: orderId } : {}),
  };
  // On hold is said first, before anything about the record itself (ADR 2060).
  await enforceHold(ctx, object, null, after, { written: {}, imported: false });
  // The record's own rules, judged as the caller's create would be (staff: only "closed"), with
  // the guard that what they are read through does not move before this batch commits.
  await assertCreateRules(host, object, after, caller.kind === "staff" ? "staff" : "customer");
  // A room's free times and limits, held to for a buyer as for their own booking (ADR 2181): the
  // record is made as the host, whose own writes these do not judge.
  if (caller.kind !== "staff") {
    await assertThingBookable(host, object, "", null, after, "customer");
  }
  if (input.inApp) {
    if (!(await usedInPerson(host, object, after))) {
      throw new ValidationError("This is used online, so it is bought on the website.", {
        rule: "online_only",
      });
    }
  }

  // The price of one: the tool's, else the declared path, else the setting, read now (ADR 0505's
  // reader).
  const reader = pathReader(host, object, after);
  /** What a place costs whoever has it, before their gear (ADR 2430). */
  const placeFor = async (personId: string | null) => {
    const { price, member } =
      input.price === undefined
        ? await priceFor(ctx, reader, object, currency, personId)
        : { price: input.price, member: false };
    if (price === UNREADABLE) throw notForSale();
    const amount = toMinorUnits(typeof price === "string" ? Number(price) : price, currency);
    const free = amount === 0 && mayBeFree(object, member);
    if (amount === null || amount < 0 || (amount === 0 && !free)) {
      throw new ValidationError("This has no price yet", { rule: "no_price" });
    }
    return { amount, member, free };
  };
  const place = await placeFor(caller.kind === "public" ? null : holder);
  // The gear borrowed or bought with it (ADR 2390) is paid on the same line, so a refund of the
  // booking gives all of it back.
  const gear = await gearForHeld(ctx, object, after);
  Object.assign(after, gear.values);
  const gearPrice = gear.due > 0 ? toMinorUnits(gear.due, currency) : 0;
  if (gearPrice === null) throw notForSale();
  const unitPrice = place.amount + gearPrice;
  const hold = input.inApp && moves.hold ? await reader.setting(moves.hold.setting) : null;
  const holdMinutes =
    typeof hold === "number" && Number.isFinite(hold)
      ? Math.min(Math.max(Math.round(hold), HOLD_MINUTES.least), HOLD_MINUTES.most)
      : HOLD_MINUTES.unset;
  const titled = moves.title ? await reader.read(moves.title) : null;
  const own = typeof titled === "string" && titled.trim() ? titled.trim() : object.label;
  // The record holds the price in the major unit, as a sellable's price field does.
  after[sellable.price] = unitPrice / 10 ** currencyDecimals(currency);

  // The adult's place with a child's (ADR 2271) is on the same order, with the gear of their own.
  const adultWith = object.agesOf?.adult;
  const adultField = adultWith?.gear ? after[adultWith.with] : null;
  const adultGear =
    adultWith?.gear && object.bringOf && adultField
      ? await gearForHeld(ctx, object, {
          ...after,
          [customer.field]: adultField,
          [object.bringOf.choices]: after[adultWith.gear] ?? null,
        })
      : null;
  const adultGearPrice = adultGear?.due ? toMinorUnits(adultGear.due, currency) : 0;
  if (adultGearPrice === null) throw notForSale();
  // They pay what they pay themselves, a member or not, whatever the child does.
  const adultPlace = adultField ? await placeFor(String(adultField)) : place;
  const adultPrice = adultPlace.amount + adultGearPrice;
  const titleWith = (names: readonly string[]) =>
    names.length ? `${own}, with ${listWords(names)}` : own;

  // The record, as the host: its held place is claimed in this batch (the database refuses one
  // past the places, and a second live record where the object declares one per Person).
  let adultId: string | null = null;
  const recordId = await createRecord(host, object, after, {
    by: "host",
    adult: {
      values: {
        ...adultGear?.values,
        [sellable.price]: adultPrice / 10 ** currencyDecimals(currency),
      },
      made: (id) => {
        adultId = id;
      },
    },
    seamSet: new Set(madeBy ? [madeBy] : []),
    // A Person staff's address made in this same batch cannot be read yet; every reference was
    // judged above.
    ...(created ? { checkReferences: false } : {}),
  });
  // At most so many unpaid guest holds on what it claims (migration 0690): counted in the batch,
  // after this one's claim, so two guests at once cannot both pass the last one.
  if (caller.kind === "public" && moves.holdCap && object.claims) {
    const on = after[object.claims.on];
    const target = object.fields.find((f) => f.name === object.claims?.on)?.options?.to;
    if (typeof on === "string" && target) {
      const capacity = await ctx.db
        .selectFrom("core_capacity")
        .select("places")
        .where("object_type", "=", target)
        .where("record_id", "=", on)
        .executeTakeFirst();
      const raw = await reader.setting(moves.holdCap.setting);
      const percent =
        typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : DEFAULT_HOLD_PERCENT;
      const places = Number(capacity?.places ?? 0);
      const cap = Math.max(1, Math.ceil((places * percent) / 100));
      // Signed-in members' own unpaid holds are not the guests': the trigger counts every unpaid
      // hold, so they are added to what it may count (read now; a member's hold made at the same
      // moment may count against guests once).
      const ownerField = customer.field;
      const stateField = states.field;
      const columnOf = (name: string) => {
        const f = object.fields.find((x) => x.name === name);
        return f ? viewColumnOf(f) : null;
      };
      const onColumn = columnOf(object.claims.on);
      const ownerColumn = columnOf(ownerField);
      const stateColumn = columnOf(stateField);
      let members = 0;
      if (onColumn && ownerColumn && stateColumn) {
        // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
        const counted = (await (ctx.db as any)
          .selectFrom(visibleSource(orgReader(ctx.db), object))
          .select((eb: { fn: { countAll: () => { as: (a: string) => unknown } } }) =>
            eb.fn.countAll().as("n"),
          )
          .where(onColumn, "=", on)
          .where(stateColumn, "=", moves.held)
          .where(ownerColumn, "is not", null)
          .executeTakeFirst()) as { n?: number } | undefined;
        members = Number(counted?.n ?? 0);
      }
      ctx.write(guardStatement("held_cap", target, on, cap + members));
    }
  }
  // A guardian's purchase for a child holds to the live link at commit (ADR 0540).
  if (caller.kind === "customer" && holder && holder !== caller.personId) {
    ctx.write(linkGuardStatement(caller.personId, holder));
  }
  // A child's place, and the adult's who needs one with them (ADR 2271): held by one order, paid
  // for or given back together.
  const held = [
    { id: recordId, unitPrice, title: titleWith(gear.names), place },
    ...(adultId
      ? [
          {
            id: adultId,
            unitPrice: adultPrice,
            title: titleWith(adultGear?.names ?? []),
            place: adultPlace,
          },
        ]
      : []),
  ];
  const priced = held.map(
    ({ id, unitPrice, title, place: { member, free } }, position): PricedLine => ({
      id: newId("orderLine"),
      position,
      object: object.name,
      recordId: id,
      title,
      quantity: 1,
      unitPrice,
      total: unitPrice,
      discount: 0,
      deposit: null,
      ...(member ? { member } : {}),
      ...(free && unitPrice === 0 ? { free } : {}),
    }),
  );
  // Nor before a parent or guardian signed that they may join (ADR 2232), as for a booking of their
  // own: the record above is the host's, which is not asked.
  // Nor with nobody to call in an emergency, where the business needs that (ADR 2383).
  if (caller.kind === "customer") {
    await requireSigned(ctx, holder);
    await requireContact(ctx, holder);
  }
  // What is free takes no card (ADR 2431).
  if (input.inApp && priced.some((line) => line.total > 0)) {
    await assertPaysInApp(ctx);
    await paymentsTarget(ctx.db);
  }
  const started = await createOrder(ctx, {
    id: orderId,
    priced,
    lines: held.map(({ id }) => ({ object: object.name, id, quantity: 1 })),
    personId: payer,
    // Who it is for: the booking's Person (a child a guardian buys for), not only who pays.
    participantId: holder,
    books: (await bookedThing(ctx, object, after)).what,
    email,
    placedAs: placedAs(caller),
    // Where it is held (a class at Harbour Road), for the money by location (ADR 2284).
    location: await reader.location(),
    pay: "full",
    accessHash: token ? await hashOrderToken(token) : null,
    agreements: input.agreements,
    code: input.code,
    // A tool's price is already what this person pays, and is what they were shown.
    ...(input.price !== undefined ? { noDeal: true } : {}),
    ...(input.inApp && moves.hold ? { holdMinutes } : {}),
  });
  if (caller.kind !== "staff") {
    gear.mustBeSaid();
    if (adultId && adultGear) {
      try {
        adultGear.mustBeSaid();
      } catch (error) {
        throw await aboutAdult(ctx, String(adultField), error);
      }
    }
  }
  return { ...started, recordId, token };
}

// --- What an order's moves do to the record ------------------------------------------------------

/**
 * Records being moved by the hooks below in the write now being planned, so the record's own hook
 * does not cancel the order that is moving it, nor the order's hook move it again. Keyed by the
 * write queue (every view of one invocation's context shares it), each id added for the one call
 * that moves it and removed after. Two writes racing on one record are kept apart by the
 * database, not by this: the transition history's unique current row fails the later batch.
 */
const movingNow = new WeakMap<object, Set<string>>();
async function whileMoving<T>(ctx: HandlerContext, id: string, run: () => Promise<T>): Promise<T> {
  const key = ctx.write as unknown as object;
  let set = movingNow.get(key);
  if (!set) {
    set = new Set();
    movingNow.set(key, set);
  }
  set.add(id);
  try {
    return await run();
  } finally {
    set.delete(id);
  }
}
const isMoving = (ctx: HandlerContext, id: string) =>
  movingNow.get(ctx.write as unknown as object)?.has(id) === true;

/** The record's stored values by registry name, read org-wide; null when gone or in the Trash. */
async function storedValues(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<Record<string, unknown> | null> {
  const row = await viewRow(ctx.db, visibleSource(orgReader(ctx.db), object), id);
  if (!row) return null;
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    const column = viewColumnOf(field);
    if (column && Object.hasOwn(row, column)) values[field.name] = row[column];
  }
  return values;
}

/**
 * Writes, in this batch, the refund the host owes on `orderId`: of the whole order (one per
 * order), or of one payment alone (`payment`: one per payment, ADR 0560).
 */
function oweRefund(
  ctx: HandlerContext,
  orderId: string,
  object: { name: string },
  recordId: string,
  entered: string,
  reason: string,
  /** One payment alone; with no payment named, that much of the whole order. */
  payment?: { paymentRef: string | null; amount: number },
): void {
  ctx.write(
    ctx.db
      .insertInto("core_sellable_refund_due")
      .values({
        id: newId("refundDue"),
        order_id: orderId,
        object_type: object.name,
        record_id: recordId,
        ...(payment ? { payment_ref: payment.paymentRef, amount: payment.amount } : {}),
        entered,
        reason,
        state: "due",
        created_at: ctx.now,
        updated_at: ctx.now,
      })
      .onConflict((oc) => oc.doNothing()),
  );
}

async function tellAdmins(ctx: HandlerContext, orderId: string, title: string, body: string) {
  const plan = await notifyStatements(
    ctx.db,
    {
      to: [{ role: "admin" }],
      type: "system.message",
      title,
      body,
      link: { kind: "record", object: "order", id: orderId },
      dedupeKey: `order.moves:${orderId}:${title}:${ctx.now}`,
      source: { actor: "system" },
    },
    ctx.now,
  );
  ctx.write(...plan.statements);
}

/**
 * A payment on an order that was no longer pending (ADR 0429), whose line moves a record: a
 * second payment on a paid order, or one after the order closed (its place went back). Exactly
 * that payment is owed back, on its own (the refund waits for a person, as every refund); the
 * paid order's first payment is never touched by it. In the payment's batch. Without the
 * provider's reference nothing can be refunded by the host: false, and staff refund it.
 */
export async function oweLateRefund(
  ctx: HandlerContext,
  orderId: string,
  payment: { paymentRef: string | null; amount: number; orderState: string },
): Promise<boolean> {
  if (!payment.paymentRef) return false;
  const lines = await ctx.db
    .selectFrom("core_order_line")
    .select(["object_type", "record_id"])
    .where("order_id", "=", orderId)
    .execute();
  const moved = lines.find((line) => movesOf(getObject(line.object_type)));
  if (!moved) return false;
  oweRefund(
    ctx,
    orderId,
    { name: moved.object_type },
    moved.record_id,
    payment.orderState === "paid" ? "duplicate_payment" : "late",
    payment.orderState === "paid"
      ? "Paid twice"
      : payment.orderState === "refunded"
        ? "Paid again after it was refunded"
        : "Paid after its place went back",
    { paymentRef: payment.paymentRef, amount: payment.amount },
  );
  return true;
}

/**
 * The Person a paid guest's address is theirs by (ADR 0428's rule), or null when it cannot be
 * any: an erased address, one only a Person in the Trash has, or no admin to make one for. Never
 * fails the payment's batch.
 */
async function matchGuest(
  ctx: HandlerContext,
  email: string,
): Promise<{ personId: string | null; created: boolean } | null> {
  if ((await erasedAddresses(ctx.db, [email])).size > 0) return null;
  const trashed = await ctx.db
    .selectFrom("core_person_emails as e")
    .innerJoin("core_person as p", "p.id", "e.person_id")
    .select("p.id")
    .where("e.email", "=", email)
    .where("p.deleted_at", "is not", null)
    .executeTakeFirst();
  if (trashed && (await sameEmailPeople(ctx.db, email)).length === 0) return null;
  try {
    return await resolveBuyer(ctx, email);
  } catch (error) {
    // No admin to create the Person for. Anything else (a database error) fails the payment's
    // batch, and the verified event is applied again.
    if (error instanceof ConfigError) return null;
    throw error;
  }
}

/** A paid guest record nobody can have: its place back (`expired`), its money owed back. */
async function release(
  ctx: HandlerContext,
  object: ObjectDefinition,
  moves: MovesDefinition,
  orderId: string,
  recordId: string,
  why: string,
): Promise<void> {
  const field = object.states?.field;
  if (!field) return;
  await whileMoving(ctx, recordId, () =>
    updateRecord(ctx, object, recordId, { [field]: moves.expired }, { by: "host" }),
  );
  oweRefund(ctx, orderId, object, recordId, why, "Paid, and could not be given to anyone");
}

/**
 * How many paid guest records still held for no one are read per tick. The set holds only those
 * (each needs an address several People share, not yet settled), and each leaves it when it is
 * settled or released, so it is read whole in practice; at most UNSETTLED_RELEASES are released.
 */
export const UNSETTLED_SCAN = 1000;
export const UNSETTLED_RELEASES = 20;

/**
 * Paid guest records still held for no one (the several People an address matched, not yet
 * settled by staff): the records themselves, still held and ownerless, of paid orders, so one
 * released or settled leaves the set and nothing else (another pack's guest orders) is in it.
 * The minute cron then releases each one that is due in a call of its own.
 */
export async function unsettledGuests(
  db: HandlerContext["db"],
  limit = UNSETTLED_SCAN,
): Promise<{ object: string; recordId: string; orderId: string }[]> {
  const out: { object: string; recordId: string; orderId: string }[] = [];
  for (const object of listObjects()) {
    const moves = movesOf(object);
    const states = object.states;
    const ownerField = object.customer?.field;
    if (!moves?.guest || !states || !ownerField) continue;
    const column = (name: string) => {
      const field = object.fields.find((f) => f.name === name);
      return field ? viewColumnOf(field) : null;
    };
    const stateColumn = column(states.field);
    const ownerColumn = column(ownerField);
    if (!stateColumn || !ownerColumn) continue;
    // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
    const rows = (await (db as any)
      .selectFrom(visibleSource(orgReader(db), object, "r"))
      // biome-ignore lint/suspicious/noExplicitAny: the join is on a registry-driven view.
      .innerJoin("core_order_line as l", (join: any) =>
        join.onRef("l.record_id", "=", "r.id").on("l.object_type", "=", object.name),
      )
      .innerJoin("core_order as o", "o.id", "l.order_id")
      .select(["r.id as record_id", "o.id as order_id"])
      .where(`r.${stateColumn}`, "=", moves.held)
      .where(`r.${ownerColumn}`, "is", null)
      .where("o.state", "=", "paid")
      .orderBy("o.paid_at")
      .limit(limit - out.length)
      .execute()) as { record_id: string; order_id: string }[];
    for (const row of rows) {
      out.push({ object: object.name, recordId: row.record_id, orderId: row.order_id });
    }
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * One paid guest record still held for no one, released and owed back if booking for it has
 * closed (staff did not say whose in time), admins told. In the calling operation's own batch, so
 * a conflict (staff settling it at the same moment) affects this record only. True if released.
 */
export async function releaseUnsettledGuest(
  ctx: HandlerContext,
  objectName: string,
  recordId: string,
): Promise<boolean> {
  const object = getObject(objectName);
  const moves = movesOf(object);
  const states = object?.states;
  const ownerField = object?.customer?.field;
  const until = states?.create?.window?.until;
  if (!object || !moves?.guest || !states || !ownerField || until === undefined) return false;
  const values = await storedValues(ctx, object, recordId);
  if (!values || values[states.field] !== moves.held || values[ownerField]) return false;
  const order = await orderOfRecord(ctx, object, recordId);
  if (!order || order.state !== "paid" || order.person_id) return false;
  const closes = await boundMoment(ctx, pathReader(ctx, object, values), until);
  if (closes !== null && Date.parse(ctx.now) < closes) return false;
  await release(ctx, object, moves, order.id, recordId, "unsettled");
  await tellAdmins(
    ctx,
    order.id,
    "A paid drop-in was released: nobody said whose it was",
    `Order ${order.id} was paid with an address several People share, and its Person was not ` +
      "set before booking closed. Its place went back and its refund is waiting in Approvals.",
  );
  return true;
}

/**
 * The record paid for gets its Person and moves to `paid`, or, when that Person already has a live
 * record where the object declares one per Person (they booked the class themselves), it is not
 * kept as a second one: it goes to `expired` (its place back), the refund is owed, and staff are
 * told. In the payment's (or order.setPerson's) batch.
 */
async function settle(
  ctx: HandlerContext,
  object: ObjectDefinition,
  moves: MovesDefinition,
  orderId: string,
  recordId: string,
  values: Record<string, unknown>,
  personId: string | null,
  /** The Person was made in this same batch (no one had the address): not readable yet. */
  made = false,
): Promise<void> {
  const states = object.states;
  const ownerField = object.customer?.field;
  if (!states || !ownerField) return;
  const owner = personId ?? (values[ownerField] as string | null | undefined) ?? null;
  if (owner && !values[ownerField]) {
    const clash = await liveTwin(ctx, object, recordId, { ...values, [ownerField]: owner });
    if (clash) {
      await whileMoving(ctx, recordId, () =>
        updateRecord(ctx, object, recordId, { [states.field]: moves.expired }, { by: "host" }),
      );
      oweRefund(ctx, orderId, object, recordId, "duplicate", "They already had a place on it");
      await tellAdmins(
        ctx,
        orderId,
        "A paid drop-in was a second booking",
        `Order ${orderId} paid for a place its buyer already had: it was not kept, and its ` +
          "refund is waiting in Approvals.",
      );
      return;
    }
  }
  // Paid as a visitor with the address of someone on hold: it stands, and staff are told (ADR 2060).
  if (owner && !made && !values[ownerField] && object.personRules) {
    const may = await personMay(ctx.db, owner, ctx.now);
    if (!may.book) {
      await tellAdmins(
        ctx,
        orderId,
        "Someone on hold paid as a visitor",
        `Order ${orderId} was paid as a visitor with the address of a person whose bookings are on ` +
          "hold. The booking stands: cancel it if they should not come.",
      );
    }
  }
  await whileMoving(ctx, recordId, () =>
    updateRecord(
      ctx,
      object,
      recordId,
      {
        ...(owner && !values[ownerField] ? { [ownerField]: owner } : {}),
        ...(moves.paidAt ? { [moves.paidAt]: ctx.now } : {}),
        [states.field]: moves.paid,
      },
      { by: "host", ...(made ? { checkReferences: false } : {}) },
    ),
  );
}

/** Another live record with the same values where the object declares one per Person. */
async function liveTwin(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  values: Record<string, unknown>,
): Promise<boolean> {
  const ownerField = object.customer?.field;
  for (const rule of object.unique ?? []) {
    if (!ownerField || !rule.fields.includes(ownerField)) continue;
    const stateField = object.states?.field;
    const columnOf = (name: string) => {
      const field = object.fields.find((f) => f.name === name);
      return field ? viewColumnOf(field) : null;
    };
    // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
    let q = (ctx.db as any)
      .selectFrom(visibleSource(orgReader(ctx.db), object))
      .select("id")
      .where("id", "!=", id);
    for (const name of rule.fields) {
      const column = columnOf(name);
      if (!column) return false;
      q = q.where(column, "=", values[name] ?? null);
    }
    const stateColumn = stateField ? columnOf(stateField) : null;
    if (stateColumn && rule.states?.length) q = q.where(stateColumn, "in", [...rule.states]);
    if (rule.whenEmpty !== undefined) {
      const column = columnOf(rule.whenEmpty);
      if (!column || (values[rule.whenEmpty] ?? null) !== null) continue;
      q = q.where(column, "is", null);
    }
    if (await q.executeTakeFirst()) return true;
  }
  return false;
}

const orderMoves: MoveHook = async (outer, move) => {
  // On a buyer's own call (order.cancel) the host moves the record, not the buyer.
  const ctx = hostView(outer);
  const from = move.from?.id ?? null;
  const to = move.to.id;
  const paid = to === "paid" || to === "part_paid";
  if (!paid && to !== "expired" && to !== "cancelled") return;
  // A reversed payment (ADR 0694) leaves a paid order part paid: what it moved stays moved.
  if (from === "paid") return;
  const later = from === "part_paid";
  const lines = await ctx.db
    .selectFrom("core_order_line")
    .select(["object_type", "record_id", "title"])
    .where("order_id", "=", move.id)
    .execute();
  for (const line of lines) {
    const object = getObject(line.object_type);
    const moves = movesOf(object);
    if (!object?.states || !moves) continue;
    const field = object.states.field;
    if (isMoving(ctx, line.record_id)) continue;
    const values = await storedValues(ctx, object, line.record_id);
    const state = values?.[field] ?? null;
    if (paid) {
      if (from === "expired") {
        // Honoured late (ADR 0429): the place was given back at expiry and may be someone
        // else's now. Refused whole: its refund is already owed.
        throw new ConflictError(
          `What this order held (${line.title}) went back when it expired: refund the payment instead`,
          { order: move.id, rule: "held_gone" },
        );
      }
      // A later payment of an order whose record moved at an earlier one (review of PR #426):
      // settled then, not released now.
      if (later && state === moves.paid) continue;
      if (state === moves.held && values) {
        const ownerField = object.customer?.field;
        let personId: string | null = null;
        let made = false;
        if (ownerField && !values[ownerField]) {
          // A guest's (ADR 0560): the address is matched to a Person now, by the rule a guest's
          // order uses (ADR 0428): one is theirs, none makes one, several wait for staff.
          const order = move.after as { personId?: string | null; email?: string | null };
          personId = order.personId ?? null;
          if (!personId) {
            // No address left (erased meanwhile, with the order's contact) matches no one.
            const buyer = order.email ? await matchGuest(ctx, order.email) : null;
            if (!buyer) {
              // Erased meanwhile, held by a Person in the Trash, or nobody to make one for: the
              // payment stands, the place goes back and its money is owed back.
              await release(ctx, object, moves, move.id, line.record_id, "unmatched");
              await tellAdmins(
                ctx,
                move.id,
                "A paid drop-in could not be given to anyone",
                `Order ${move.id} was paid, and its address cannot be matched to a Person on file ` +
                  "(erased, in the Trash, or no admin to create one for). Its place went back and " +
                  "its refund is waiting in Approvals.",
              );
              continue;
            }
            personId = buyer.personId;
            made = buyer.created;
            // A guest's drop-in landing on a minor tells staff (ADR 0644).
            if (personId && !made) await guestMinorNotice(ctx, { orderId: move.id }, personId);
            if (personId) {
              ctx.write(
                ctx.db
                  .updateTable("core_order")
                  .set({ person_id: personId })
                  .where("id", "=", move.id)
                  .where("person_id", "is", null),
              );
            }
          }
          // Several People have the address: paid, still held, until staff say whose
          // (order.setPerson, then `movesFollowPerson`).
          if (!personId) continue;
        }
        await settle(ctx, object, moves, move.id, line.record_id, values, personId, made);
        continue;
      }
      // Paid, but the record left its held place meanwhile: the buyer is owed their money, and
      // staff are told. The payment itself is applied.
      oweRefund(
        ctx,
        move.id,
        object,
        line.record_id,
        String(state ?? "gone"),
        "Paid after it was released",
      );
      await tellAdmins(
        ctx,
        move.id,
        "A payment arrived for something no longer held",
        `Order ${move.id} was paid for "${line.title}", which was no longer held for it. Its ` +
          "refund is waiting in Approvals.",
      );
      continue;
    }
    // Expired, or cancelled with nothing paid: the held place goes back.
    if (from === "pending" && state === moves.held) {
      await whileMoving(ctx, line.record_id, () =>
        updateRecord(ctx, object, line.record_id, { [field]: moves.expired }, { by: "host" }),
      );
    }
  }
};

/**
 * The lines of an order that move a record (`sellable.moves`, ADR 0560: a drop-in), each with
 * whether its record is in its paid state now and whose it is. Such an order is paid in full or not at all: its
 * record moves once, at the first payment, and there is no move back from paid (ADR 0694).
 */
export async function movedRecords(
  ctx: HandlerContext,
  orderId: string,
): Promise<{ object: string; recordId: string; paid: boolean; personId: string | null }[]> {
  const lines = await ctx.db
    .selectFrom("core_order_line")
    .select(["object_type", "record_id"])
    .where("order_id", "=", orderId)
    .execute();
  const out: { object: string; recordId: string; paid: boolean; personId: string | null }[] = [];
  for (const line of lines) {
    const object = getObject(line.object_type);
    const moves = movesOf(object);
    const field = object?.states?.field;
    if (!object || !moves || !field) continue;
    const values = await storedValues(ctx, object, line.record_id);
    const owner = object.customer ? values?.[object.customer.field] : null;
    out.push({
      object: line.object_type,
      recordId: line.record_id,
      paid: values?.[field] === moves.paid,
      personId: typeof owner === "string" ? owner : null,
    });
  }
  return out;
}

/**
 * An order that belonged to no one has its Person now (`order.setPerson`, staff, after merging the
 * People an address matched): a paid guest record still held for it is theirs and moves to
 * `paid`, or is refunded when they already have a place. In that operation's batch.
 */
export async function movesFollowPerson(
  ctx: HandlerContext,
  orderId: string,
  personId: string,
): Promise<void> {
  const order = await loadOrderRow(ctx.db, orderId);
  if (order.state !== "paid") return;
  const lines = await ctx.db
    .selectFrom("core_order_line")
    .select(["object_type", "record_id"])
    .where("order_id", "=", orderId)
    .execute();
  for (const line of lines) {
    const object = getObject(line.object_type);
    const moves = movesOf(object);
    const ownerField = object?.customer?.field;
    if (!object?.states || !moves || !ownerField) continue;
    const values = await storedValues(ctx, object, line.record_id);
    if (!values || values[object.states.field] !== moves.held || values[ownerField]) continue;
    await settle(ctx, object, moves, orderId, line.record_id, values, personId);
  }
}

/** The order a record was made with (one per record: order.start refuses it). */
async function orderOfRecord(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<OrderRow | null> {
  const line = await ctx.db
    .selectFrom("core_order_line")
    .select("order_id")
    .where("object_type", "=", object.name)
    .where("record_id", "=", id)
    .executeTakeFirst();
  return line ? loadOrderRow(ctx.db, line.order_id) : null;
}

const recordMoves: MoveHook = async (ctx, move) => {
  const moves = movesOf(move.object);
  if (!moves || !move.from) return;
  if (isMoving(ctx, move.id)) return;
  const from = move.from.id;
  const to = move.to.id;
  const leavesHeld = from === moves.held && to !== moves.paid;
  const refunds = from !== moves.held && moves.refund.includes(to);
  if (!leavesHeld && !refunds) return;
  const order = await orderOfRecord(ctx, move.object, move.id);
  if (!order) return;
  const label =
    move.object.fields
      .find((f) => f.name === move.object.states?.field)
      ?.options?.choices?.find((c) => c.value === to)?.label ?? to;
  if (leavesHeld) {
    // Released another way (its class cancelled): its unpaid order goes too, so the provider's
    // page cannot take money for it; a payment made anyway is a late one, owed back.
    if (order.state === "pending") {
      // This write moves the record itself: the order's hook must not move it again.
      await whileMoving(ctx, move.id, () =>
        changeOrder(ctx, order, "cancelled", { cancelled_at: ctx.now }, "host"),
      );
    } else if (order.state === "paid") {
      // Paid and still held (waiting for staff to say whose): the money is owed back.
      oweRefund(ctx, order.id, move.object, move.id, to, `${move.object.label}: ${label}`);
    }
    return;
  }
  if (order.state !== "paid") return;
  const reason = `${move.object.label}: ${label}`;
  // A late cancel gave part of the price back as credit, and they keep it (ADR 2240): only the
  // rest is owed.
  const credit = toMinorUnits(move.before ? creditGiven(move.before) : null, order.currency);
  if (!credit) return oweRefund(ctx, order.id, move.object, move.id, to, reason);
  const amount = order.total - credit;
  if (amount <= 0) return;
  oweRefund(ctx, order.id, move.object, move.id, to, `${reason} (part came back as credit)`, {
    paymentRef: null,
    amount,
  });
};

onRecordMove("order", orderMoves);
onEveryRecordMove(recordMoves);
