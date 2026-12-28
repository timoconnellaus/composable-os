// Late cancels and no-shows (stage 164, ADRs 2240 to 2242), for any object with a `cancelRule`.
//
//   misses.preview   a customer, their own booking; staff, anyone's: what cancelling costs now
//   misses.mine      a customer, themselves or a child; staff, anyone: free ones and misses so far
//   misses.letOff    a person on the staff, from a pack's tool: the fee, the visit and the count
//                    all go back
//   misses.settle    the host's own minute cron: one that is due comes to what it costs, once
//   runMissesDue     that cron's step
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import { MISS_REASONS } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import type { EventSink } from "../automations/types.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { GateFloor } from "../gate.ts";
import { invoke } from "../invoke.ts";
import { columnOf, freeOnes, missesNow } from "../misses/count.ts";
import { cancelClosed } from "../misses/enforce.ts";
import {
  anyFee,
  type Booked,
  costOf,
  freeUntil,
  mayBeFree,
  missedStates,
  missSettings,
  neverCounts,
  readBooked,
  refundsTo,
} from "../misses/rule.ts";
import { letOffMiss, NO_SHOW_SETTLES_MS, settleMiss } from "../misses/settle.ts";
import "../misses/undo.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { isStaffPersonsCall } from "../records/anyway.ts";
import { viewColumnOf } from "../records/columns.ts";
import { pathReader } from "../records/windows.ts";
import { loadTimezone } from "../settings.ts";
import { SYSTEM_USER } from "../users.ts";
import { unknownObject } from "../visibility/customer.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import { type AnyRow, orgReader, ownedSource, visibleSource } from "../visibility/index.ts";
import { loadRecord } from "./record.ts";

const objectName = z.string().min(1).max(81);
const recordId = z.string().min(1).max(64);

type Ruled = ObjectDefinition & { cancelRule: NonNullable<ObjectDefinition["cancelRule"]> };

function ruled(name: string): Ruled {
  const object = getObject(name);
  if (!object?.cancelRule || !object.states) throw unknownObject(name);
  return object as Ruled;
}

/** The host's own reads for a customer's call, with the customer still the one acting. */
function asHost(ctx: HandlerContext): HandlerContext {
  const caller = ctx.onBehalfOf ?? ctx.principal;
  if (caller.kind === "staff") return ctx;
  return Object.create(ctx, {
    principal: { value: orgReader(ctx.db).principal },
    onBehalfOf: { value: caller },
  }) as HandlerContext;
}

/** A booking the caller may read: a customer's own or their child's, or staff's by their scope. */
async function readable(ctx: HandlerContext, object: ObjectDefinition, id: string) {
  const caller = ctx.onBehalfOf ?? ctx.principal;
  if (caller.kind !== "staff") {
    // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view.
    const own = (await (ctx.db as any)
      .selectFrom(ownedSource({ principal: caller }, object))
      .select("id")
      .where("id", "=", id)
      .executeTakeFirst()) as AnyRow | undefined;
    if (!own) throw new NotFoundError(object.name, id);
  }
  const record = await loadRecord(asHost(ctx), object, id);
  if (!record) throw new NotFoundError(object.name, id);
  return record;
}

const freeOut = z
  .object({
    allowed: z.number().describe("How many a year cost nothing"),
    used: z.number(),
    year: z.string().describe('The year they are counted in: "2027", or "2026 to 2027"'),
  })
  .nullable();

const tooManyOut = z
  .object({
    most: z.number().describe("This many stops them booking ahead"),
    days: z.number().describe("Counted over this many days"),
    stopDays: z.number().describe("For this many days"),
    count: z.number().describe("How many they have now"),
  })
  .nullable();

const costNow = z.enum(["free", "used", "fee", "part", "free_one", "nothing_counted", "refused"]);
const stepsOut = z
  .array(
    z.object({
      from: z.string().nullable().describe("From when (ISO 8601); null: from when it is booked"),
      cost: z.enum(["free", "uses", "share", "amount", "no"]),
      charge: z.number().nullable().describe("With share or amount: in minor units"),
    }),
  )
  .describe("What a cancel costs from each moment on, earliest first");
