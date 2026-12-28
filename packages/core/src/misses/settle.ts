// Settling a late cancel or a no-show, and taking it back (stage 164, ADRs 2240 and 2242).
//
// A late cancel is settled when what was booked starts, because only then is it known whether
// someone else took the place, or, of something booked by one person alone, on the next minute; a
// no-show half an hour after it ends, when the list has been put right. One that can never count (enforce.ts says why) is settled on the next minute. Each is
// settled once: the fee's occasion is the miss, and the batch fails if it was settled meanwhile.
//
// Letting someone off undoes all of it, before the fee was paid or after: the amount comes off
// their next payment, or comes back as credit; the visit goes back; and it stops counting, so a stop
// that no longer has enough behind it ends.

import type { CoreDatabase } from "@composable-os/db";
import type { MissOutcome, MissReason } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { firstNameOf } from "../agreements/copy.ts";
import { makeUpOf } from "../allowance/make-ups.ts";
import { rowValues } from "../allowance/records.ts";
import { keptBack } from "../capacity/keeps.ts";
import { ConflictError, NotFoundError } from "../errors.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord, updateRecord } from "../operations/record.ts";
import { oweRefund } from "../orders/moves.ts";
import { toMinorUnits } from "../orders/settings.ts";
import { addPendingCharge } from "../owing/charges.ts";
import { queueStopMail, startMessage, stopRecipients } from "../person-stops/mail.ts";
import { untilDay } from "../person-stops/may.ts";
import { cancelBookings, upcomingBookings } from "../person-stops/upcoming.ts";
import { queueStillInState } from "../records/still-in-state.ts";
import { loadTimezone } from "../settings.ts";
import { creditExpiry } from "../stored-value/expiry.ts";
import { ensureCredit, issue } from "../stored-value/ledger.ts";
import { addLocalDays, localDateStart, localParts } from "../time/local.ts";
import { isChild } from "../visibility/guardians.ts";
import {
  columnOf,
  freeOnes,
  missesNow,
  payerOf,
  queueOutcomeStill,
  settledCount,
  unsettledGuard,
} from "./count.ts";
import {
  anyFee,
  type Booked,
  backFrom,
  creditGiven,
  kindOf,
  major,
  mayBeFree,
  numberOf,
  readBooked,
  refundsTo,
  textOf,
} from "./rule.ts";
import { liftStop, liveStop, occasionOf, undoFee } from "./undo.ts";

type Values = Record<string, unknown>;

/** A no-show is settled this long after what was booked ends: the list may still be put right. */
export const NO_SHOW_SETTLES_MS = 30 * 60_000;

/** The field of `object` that says who made a booking for the Person: a parent. */
const madeByOf = (object: ObjectDefinition, values: Values) => {
  const field = object.customer?.guardians?.madeBy;
  return field ? textOf(values[field]) : null;
};

/**
 * Whether someone else took the place a late cancel gave back, or the same person booked it again.
 * A full class of 10 with 10 in it and two late cancels had both places taken; with 9 in it, one:
 * the place whoever cancelled first gave back.
 */
export async function placeTaken(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  id: string,
  booked: Booked,
): Promise<MissReason | null> {
  const { claims } = object;
  const { rule, values } = booked;
  const on = claims ? textOf(values[claims.on]) : null;
  const state = object.states?.field;
  const person = object.personRules?.person;
  if (!claims || !on || !state || !person) return null;
  const { rows } = await sql<Values>`SELECT * FROM ${sql.table(object.source)} r
    WHERE ${sql.ref(`r.${columnOf(object, claims.on)}`)} = ${on}`.execute(ctx.db);
  const all = rows.map((row) => {
    const is = rowValues(object, row);
    const holds =
      (claims.held.includes(String(is[state])) || claims.confirmed.includes(String(is[state]))) &&
      !(claims.unless && is[claims.unless.field] === true);
    return { id: String(row.id), values: is, holds };
  });
  const again = (who: unknown) => all.some((b) => b.holds && b.values[person] === who);
  if (again(values[person])) return "rebooked";
  const counter = await ctx.db
    .selectFrom("core_capacity")
    .select(["places", "held", "taken"])
    .where("object_type", "=", claims.object)
    .where("record_id", "=", on)
    .executeTakeFirst();
  if (!counter || counter.places === null) return null;
  // Joining online takes no place, so giving it back leaves none to take.
  if (claims.unless && values[claims.unless.field] === true) return null;
  const late = all
    .filter(
      (b) =>
        textOf(b.values.missedAt) !== null &&
        (b.values[state] === rule.late || b.values[state] === rule.back.late) &&
        !(claims.unless && b.values[claims.unless.field] === true) &&
        !again(b.values[person]),
    )
    .sort(
      (a, b) =>
        String(a.values.missedAt).localeCompare(String(b.values.missedAt)) ||
        a.id.localeCompare(b.id),
    );
  const given = Number(counter.held) + Number(counter.taken);
  // Places kept back are nobody's: they stand on the counter, but nobody took them (ADR 2333).
  const gone = given - (await keptBack(ctx.db, claims.object, on)) + late.length - counter.places;
  const mine = late.findIndex((b) => b.id === id);
  return mine >= 0 && mine < gone ? "taken" : null;
}

