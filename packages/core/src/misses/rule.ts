// What a late cancel or a no-show costs (stage 164, ADR 2240), worked out from an object's
// `cancelRule` and the business's settings. One place answers it: the preview somebody reads before
// they cancel (operations/misses.ts), the write that cancels (enforce.ts) and what settles it once
// what was booked has started (settle.ts).
import {
  type CancelCost,
  type CancelStepNow,
  type CancelValue,
  cancelStepAt,
  type FreeYear,
  type MissReason,
} from "@composable-os/sdk";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { currencyDecimals, loadOrderCurrency, toMinorUnits } from "../orders/settings.ts";
import { boundMoment, type PathReader, pathReader, UNREADABLE } from "../records/windows.ts";
import { isTimezone, loadTimezone } from "../settings.ts";
import { orgReader } from "../visibility/index.ts";

export type CancelRule = NonNullable<ObjectDefinition["cancelRule"]>;
export type MissKind = "late" | "missed";
type Values = Record<string, unknown>;
type DbContext = Pick<HandlerContext, "db">;

export const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : null;
export const numberOf = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "" || typeof value === "symbol") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
export const flagOf = (value: unknown) =>
  value === true || value === 1 || value === "1" || value === "true";
/** An instant as the host writes them, or null. */
export const instantOf = (value: unknown): string | null => {
  const at = value instanceof Date ? value.getTime() : Date.parse(String(value ?? ""));
  return Number.isNaN(at) ? null : new Date(at).toISOString();
};

/** A business's own numbers, read from the settings an object's `cancelRule` names. */
export interface MissSettings {
  free: { count: number | null; each: boolean; year: FreeYear } | null;
  tooMany: {
    most: number;
    days: number;
    stopDays: number;
    cancels: boolean;
    sameDay: boolean;
  } | null;
  /** The visit of one that counts for nothing comes back. */
  givesBack: boolean;
}

export async function missSettings(rule: CancelRule, reader: PathReader): Promise<MissSettings> {
  const on = async (name: string | undefined) =>
    name !== undefined && flagOf(await reader.setting(name));
  const { free, tooMany } = rule;
  const most = tooMany ? numberOf(await reader.setting(tooMany.most)) : null;
  const year = free ? textOf(await reader.setting(free.year)) : null;
  return {
    free: free
      ? {
          count: numberOf(await reader.setting(free.count)),
          each: await on(free.each),
          year: year === "jul" || year === "joined" ? year : "jan",
        }
      : null,
    tooMany:
      tooMany && most !== null && most >= 1
        ? {
            most: Math.trunc(most),
            days: Math.max(1, Math.trunc(numberOf(await reader.setting(tooMany.days)) ?? 30)),
            stopDays: Math.max(
              1,
              Math.trunc(numberOf(await reader.setting(tooMany.stopDays)) ?? 7),
            ),
            cancels: await on(tooMany.cancels),
            sameDay: await on(tooMany.sameDay),
          }
        : null,
    givesBack: await on(rule.givesBack),
  };
}

/** What was booked, and how it is paid: what every answer below is worked out from. */
export interface Booked {
  rule: CancelRule;
  values: Values;
  reader: PathReader;
  settings: MissSettings;
  personId: string | null;
  startsAt: string | null;
  endsAt: string | null;
  zone: string;
  title: string;
  /** Paid for on its own (a drop-in): never a fee, at most part of the price back. */
  paidEach: boolean;
  /** Fees, and so free ones, are for this booking: its person pays by a plan the rule charges. */
  charged: boolean;
  /**
   * The place an adult has with a child (ADR 2271). A late cancel gives it back with the child's,
   * whoever cancels, so it uses the visit and no more: the fee, the free one and the count are the
   * child's alone.
   */
  withChild: boolean;
  currency: string | null;
  steps: CancelStepNow[];
  missedFee: number | null;
}

/** The value a rule names: the kind's own when it has one, else the setting's. */
async function setTo(reader: PathReader, from: CancelValue | undefined): Promise<unknown> {
  if (!from) return null;
  const own = from.field === undefined ? null : await reader.read(from.field);
  if (own === UNREADABLE) return null;
  return own === null || own === undefined || own === "" ? reader.setting(from.setting) : own;
}

/** The registry name of the object a booking is paid from, or null. */
async function holderObject(ctx: DbContext, object: ObjectDefinition, values: Values) {
  const spends = object.allowance?.kind === "spender" ? object.allowance : undefined;
  const holder = spends ? textOf(values[spends.holder]) : null;
  if (!holder) return null;
  const row = await ctx.db
    .selectFrom("core_allowance")
    .select("object_type")
    .where("record_id", "=", holder)
    .executeTakeFirst();
  return row?.object_type ?? null;
}