const stepsOf = (booked: Booked): z.infer<typeof stepsOut> =>
  booked.steps.map(({ from, cost, charge }) => ({ from, cost, charge }));
const currencyOut = z.string().nullable();

async function countsOf(
  ctx: HandlerContext,
  object: Ruled,
  booked: Pick<Booked, "settings" | "zone">,
  personId: string | null,
  options: { kind: "late" | "missed"; fees: boolean; except?: string },
) {
  if (!personId) return { free: null, tooMany: null };
  const { settings, zone } = booked;
  const except = options.except ? { except: options.except } : {};
  const free = await freeOnes(ctx, object, object.cancelRule, settings, {
    personId,
    at: ctx.now,
    zone,
    kind: options.kind,
    fees: options.fees,
    ...except,
  });
  const { tooMany } = settings;
  return {
    free: free && { allowed: free.allowed, used: free.used, year: free.label },
    tooMany: tooMany && {
      most: tooMany.most,
      days: tooMany.days,
      stopDays: tooMany.stopDays,
      count: await missesNow(ctx, object, object.cancelRule, settings, {
        personId,
        zone,
        now: ctx.now,
        due: true,
        ...except,
      }),
    },
  };
}

export const missesPreview = defineOperation({
  name: "misses.preview",
  description:
    "What cancelling a booking now would cost, before anyone confirms: nothing, the visit, an " +
    "amount on the next payment, one of the year's free ones, or that it can't be cancelled any " +
    "more; until when it was free; and how many they have missed. By the same rule and clock as " +
    "the cancel itself. A customer asks of their own bookings and their children's. Read-only.",
  input: z.object({ object: objectName, id: recordId }),
  output: z.object({
    cost: costNow.describe(
      "free: in time. used: the visit is used. fee: used, and `fee` is charged. free_one: late, " +
        "but one of the year's free ones. nothing_counted: late, but it does not count (`why`). " +
        "part: it costs `charge` in place of the visit, which comes back. refused: it can't be " +
        "cancelled",
    ),
    charge: z.number().nullable().describe("With part: what it costs, in minor units"),
    chargeOn: z
      .enum(["next_payment", "kept", "there"])
      .nullable()
      .describe(
        "With part: on their next payment, kept of what they paid (the rest, `back`, comes back " +
          "to them), or still to pay at the business",
      ),
    back: z.number().nullable().describe("With part: what comes back, of what they paid"),
    backTo: z.enum(["card", "credit"]).nullable().describe("With `back`: where it goes"),
    steps: stepsOut,
    freeUntil: z.string().nullable().describe("When a free cancel ends, or ended (ISO 8601)"),
    fee: z.number().nullable().describe("In minor units of `currency`, tax included"),
    feeAfterFree: z
      .number()
      .nullable()
      .describe("With free_one: what the next one costs, in minor units"),
    credit: z
      .number()
      .nullable()
      .describe("For one paid on its own: the percent of its price that comes back as credit"),
    paidEach: z.boolean().describe("Paid for on its own, not from a plan or pass"),
    currency: currencyOut,
    why: z.enum(MISS_REASONS.map((r) => r.value)).nullable(),
    givesBack: z.boolean().describe("With nothing_counted: the visit comes back"),
    free: freeOut,
    tooMany: tooManyOut,
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = ruled(input.object);
    const { values } = await readable(ctx, object, input.id);
    const host = asHost(ctx);
    const booked = await readBooked(host, object, values);
    if (!booked) throw unknownObject(input.object);
    const { fee, credit, charge, back } = costOf(booked, "late", ctx.now);
    const until = freeUntil(booked);
    const late = until !== null && ctx.now >= until;
    const why = late ? neverCounts(object, booked) : null;
    const fees = anyFee(booked);
    const { free, tooMany } = await countsOf(host, object, booked, booked.personId, {
      kind: "late",
      fees,
      except: input.id,
    });
    const freeOne = mayBeFree(booked, "late") && free !== null && free.used < free.allowed;
    const customer = (ctx.onBehalfOf ?? ctx.principal).kind !== "staff";
    const cost: z.infer<typeof costNow> = !late
      ? "free"
      : customer && cancelClosed(booked, ctx.now)
        ? "refused"
        : why
          ? "nothing_counted"
          : freeOne
            ? "free_one"
            : charge
              ? "part"
              : fee
                ? "fee"
                : "used";
    return {
      cost,
      charge: cost === "part" ? charge : null,
      chargeOn:
        cost !== "part"
          ? null
          : booked.paidEach
            ? ("kept" as const)
            : booked.owing
              ? ("there" as const)
              : ("next_payment" as const),
      back: cost === "part" ? back : null,
      backTo:
        cost !== "part" || !back
          ? null
          : refundsTo(object, booked)
            ? ("card" as const)
            : ("credit" as const),
      steps: stepsOf(booked),
      freeUntil: until,
      fee: cost === "fee" ? fee : null,
      feeAfterFree: cost === "free_one" ? fee : null,
      credit: cost === "used" ? credit : null,
      paidEach: booked.paidEach,
      currency: booked.currency,
      why,
      givesBack: booked.settings.givesBack,
      free: mayBeFree(booked, "late") ? free : null,
      tooMany,
    };
  },
});

export const missesTerms = defineOperation({
  name: "misses.terms",
  description:
    "What cancelling a booking not made yet would cost, from each moment on, for a pack's own tool " +
    "to show before somebody books: the values it would be made with. By the same rule as the " +
    "cancel itself. Nothing is made. Read-only.",
  input: z.object({ object: objectName, values: z.record(z.string(), z.unknown()) }),
  output: z.object({ currency: currencyOut, steps: stepsOut }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = ruled(input.object);
    const booked = await readBooked(asHost(ctx), object, input.values);
    if (!booked) throw unknownObject(input.object);
    return { currency: booked.currency, steps: stepsOf(booked) };
  },
});

export const missesMine = defineOperation({
  name: "misses.mine",
  description:
    "How many of this year's free late cancels someone has used, and how many bookings they have " +
    "missed lately against the number that stops them booking ahead. A customer reads their own, " +
    "or a child's; staff give personId. Read-only.",
  input: z.object({
    object: objectName,
    personId: recordId.optional().describe("Left out: the customer asking"),
  }),
  output: z.object({ late: freeOut, missed: freeOut, tooMany: tooManyOut }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = ruled(input.object);
    const caller = ctx.onBehalfOf ?? ctx.principal;
    let personId = input.personId;
    if (caller.kind === "customer") {
      personId ??= caller.personId;
      if (
        personId !== caller.personId &&
        !(await isLiveDependant(ctx.db as Kysely<CoreDatabase>, caller.personId, personId))
      ) {
        throw new NotFoundError("person", personId);
      }
    } else {
      if (!personId) throw new ValidationError("Say who", { field: "personId" });
      const row = await ctx.db
        .selectFrom(visibleSource(ctx, "person"))
        .select("id")
        .where("id", "=", personId)
        .executeTakeFirst();
      if (!row) throw new NotFoundError("person", personId);
    }
    const host = asHost(ctx);
    const rule = object.cancelRule;
    // No booking in hand: the settings alone say whether a fee, and so a free one, applies.
    const reader = pathReader(orgReader(ctx.db), object, {});
    const settings = await missSettings(rule, reader);
    const fees = [...rule.steps.map((s) => s.fee), rule.missedFee];
    let any = false;
    for (const fee of fees) {
      if (fee?.setting && Number(await reader.setting(fee.setting)) > 0) any = true;
    }
    const { timezone: zone } = await loadTimezone(ctx.db);
    const of = (kind: "late" | "missed") =>
      countsOf(host, object, { settings, zone }, personId ?? null, { kind, fees: any });
    const [late, missed] = [await of("late"), await of("missed")];
    return {
      late: late.free,
      missed: rule.missed && settings.free?.each ? missed.free : null,
      tooMany: late.tooMany,
    };
  },
});

export const missesLetOff = defineOperation({
  name: "misses.letOff",
  description:
    "Let someone off a late cancel or a no-show, with a reason. The fee comes off their next " +
    "payment, or comes back as credit once it was taken; the visit goes back on their plan or " +
    "pass; and it stops counting, so a stop on booking ahead it led to ends. A person on the " +
    "staff only, from a pack's tool: never an AI, an automation or a customer. Audited.",
  input: z.object({
    object: objectName,
    id: recordId,
    reason: z.string().trim().min(1).max(300),
  }),
  output: z.object({
    id: z.string(),
    fee: z.number().nullable().describe("The fee taken back, in the major unit"),
    visit: z.boolean().describe("The visit came back"),
    lifted: z.boolean().describe("They can book ahead again"),
    currency: currencyOut,
  }),
  permission: "records:write",
  risk: "write",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (!isStaffPersonsCall(ctx)) {
      throw new ForbiddenError("Only a person on the staff may let someone off", {
        rule: "let_off_person",
      });
    }
    const object = ruled(input.object);
    // One they can read themselves, by their own scope.
    await readable(ctx, object, input.id);
    const done = await letOffMiss(ctx, object, input.id, input.reason);
    return { ...done, currency: await loadOrderCurrency(ctx.db as Kysely<CoreDatabase>) };
  },
});

