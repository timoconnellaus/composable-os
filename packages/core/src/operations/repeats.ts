// The same booking every week (stage 166, ADR 2260): the steps of the `repeats` behaviour
// (repeats/index.ts).
//
//   repeat.take     the host books one repeat's place on one class, or joins its waitlist, by the
//                   rules the Person's own press would meet, in one batch with the note of it
//   repeat.settle   the host notes that one was not booked and why, or that it was dealt with
//   repeat.ask      the host stops booking a repeat whose weekly class has no class at its time any
//                   more, until someone says whether to follow it
//   repeat.may      whether someone may set one on a class, by the gym's setting and their plan
//
// The first three are the minute cron's (`runRepeatsDue`), as the host, as the waitlist's are:
// automation actor and system origin only, never on MCP, never a customer's.
import type { CrmDb } from "@composable-os/db";
import { REPEAT_ALLOWED } from "@composable-os/sdk";
import { z } from "zod";
import { enforceEntry } from "../agreements/enforce.ts";
import { heldTerms } from "../allowance/held.ts";
import { openUse } from "../allowance/records.ts";
import type { EventSink } from "../automations/types.ts";
import { boughtOnce, gearForRepeat } from "../bring/enforce.ts";
import { enforceContactEntry } from "../care/enforce.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { requireSigned } from "../family/signed.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { GateFloor } from "../gate.ts";
import { invoke } from "../invoke.ts";
import { locationOfRecord } from "../locations/index.ts";
import { enforceNeedsEntry } from "../needs/enforce.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { bookedPerson } from "../person-stops/enforce.ts";
import { assertCreateRules } from "../records/states.ts";
import { extensionSettingValues, readCache } from "../records/windows.ts";
import {
  bookingTimes,
  type Coming,
  comingOf,
  followsAsked,
  hasMade,
  lookAgainStatement,
  madeOn,
  madeValues,
  matchesOf,
  planRepeat,
  type Repeat,
  type RepeatTarget,
  repeatFrom,
  repeatsOf,
  repeatsOn,
  repeatsToLookAt,
  repeatTargets,
  textOf,
} from "../repeats/index.ts";
import { onRepeatMade } from "../repeats/made.ts";
import { SYSTEM_USER } from "../users.ts";
import { orgReader } from "../visibility/index.ts";
import { readAllowance } from "./allowance.ts";
import { createRecord, loadRecord, updateRecord } from "./record.ts";

const objectName = z.string().min(1).max(81);
const recordId = z.string().min(1).max(64);

function assertSystem(ctx: { origin: { surface: string } }, name: string): void {
  if (ctx.origin.surface !== "system") {
    throw new ForbiddenError(`${name} is the host's own step: only the platform calls it`, {
      rule: "repeat",
      reason: "host_only",
    });
  }
}

function requireRepeats(name: string): RepeatTarget {
  const target = repeatsOf(getObject(name));
  if (!target) throw new ValidationError(`${name} does not repeat`, { field: "object" });
  return target;
}

/** The repeat as it is now, still on; anything else is someone's change since the cron read it. */
async function liveRepeat(ctx: HandlerContext, t: RepeatTarget, id: string): Promise<Repeat> {
  const stored = await loadRecord(ctx, t.object, id);
  if (!stored) throw new NotFoundError(t.object.name, id);
  const repeat = repeatFrom(t, id, stored.values);
  if (!repeat || stored.values[t.object.states?.field as string] !== t.def.state) {
    throw new ConflictError(`${t.object.label} is no longer on`, {
      rule: "repeat",
      reason: "moved_meanwhile",
    });
  }
  return repeat;
}

/** What came of one class, on the repeat. `through` never goes back, nor past what was dealt with. */
const outcome = (
  t: RepeatTarget,
  repeat: Repeat,
  on: { id: string; through: string },
  reason: string | null,
  now: string,
): Record<string, unknown> => ({
  ...(repeat.through === null || on.through > repeat.through
    ? { [t.def.through]: on.through }
    : {}),
  [t.def.last.on]: on.id,
  [t.def.last.reason]: reason,
  [t.def.last.at]: now,
});

/** Where a repeat is, as its own field keeps it; nothing for one that is at no location. */
const whereOf = (t: RepeatTarget, at: string | null): Record<string, unknown> => {
  const located = t.object.located;
  return located && !located.via && at ? { [located.field]: at } : {};
};