export interface Settled {
  id: string;
  outcome: MissOutcome;
}

/** Settles one: what it costs, or why it costs nothing. The caller has checked that it is due. */
export async function settleMiss(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<Settled> {
  const stored = await loadRecord(ctx, object, id);
  if (!stored) throw new NotFoundError(object.name, id);
  const { values } = stored;
  const booked = await readBooked(ctx, object, values);
  const stateField = object.states?.field as string;
  const state = textOf(values[stateField]);
  const kind = booked ? kindOf(booked.rule, state) : null;
  const missedAt = textOf(values.missedAt);
  if (!booked || !kind || !missedAt || values.missOutcome) {
    throw new ConflictError("This is already settled", { rule: "miss_settled" });
  }
  const { rule, settings, personId, zone, currency } = booked;
  if (!ctx.simulation) {
    const settled = await settledCount(ctx, object, personId);
    ctx.write(unsettledGuard(ctx, object, id, personId, settled));
    queueStillInState(ctx, object, id, state);
  }
  const back = backFrom(rule, state) as string;
  const save = (set: Values, returns: boolean) =>
    updateRecord(ctx, object, id, returns ? { ...set, [stateField]: back } : set, {
      by: "host",
      ...(returns ? { from: state as string } : {}),
    });

  const why =
    (textOf(values.missWhy) as MissReason | null) ??
    (kind === "late" ? await placeTaken(ctx, object, id, booked) : null);
  const none = { missFee: null, missCredit: null };
  if (why) {
    await save({ ...none, missOutcome: "none", missWhy: why }, settings.givesBack);
    return { id, outcome: "none" };
  }
  // What they were told when they cancelled, whatever the business has changed since.
  const fee = currency ? toMinorUnits(numberOf(values.missFee), currency) : null;
  const free =
    personId && mayBeFree(booked, kind)
      ? await freeOnes(ctx, object, rule, settings, {
          personId,
          at: missedAt,
          before: missedAt,
          zone,
          kind,
          fees: Boolean(fee) || anyFee(booked),
          except: id,
        })
      : null;
  let outcome: MissOutcome = "used";
  // Told it was a free one, it is one, whatever the business has changed since.
  if (values.missFree === true || (free && free.used < free.allowed)) {
    outcome = "free";
    await save({ ...none, missOutcome: outcome }, true);
  } else if (fee && personId) {
    outcome = "fee";
    const day = untilDay(booked.startsAt ?? ctx.now, ctx.now, zone);
    const what = kind === "late" ? "Late cancel" : "No-show";
    await addPendingCharge(ctx, {
      personId: await payerOf(ctx.db as Kysely<CoreDatabase>, personId, madeByOf(object, values)),
      amount: fee,
      title: `${what} (${booked.title.slice(0, 80)}, ${day})`,
      rule: "cancel_rule",
      occasion: occasionOf(object, id, missedAt),
    });
    // It cost part of the price in place of the visit: the visit goes back.
    await save({ missOutcome: outcome, missCredit: null }, values.missBack === true);
  } else {
    const credit = currency ? toMinorUnits(numberOf(values.missCredit), currency) : null;
    const order = refundsTo(object, booked);
    if (credit && order) {
      oweRefund(
        ctx,
        order,
        object,
        id,
        state as string,
        `Part of ${booked.title}, cancelled late`,
        {
          paymentRef: null,
          amount: credit,
        },
      );
    } else if (credit && currency && personId) {
      issue(ctx, {
        storedValueId: await ensureCredit(ctx, personId, currency),
        amount: credit,
        rule: "refund",
        expiresAt: await creditExpiry(ctx.db, ctx.now),
        why: `Part of ${booked.title}, cancelled late`,
      });
    }
    await save({ missOutcome: outcome, missFee: null }, false);
  }
  if (personId && !booked.guest && !(kind === "late" && booked.withChild))
    await stopIfTooMany(ctx, object, id, booked, personId);
  return { id, outcome };
}

/** Stops the Person booking ahead when this miss is one too many. */
async function stopIfTooMany(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  booked: Booked,
  personId: string,
): Promise<void> {
  const { rule, settings, zone } = booked;
  const { tooMany } = settings;
  if (!tooMany) return;
  const before = await missesNow(ctx, object, rule, settings, {
    personId,
    zone,
    now: ctx.now,
    except: id,
  });
  if (before + 1 < tooMany.most) return;
  const live = await liveStop(ctx.db as Kysely<CoreDatabase>, personId, ctx.now);
  if (live) return;
  // A stop is the Person's, wherever they book: its days are the business's, as people read them.
  const { timezone } = await loadTimezone(ctx.db as Kysely<CoreDatabase>);
  const today = localParts(ctx.now, timezone);
  const endsAt = new Date(
    localDateStart(addLocalDays(today, tooMany.stopDays), timezone),
  ).toISOString();
  let cancelled = 0;
  if (tooMany.cancels) {
    const bookings = await upcomingBookings(ctx, personId, endsAt);
    await cancelBookings(ctx, bookings);
    cancelled = bookings.length;
  }
  const words = [
    `${before + 1} missed in ${tooMany.days} days.`,
    ...(tooMany.sameDay ? ["A free place on the day can still be booked."] : []),
  ].join(" ");
  const stopId = newId("personStop");
  ctx.write(
    ctx.db.insertInto("core_person_stop").values({
      id: stopId,
      person_id: personId,
      kind: "missed",
      covers: "bookings",
      words,
      note: null,
      starts_at: ctx.now,
      ends_at: endsAt,
      set_by: null,
      set_at: ctx.now,
    }),
  );
  const db = ctx.db as Kysely<CoreDatabase>;
  const { to } = await stopRecipients(db, personId);
  const child = (await isChild(db, personId)) ? await firstNameOf(db, personId) : null;
  queueStopMail(
    ctx,
    { id: stopId, personId, endsAt },
    to,
    startMessage({
      child,
      covers: "bookings",
      until: endsAt,
      words,
      cancelled,
      now: ctx.now,
      zone: timezone,
    }),
  );
  ctx.postActivity({
    subject: `Booking ahead stopped until ${untilDay(endsAt, ctx.now, timezone)}`,
    payload: { kind: "person_hold", action: "started", holdId: stopId, cancelled },
    links: [{ object: "person", id: personId }],
  });
}

// --- Letting someone off --------------------------------------------------------------------------

export interface LetOff {
  id: string;
  /** The fee taken back, in the major unit; null when there was none. */
  fee: number | null;
  /** The visit came back. */
  visit: boolean;
  /** They can book ahead again. */
  lifted: boolean;
}

/** Staff let someone off: the fee, the visit and the count all go back. */
export async function letOffMiss(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  reason: string,
): Promise<LetOff> {
  const stored = await loadRecord(ctx, object, id);
  if (!stored) throw new NotFoundError(object.name, id);
  const { values } = stored;
  const booked = await readBooked(ctx, object, values);
  const stateField = object.states?.field as string;
  const state = textOf(values[stateField]);
  const kind = booked ? kindOf(booked.rule, state) : null;
  const given = kind !== null && booked !== null && backFrom(booked.rule, state) === null;
  // A visit staff gave back before it was missed (`returnUse`) was never a miss.
  if (!booked || !kind || values.missOutcome === "let_off" || (given && !values.missedAt)) {
    throw new ConflictError("There is nothing to let them off", { rule: "miss_not_there" });
  }
  const { rule } = booked;
  queueStillInState(ctx, object, id, state);
  queueOutcomeStill(ctx, object, id, values.missOutcome);
  const charged = values.missOutcome === "fee";
  if (charged) await undoFee(ctx, object, id, values, `Let off: ${reason}`);
  const lifted = await liftStop(ctx, object, id, booked);
  // Part of the price came back as credit when they cancelled: the rest does now, once.
  const { currency, personId } = booked;
  const part = currency ? toMinorUnits(creditGiven(values), currency) : null;
  const priceField = object.sellable?.price;
  const price =
    part && priceField && currency ? toMinorUnits(numberOf(values[priceField]), currency) : null;
  const rest = part && price ? price - part : 0;
  if (rest > 0 && currency && personId) {
    issue(ctx, {
      storedValueId: await ensureCredit(ctx, personId, currency),
      amount: rest,
      rule: "refund",
      expiresAt: await creditExpiry(ctx.db, ctx.now),
      why: `Let off: ${reason}`,
    });
  }
  const back = backFrom(rule, state);
  const visit = !part && back !== null;
  // A make-up was given for it: they keep that, and the visit is not back as well (ADR 2422).
  const instead = visit && (await makeUpOf(ctx, object, id)) !== null;
  await updateRecord(
    ctx,
    object,
    id,
    {
      missOutcome: "let_off",
      missFee: null,
      missCredit: rest > 0 && currency && price ? major(price, currency) : creditGiven(values),
      missWhy: null,
      letOffReason: reason,
      letOffAt: ctx.now,
      letOffBy: ctx.extension?.tool?.calledBy?.account ?? ctx.user.id,
      ...(visit ? { [stateField]: back } : {}),
    },
    { by: "host", ...(visit ? { from: state as string } : {}) },
  );
  return { id, fee: charged ? numberOf(values.missFee) : null, visit: visit && !instead, lifted };
}