// --- The host's own step --------------------------------------------------------------------------

/** How far back the sweep looks: what started longer ago than this is no longer settled. */
export const MISSES_LOOKBACK_DAYS = 14;

/** The bookings of `object` due to be settled at `now`, the longest missed first. */
async function dueMisses(
  db: Kysely<CoreDatabase>,
  object: Ruled,
  now: string,
  options: { limit: number; id?: string; after?: { at: string; id: string } },
): Promise<{ id: string; at: string }[]> {
  const { cancelRule: rule } = object;
  const col = (name: string) => sql.ref(`r.${columnOf(object, name)}`);
  const state = col(object.states?.field as string);
  const parts = rule.starts.split(".");
  const relation = parts.length > 1 ? object.fields.find((f) => f.name === parts[0]) : undefined;
  const target = relation?.options?.to ? getObject(relation.options.to) : undefined;
  if (parts.length > 1 && !target) return [];
  /** The column of what was booked's time, which is on the record or on the one it names. */
  const time = (path: string) => {
    const local = path.split(".").at(-1) as string;
    if (!target) return sql`CAST(${col(local)} AS timestamptz)`;
    const field = target.fields.find((f) => f.name === local);
    const column = field ? viewColumnOf(field) : null;
    return sql`CAST(${sql.ref(`a.${column}`)} AS timestamptz)`;
  };
  const at = sql`CAST(${now} AS timestamptz)`;
  const ended = new Date(Date.parse(now) - NO_SHOW_SETTLES_MS).toISOString();
  const oldest = new Date(Date.parse(now) - MISSES_LOOKBACK_DAYS * 86_400_000).toISOString();
  const missedAt = sql`CAST(${col("missedAt")} AS timestamptz)`;
  const { rows } = await sql<{ id: string; at: string | Date }>`
    SELECT r.id AS id, ${missedAt} AS at FROM ${sql.table(object.source)} r
    ${target && relation ? sql`JOIN ${sql.table(target.source)} a ON a.id = ${sql.ref(`r.${viewColumnOf(relation)}`)}` : sql``}
    WHERE ${missedAt} IS NOT NULL AND ${col("missOutcome")} IS NULL
      AND ${time(rule.starts)} > CAST(${oldest} AS timestamptz)
      AND ((${state} = ${rule.late} AND (${object.claims ? sql`${time(rule.starts)} <= ${at}` : sql`TRUE`} OR ${col("missWhy")} IS NOT NULL))
        ${rule.missed ? sql`OR (${state} IN (${sql.join(missedStates(rule))}) AND ${time(rule.ends)} <= CAST(${ended} AS timestamptz))` : sql``})
      ${options.id ? sql`AND r.id = ${options.id}` : sql``}
      ${options.after ? sql`AND (${missedAt}, r.id) > (CAST(${options.after.at} AS timestamptz), ${options.after.id})` : sql``}
    ORDER BY ${missedAt}, r.id LIMIT ${options.limit}`.execute(db);
  return rows.map((r) => ({ id: r.id, at: new Date(r.at).toISOString() }));
}