/** Reads what a booking is and what its rule says of it now. Null without a `cancelRule`. */
export async function readBooked(
  ctx: DbContext,
  object: ObjectDefinition,
  values: Values,
  reader: PathReader = pathReader(orgReader(ctx.db), object, values),
): Promise<Booked | null> {
  const rule = object.cancelRule;
  if (!rule) return null;
  const person = object.personRules?.person;
  const read = async (path: string | undefined) => {
    const value = path ? await reader.read(path) : null;
    return value === UNREADABLE ? null : value;
  };
  const zone = textOf(await read(rule.zone));
  const spends = object.allowance?.kind === "spender" ? object.allowance : undefined;
  const orderField = object.sellable?.moves?.order;
  const paidEach = orderField !== undefined && textOf(values[orderField]) !== null;
  const waived = spends?.waived !== undefined && flagOf(values[spends.waived]);
  let charged = !paidEach && !waived;
  if (charged && rule.feeFor && (await reader.setting(rule.feeFor.setting)) === "memberships") {
    const from = await holderObject(ctx, object, values);
    charged = from !== null && rule.feeFor.holders.includes(from);
  }
  const currency = await loadOrderCurrency(ctx.db);
  const amount = async (from: CancelValue | undefined) => {
    if (!charged || !currency) return null;
    const minor = toMinorUnits(numberOf(await setTo(reader, from)), currency);
    return minor && minor > 0 ? minor : null;
  };
  const steps: CancelStepNow[] = [{ from: null, cost: "free", fee: null, credit: null }];
  for (const step of rule.steps) {
    const from = await boundMoment(ctx, reader, step.from, "until");
    // A moment that cannot be worked out: the object's own windows refuse the move.
    if (from === null) continue;
    const costs =
      (paidEach && step.paidCosts ? textOf(await setTo(reader, step.paidCosts)) : null) ??
      textOf(await setTo(reader, step.costs));
    const cost: CancelCost = costs === "no" ? "no" : "uses";
    const credit = paidEach ? numberOf(await setTo(reader, step.credit)) : null;
    steps.push({
      from: new Date(from).toISOString(),
      cost,
      fee: cost === "uses" ? await amount(step.fee) : null,
      credit: cost === "uses" && credit && credit > 0 ? Math.min(credit, 100) : null,
    });
  }
  return {
    rule,
    values,
    reader,
    settings: await missSettings(rule, reader),
    personId: person ? textOf(values[person]) : null,
    startsAt: instantOf(await read(rule.starts)),
    endsAt: instantOf(await read(rule.ends)),
    zone: zone && isTimezone(zone) ? zone : (await loadTimezone(ctx.db)).timezone,
    title: textOf(await read(rule.title)) ?? object.label,
    paidEach,
    charged,
    withChild: withChildField(object) !== null && flagOf(values[withChildField(object) as string]),
    currency,
    steps,
    missedFee: await amount(rule.missedFee),
  };
}

/** The field saying a record is an adult's place with a child (`agesOf.adult.as`), or null. */
export const withChildField = (object: ObjectDefinition): string | null =>
  object.agesOf?.adult?.as ?? null;

/** Whether the year's free ones are for this one at all. */
export const mayBeFree = (booked: Booked, kind: MissKind): boolean =>
  booked.charged && !(kind === "late" && booked.withChild);

/** Until when a cancel is free; null when it always is, or that cannot be worked out. */
export const freeUntil = (booked: Booked): string | null =>
  booked.steps.find((s) => s.cost !== "free")?.from ?? null;

/**
 * Why a late cancel or a no-show of this booking counts for nothing, as far as the booking itself
 * says: it came up from the waitlist once a free cancel was over, or its time was changed since.
 */
export function neverCounts(object: ObjectDefinition, booked: Booked): MissReason | null {
  const promoted = object.claims?.waitlist?.promotedAt;
  const promotedAt = promoted ? instantOf(booked.values[promoted]) : null;
  const until = freeUntil(booked);
  if (promotedAt && until && promotedAt >= until) return "waitlist";
  const was = instantOf(booked.values.bookedStart);
  if (was && booked.startsAt && was !== booked.startsAt) return "changed";
  return null;
}

/** Whether a fee applies to this booking at all: what an empty count of free ones means. */
export const anyFee = (booked: Booked): boolean =>
  Boolean(booked.missedFee || booked.steps.some((s) => s.fee));

/** What it costs before free ones are counted: the fee, and the part of the price given back. */
export function costOf(
  booked: Booked,
  kind: MissKind,
  at: string,
): { fee: number | null; credit: number | null } {
  if (kind === "missed") return { fee: booked.missedFee, credit: null };
  const step = cancelStepAt(booked.steps, at);
  return { fee: booked.withChild ? null : (step?.fee ?? null), credit: step?.credit ?? null };
}

/**
 * The part of a booking's price that has come back as credit, in the major unit: what the record
 * says once it is settled. Before that it is only what would come back.
 */
export const creditGiven = (values: Values): number | null =>
  values.missOutcome === "used" || values.missOutcome === "let_off"
    ? numberOf(values.missCredit) || null
    : null;

/** The states of a kind of miss, its visit given back or not. */
export const statesOf = (rule: CancelRule, kind: MissKind): string[] =>
  (kind === "late"
    ? [rule.late, rule.back.late]
    : [rule.missed, rule.back.missed, rule.gone?.state, rule.gone?.back]
  ).filter((s): s is string => s !== undefined);

/** The states of a no-show whose visit has not come back: turned up late or not, or place gone. */
export const missedStates = (rule: CancelRule): string[] =>
  [rule.missed, rule.gone?.state].filter((s): s is string => s !== undefined);

/** Where a miss in `state` goes when its visit comes back; null when it has, or is no miss. */
export const backFrom = (rule: CancelRule, state: string | null): string | null => {
  if (state === null) return null;
  if (state === rule.late) return rule.back.late;
  if (state === rule.gone?.state) return rule.gone.back;
  return state === rule.missed ? (rule.back.missed ?? null) : null;
};

/** Whether a state is a late cancel's or a no-show's, its visit given back or not. */
export const kindOf = (rule: CancelRule, state: string | null): MissKind | null =>
  state === null
    ? null
    : statesOf(rule, "late").includes(state)
      ? "late"
      : statesOf(rule, "missed").includes(state)
        ? "missed"
        : null;

/** An amount in the major unit, as a record holds one. */
export const major = (minor: number, currency: string) => minor / 10 ** currencyDecimals(currency);