/** A class, and when it starts. */
async function classOf(ctx: HandlerContext, t: RepeatTarget, on: string) {
  const stored = await loadRecord(ctx, t.claimed, on);
  const at = Date.parse(String(stored?.values[t.def.on.starts] ?? ""));
  if (!stored || Number.isNaN(at)) throw new NotFoundError(t.claimed.name, on);
  return { values: stored.values, startsAt: new Date(at).toISOString() };
}

export const repeatTake = defineOperation({
  name: "repeat.take",
  description:
    "Platform use only (the minute cron, as the host): book one repeat's place on one class, as " +
    "booking opens for its person, judged by every rule their own booking would meet; or, with " +
    "wait, join the class's waitlist. Notes the class as dealt with in the same batch.",
  input: z.object({
    object: objectName,
    id: recordId,
    on: recordId.describe("The class"),
    wait: z.boolean().default(false),
  }),
  output: z.object({ id: z.string(), state: z.string() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  auditSummary: (output) => ({ made: output.id, state: output.state }),
  async handler(input, ctx) {
    assertSystem(ctx, "repeat.take");
    const t = requireRepeats(input.object);
    const repeat = await liveRepeat(ctx, t, input.id);
    const claimed = await classOf(ctx, t, input.on);
    const { startsAt } = claimed;
    const state = input.wait
      ? t.makes.claims?.waitlist?.state
      : (t.makes.states?.initial as string | undefined);
    if (!state) throw new ValidationError(`${t.makes.label} has no waitlist`, { rule: "waitlist" });
    const values = madeValues(t, repeat, input.on, state);
    const gear = t.makes.bringOf?.choices;
    if (gear && values[gear] && (await hasMade(ctx.db, t, repeat.id))) {
      values[gear] = boughtOnce(values[gear]);
    }
    const adultGear = t.makes.agesOf?.adult?.gear;
    if (adultGear && values[adultGear] && (await hasMade(ctx.db, t, repeat.id))) {
      values[adultGear] = boughtOnce(values[adultGear]);
    }
    const { opens } = await bookingTimes(ctx.db, t, values, ctx.now, readCache());
    // Judged as at the moment booking opens: the host is a little ahead of it, so that nobody who
    // presses Book as it opens is before someone whose place is kept every week.
    const now = new Date(Math.max(Date.parse(ctx.now), opens ?? 0)).toISOString();
    const early = Object.create(ctx, { now: { value: now } }) as HandlerContext;
    if (t.def.kept && !input.wait) {
      const { [t.def.kept]: kept } = await extensionSettingValues(
        ctx.db,
        t.object.extension as string,
      );
      const most = kept === null || kept === undefined || kept === "" ? Number.NaN : Number(kept);
      if (Number.isFinite(most) && (await repeatsOn(ctx.db, t, input.on)) >= most) {
        throw new ConflictError("The places kept for repeats are taken", {
          rule: "repeat",
          reason: "kept_taken",
        });
      }
    }
    await assertCreateRules(early, t.makes, values, "customer");
    // The host's own records are not asked for needs, a parent's signature (ADR 2232) or
    // agreements; this one is the Person's, so each week is asked them again: a skill may have run
    // out since the last. Ages, and the adult with a child, are asked as it is made (`asPerson`).
    await enforceNeedsEntry(early, t.makes, null, values, "customer", { written: values });
    await requireSigned(early, bookedPerson(t.makes, null, values));
    await enforceContactEntry(early, t.makes, null, values, "customer", false);
    await enforceEntry(early, t.makes, null, values, "customer");
    if (input.wait) {
      const { assertWaiting } = await import("../capacity/waitlist.ts");
      await assertWaiting(ctx, t.makes, values);
    }
    // Who set it for them (a parent) is written as it is when they book themselves (ADR 0540).
    const madeBy = t.makes.customer?.guardians?.madeBy;
    const id = await createRecord(ctx, t.makes, values, {
      by: "host",
      // Their age that day, and the adult with them, are asked as they would be of their own press.
      asPerson: true,
      ...(madeBy ? { seamSet: new Set([madeBy]) } : {}),
    });
    await updateRecord(
      ctx,
      t.object,
      input.id,
      {
        ...outcome(
          t,
          repeat,
          { id: input.on, through: startsAt },
          input.wait ? "waiting" : null,
          ctx.now,
        ),
        // Its weekly class went to another location, and it with it.
        ...whereOf(t, await locationOfRecord(ctx, t.claimed, claimed.values)),
      },
      { by: "host", while: t.def.state },
    );
    return { id, state };
  },
});

export const repeatSettle = defineOperation({
  name: "repeat.settle",
  description:
    "Platform use only (the minute cron, as the host): note on a repeat that a class was not " +
    "booked, and why. It is tried again on the next one.",
  input: z.object({
    object: objectName,
    id: recordId,
    on: recordId,
    reason: z.string().min(1).max(100),
    through: z.iso
      .datetime()
      .optional()
      .describe("How far this deals with, when sooner than the class starts (one moved later)"),
  }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    assertSystem(ctx, "repeat.settle");
    const t = requireRepeats(input.object);
    const repeat = await liveRepeat(ctx, t, input.id);
    const { startsAt } = await classOf(ctx, t, input.on);
    await updateRecord(
      ctx,
      t.object,
      input.id,
      outcome(
        t,
        repeat,
        {
          id: input.on,
          through: input.through && input.through < startsAt ? input.through : startsAt,
        },
        input.reason,
        ctx.now,
      ),
      { by: "host", while: t.def.state },
    );
    return { id: input.id };
  },
});

export const repeatAsk = defineOperation({
  name: "repeat.ask",
  description:
    "Platform use only (the minute cron, as the host): a repeat's weekly class has no class at " +
    "its time any more. It books nothing until someone says whether to follow the new time.",
  input: z.object({
    object: objectName,
    id: recordId,
    suggests: z
      .object({
        weekday: z.number().int(),
        minute: z.number().int(),
        location: recordId.nullable().default(null).describe("Where the class is now"),
      })
      .nullable(),
  }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    assertSystem(ctx, "repeat.ask");
    const t = requireRepeats(input.object);
    await liveRepeat(ctx, t, input.id);
    await updateRecord(
      ctx,
      t.object,
      input.id,
      {
        [t.object.states?.field as string]: t.def.asks,
        [t.def.suggests.weekday]: input.suggests?.weekday ?? null,
        [t.def.suggests.minute]: input.suggests?.minute ?? null,
        ...whereOf(t, input.suggests?.location ?? null),
      },
      { by: "host", from: t.def.state },
    );
    return { id: input.id };
  },
});

/** Why someone may not set a repeat themselves: the gym has them off, or their plan has not. */
async function refusedTo(
  ctx: Pick<HandlerContext, "db" | "now">,
  t: RepeatTarget,
  person: string,
  on: string,
): Promise<"nobody" | "plans" | null> {
  const allowed = t.def.allowed;
  if (!allowed) return null;
  const settings = await extensionSettingValues(ctx.db, t.object.extension as string);
  const who = REPEAT_ALLOWED.find((value) => value === settings[allowed.setting]) ?? "nobody";
  if (who !== "plans") return who === "nobody" ? "nobody" : null;
  const terms = await heldTerms(
    { ...orgReader(ctx.db), now: ctx.now },
    t.makes,
    { [t.on]: on, [t.def.person]: person },
    allowed.held,
  );
  return terms.some((term) => term !== null && term > 0) ? null : "plans";
}

export const repeatMay = defineOperation({
  name: "repeat.may",
  description:
    "Whether someone may set a repeat of their own on a record (a class): why is nobody when the " +
    "organisation has repeats off, plans when nothing they hold allows it, null when they may. " +
    "Staff may name any person; a signed-in customer asks about themselves or a child they act " +
    "for. Staff may always set one for them. Read-only.",
  input: z.object({
    object: objectName.describe("The object whose records are repeats"),
    on: recordId.describe("The class"),
    person: recordId.optional().describe("Left out: the customer asking"),
  }),
  output: z.object({ may: z.boolean(), why: z.enum(["nobody", "plans"]).nullable() }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const t = requireRepeats(input.object);
    await ctx.records.get(t.claimed.name, input.on).catch(() => {
      throw new NotFoundError(t.claimed.name, input.on);
    });
    const person = await askedFor(ctx, input.person);
    const why = await refusedTo(ctx, t, person, input.on);
    return { may: why === null, why };
  },
});

export const repeatLeft = defineOperation({
  name: "repeat.left",
  description:
    "How many uses are left, in all, on what paid for the last one a repeat booked (a pack of " +
    "10): null when it was not booked, or is paid from something that is unlimited or starts " +
    "again each week or month. For the message that a pack is nearly used up. Read-only.",
  input: z.object({ object: objectName, id: recordId }),
  output: z.object({ left: z.number().int().nullable() }),
  permission: "records:read",
  risk: "read",
  mcp: { expose: false },
  async handler(input, ctx) {
    const t = requireRepeats(input.object);
    const { values } = await ctx.records.get(t.object.name, input.id).catch(() => {
      throw new NotFoundError(t.object.name, input.id);
    });
    const person = textOf(values[t.def.person]);
    const on = textOf(values[t.def.last.on]);
    const made = person && on ? await madeOn(ctx.db, t, person, on) : [];
    for (const id of made) {
      const use = await openUse(ctx, { object: t.makes.name, id });
      if (!use) continue;
      const view = await readAllowance(ctx, use.object, use.record, ctx.now, { asHost: true });
      return { left: view.per === "total" ? view.period.left : null };
    }
    return { left: null };
  },
});

/** The Person asked about: staff's choice, or the customer or a live dependant of theirs. */
async function askedFor(ctx: HandlerContext, person: string | undefined): Promise<string> {
  const caller = ctx.principal;
  if (caller.kind !== "customer") {
    if (!person) throw new ValidationError("Say who it is for", { field: "person" });
    return person;
  }
  if (!person || person === caller.personId) return caller.personId;
  const { isLiveDependant } = await import("../visibility/guardians.ts");
  if (!(await isLiveDependant(ctx.db, caller.personId, person))) {
    throw new NotFoundError("person", person);
  }
  return person;
}

export const repeatOperations = [
  repeatTake,
  repeatSettle,
  repeatAsk,
  repeatMay,
  repeatLeft,
] as const;

/**
 * A repeat being made, by anyone (operations/record-create.ts): of a class that is on at that time,
 * by someone who may. The host fills when it was set, and the weekly class it is of.
 */
onRepeatMade(async (ctx, object: ObjectDefinition, values, by) => {
  const t = repeatsOf(object);
  if (!t) return {};
  const repeat = repeatFrom(t, "", values);
  const coming = repeat ? await comingOf(orgReader(ctx.db).db, t, repeat.of, ctx.now) : [];
  const matches = repeat ? matchesOf(repeat, coming) : [];
  // Two at one time (two rooms): the one it is set from, when it says which.
  const named = matchesNamed(repeat, coming, textOf(values[t.def.last.on]));
  const first = named ?? matches[0];
  if (!repeat || !first) {
    throw new ValidationError("There is no class at that time to repeat", {
      rule: "repeat",
      reason: "no_class",
      field: t.def.weekday,
    });
  }
  // Following a class that moved is the weekly booking they had, which goes on whatever the setting
  // says now, and whatever the class has come to ask for.
  const follows = by === "customer" && (await followsAsked(ctx.db, t, repeat));
  if (by === "customer" && !follows) {
    const why = await refusedTo(ctx, t, repeat.person, first.id);
    if (why) {
      throw new ForbiddenError(
        why === "nobody"
          ? "Repeating a class is turned off here"
          : "Repeating a class does not come with what they hold",
        { rule: "repeat", reason: why },
      );
    }
  }
  // The gear is asked for once, here, and kept for each week (ADR 2390).
  const gear = t.def.gear
    ? {
        [t.def.gear]: await gearForRepeat(
          ctx,
          t.makes,
          madeValues(t, repeat, first.id),
          by === "customer" && !follows,
        ),
      }
    : {};
  return {
    ...gear,
    [t.def.setAt]: textOf(values[t.def.setAt]) ?? ctx.now,
    [t.def.series]:
      repeat.series ?? named?.series ?? matches.find((c) => c.series !== null)?.series ?? null,
  };
});

/** The class a repeat is set from, when it is one of those at its day and time. */
const matchesNamed = (repeat: Repeat | null, coming: readonly Coming[], id: string | null) =>
  coming.find((c) => c.id === id && c.weekday === repeat?.weekday && c.minute === repeat.minute);

export interface RepeatsDueOptions {
  floor?: GateFloor;
  clock?: () => Date;
  events?: EventSink;
  /** The most repeats one tick looks at. Default 100; the rest wait for the next tick. */
  max?: number;
}

export interface RepeatsDueResult {
  looked: number;
  booked: number;
  waiting: number;
  refused: number;
  asked: number;
  failed: number;
}

interface Refusal {
  code?: string;
  rule?: string;
  reason?: string;
}

function refusalOf(error: unknown): Refusal {
  const e = error as { code?: unknown; details?: { rule?: unknown; reason?: unknown } };
  return {
    ...(typeof e.code === "string" ? { code: e.code } : {}),
    ...(typeof e.details?.rule === "string" ? { rule: e.details.rule } : {}),
    ...(typeof e.details?.reason === "string" ? { reason: e.details.reason } : {}),
  };
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Another write came between: read again on the next tick. */
const RACED = new Set(["moved_meanwhile", "spent_meanwhile", "changed_meanwhile", "not_full"]);

/**
 * The minute cron's step for repeats (ADR 2260): each live repeat whose time to be looked at has
 * come, in the order they were set, is booked on every class whose booking is about to open for its
 * Person. One that is refused is noted with the reason and tried again on the next class; one full
 * joins the waitlist when it asks to; two writes that raced are tried again on the next tick. A
 * quiet minute is one read for each object that repeats.
 */
export async function runRepeatsDue(
  db: CrmDb,
  { floor, clock, events, max = 100 }: RepeatsDueOptions = {},
): Promise<RepeatsDueResult> {
  const result = { looked: 0, booked: 0, waiting: 0, refused: 0, asked: 0, failed: 0 };
  const now = () => (clock?.() ?? new Date()).toISOString();
  const ctx = {
    actor: "automation" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: "system.repeats" },
    db,
    ...(floor ? { floor } : {}),
    ...(clock ? { clock } : {}),
    ...(events ? { events } : {}),
  };

  /** Books one class for one repeat. False: stop here, and look again on the next tick. */
  const take = async (t: RepeatTarget, repeat: Repeat, on: Coming): Promise<boolean> => {
    const step = { object: t.object.name, id: repeat.id, on: on.id };
    let refusal: Refusal;
    try {
      await invoke("repeat.take", step, ctx);
      result.booked += 1;
      return true;
    } catch (error) {
      refusal = refusalOf(error);
      if (!refusal.rule && refusal.code !== "conflict") logged("booked", step, error);
    }
    if (refusal.rule === "capacity" && repeat.waits) {
      try {
        await invoke("repeat.take", { ...step, wait: true }, ctx);
        result.waiting += 1;
        return true;
      } catch (error) {
        refusal = refusalOf(error);
      }
    }
    if (refusal.reason && RACED.has(refusal.reason)) return false;
    // The approval policy denies the host's step: nothing is written until it is lifted.
    if (refusal.code === "denied") {
      logged("booked: the approval policy denies it", step, refusal);
      return false;
    }
    await settle(step, reasonOf(refusal));
    return true;
  };
  const settle = async (
    step: { object: string; id: string; on: string; through?: string },
    reason: string,
  ) => {
    result.refused += 1;
    try {
      await invoke("repeat.settle", { ...step, reason }, ctx);
    } catch (error) {
      if (refusalOf(error).reason !== "moved_meanwhile") logged("noted", step, error);
    }
  };
  const logged = (what: string, step: object, error: unknown) => {
    result.failed += 1;
    console.error(`repeats: a repeat could not be ${what}`, { ...step, error: messageOf(error) });
  };

  for (const t of repeatTargets()) {
    const due = await repeatsToLookAt(db.query, t, now(), max);
    const coming = new Map<string, Promise<Coming[]>>();
    const cache = readCache();
    // Classes read together, then every repeat in the order it was set.
    for (const repeat of due) {
      result.looked += 1;
      try {
        const list = coming.get(repeat.of) ?? comingOf(db.query, t, repeat.of, now());
        coming.set(repeat.of, list);
        // What someone holds is read afresh for each: one before them may have been theirs.
        const plan = await planRepeat(db.query, t, repeat, await list, now(), {
          ...readCache(),
          records: cache.records,
          settings: cache.settings,
        });
        if (plan.gone) {
          await invoke(
            "repeat.ask",
            { object: t.object.name, id: repeat.id, suggests: plan.gone.suggests },
            ctx,
          );
          result.asked += 1;
          continue;
        }
        let done = true;
        for (const { on, movedFrom } of plan.steps) {
          if (movedFrom) {
            const step = { object: t.object.name, id: repeat.id, on: on.id, through: movedFrom };
            await settle(step, "class_moved");
          } else if (!(await take(t, repeat, on))) {
            done = false;
            break;
          }
        }
        if (done) await db.batch([lookAgainStatement(t, repeat.id, plan.nextAt)]);
      } catch (error) {
        if (refusalOf(error).reason === "moved_meanwhile") continue;
        logged("looked at", { object: t.object.name, id: repeat.id }, error);
      }
    }
  }
  return result;
}

/** The word a refusal is kept as on the repeat, for the message about it. */
function reasonOf(refusal: Refusal): string {
  if (refusal.rule === "repeat" || refusal.rule === "allowance" || refusal.rule === "waitlist") {
    return refusal.reason ?? refusal.rule;
  }
  return refusal.rule ?? "unavailable";
}