export const missesSettle = defineOperation({
  name: "misses.settle",
  description:
    "Platform use only (the minute cron, as the host): settle one late cancel or no-show that is " +
    "due: a free one, a fee on the next payment, the visit used, or nothing; and stop booking " +
    "ahead when it is one too many. Each is settled once.",
  input: z.object({ object: objectName, id: recordId }),
  output: z.object({ id: z.string(), outcome: z.string() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  auditSummary: (output) => ({ settled: output.id, outcome: output.outcome }),
  async handler(input, ctx) {
    // The host's own step, never a pack automation's (which also runs as the automation actor).
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("misses.settle is the host's own step: only the platform calls it", {
        rule: "misses",
        reason: "host_only",
      });
    }
    const object = ruled(input.object);
    const db = ctx.db as Kysely<CoreDatabase>;
    if (!(await dueMisses(db, object, ctx.now, { limit: 1, id: input.id })).length) {
      throw new ConflictError(`${object.label} is not due to be settled`, {
        rule: "misses",
        reason: "not_due",
      });
    }
    return settleMiss(ctx, object, input.id);
  },
});

export const missesOperations = [
  missesPreview,
  missesTerms,
  missesMine,
  missesLetOff,
  missesSettle,
] as const;

export interface MissesDueOptions {
  floor?: GateFloor;
  clock?: () => Date;
  events?: EventSink;
  /** The most one tick tries. Default 200; the rest next tick. */
  maxPerTick?: number;
}

const PAGE = 50;

/**
 * The minute cron's step: every late cancel and no-show that is due, the longest missed first, one
 * batch each and one after the other, so the first of someone's two is the free one. One that
 * fails is logged and passed by. With no `cancelRule` declared it reads nothing.
 */
export async function runMissesDue(
  db: CrmDb,
  { floor, clock, events, maxPerTick = 200 }: MissesDueOptions = {},
): Promise<{ settled: number; failed: number }> {
  const result = { settled: 0, failed: 0 };
  const now = (clock?.() ?? new Date()).toISOString();
  const ctx = {
    actor: "automation" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: "system.misses" },
    db,
    ...(floor ? { floor } : {}),
    ...(clock ? { clock } : {}),
    ...(events ? { events } : {}),
  };
  let budget = maxPerTick;
  for (const object of listObjects()) {
    if (!object.cancelRule || !object.states) continue;
    let after: { at: string; id: string } | undefined;
    while (budget > 0) {
      let rows: { id: string; at: string }[];
      try {
        rows = await dueMisses(db.query as Kysely<CoreDatabase>, object as Ruled, now, {
          limit: Math.min(PAGE, budget),
          ...(after ? { after } : {}),
        });
      } catch (error) {
        result.failed += 1;
        console.error("misses: what is due could not be read", {
          object: object.name,
          error: error instanceof Error ? error.message : String(error),
        });
        break;
      }
      if (!rows.length) break;
      for (const row of rows) {
        budget -= 1;
        try {
          await invoke("misses.settle", { object: object.name, id: row.id }, ctx);
          result.settled += 1;
        } catch (error) {
          // Settled or put right since it was read: nothing to do.
          if (error instanceof ConflictError) continue;
          result.failed += 1;
          console.error("misses: one could not be settled", {
            object: object.name,
            id: row.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      after = rows.at(-1);
    }
  }
  return result;
}
