// The waitlist's operations (stage 31a step 5, ADR 0520). A place given back before the cut-off is
// handed to the waitlist in the batch that gives it back (capacity/waitlist.ts); these move it on:
//
//   waitlist.promote    the host moves one waiter into the class, from a current read (ADR 0437):
//                       from waiting or not at all, before the cut-off, taking the waitlist's hold
//                       and spending what the move spends, in one batch
//   waitlist.passOver   the host notes that a waiter could not be moved in (their spend was
//                       refused) and why; they stay waiting, in their place
//   waitlist.release    the host gives back the waitlist's holds nobody took (read at `before`)
//   waitlist.position   a waiter's place in the queue: staff any, a customer their own
//
// Where a business has its places offered (stage 165, ADR 2250), waitlist-offers.ts has the rest:
// asking a waiter, their answer, telling everyone, and what staff do by hand.
//
// The first three are the minute cron's (`runWaitlistDue`), as the host: automation actor only,
// never on MCP, never a customer's. Nothing a person, an assistant or a pack sends reaches them
// with another record than one the cron read as waiting.
import type { CrmDb } from "@composable-os/db";
import { AGE_RULES, NEEDS_RULE } from "@composable-os/sdk";
import { z } from "zod";
import type { EventSink } from "../automations/types.ts";
import {
  askedOn,
  beforeCutoff,
  cutoffOf,
  holdsOn,
  movedInValues,
  releaseGroupStatements,
  releaseHoldsStatements,
  requireWaitlist,
  WAITLIST_FOR,
  waitersOn,
  waitlistPosition,
} from "../capacity/waitlist.ts";
import {
  answerGuard,
  closedOn,
  type OfferRules,
  offeringWaitlists,
  offerRules,
  type UntoldRecord,
  unansweredAsks,
  untold,
  untoldRecords,
} from "../capacity/waitlist-offers.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import type { GateFloor } from "../gate.ts";
import { invoke } from "../invoke.ts";
import { defineOperation } from "../operation.ts";
import { HELD_RULE, LIMITED_RULE } from "../person-stops/enforce.ts";
import { SYSTEM_USER } from "../users.ts";
import { loadRecord, updateRecord } from "./record.ts";

const objectName = z.string().min(1).max(81);
const recordId = z.string().min(1).max(64);

/**
 * The host's own steps are the platform's, never a pack automation's (which also runs as the
 * `automation` actor): only a call whose origin the host set as `system` (the minute cron) may
 * move a waitlist. A pack listing these operations still cannot jump a waiter ahead (ADR 0520).
 */
export function assertSystem(ctx: { origin: { surface: string } }, name: string): void {
  if (ctx.origin.surface !== "system") {
    throw new ForbiddenError(`${name} is the host's own step: only the platform calls it`, {
      rule: "waitlist",
      reason: "host_only",
    });
  }
}

/** The host's answer for somebody asked who did not say in time, and why they were passed over. */
const NO_ANSWER = "no_answer";

export const waitlistPromote = defineOperation({
  name: "waitlist.promote",
  description:
    "Platform use only (the minute cron, as the host): move one waiter of a waitlist into the " +
    "place the waitlist holds for it, from waiting or not at all, before the cut-off. Spends " +
    "what the move spends. Refused when the record is no longer waiting, the cut-off has " +
    "passed (rule waitlist, reason closed), there is no place (rule capacity) or the spend is " +
    "refused (rule allowance).",
  input: z.object({
    object: objectName,
    id: recordId,
    on: recordId.describe("The record it waits on (the class): it must still be"),
  }),
  output: z.object({ id: z.string(), promoted: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  auditSummary: (output) => ({ promoted: output.id }),
  async handler(input, ctx) {
    assertSystem(ctx, "waitlist.promote");
    const t = requireWaitlist(input.object);
    const stored = await loadRecord(ctx, t.object, input.id);
    if (!stored) throw new NotFoundError(t.object.name, input.id);
    const field = t.object.states?.field as string;
    if (stored.values[field] !== t.waitlist.state || stored.values[t.claims.on] !== input.on) {
      throw new ConflictError(`${t.object.label} is no longer waiting`, {
        rule: "waitlist",
        reason: "moved_meanwhile",
      });
    }
    if (!(await beforeCutoff(ctx, t, stored.values))) {
      throw new ConflictError(
        "The waitlist has closed: nobody is moved in this close to the start",
        {
          rule: "waitlist",
          reason: "closed",
        },
      );
    }
    await updateRecord(
      ctx,
      t.object,
      input.id,
      {
        [field]: t.waitlist.promote,
        ...(await movedInValues(ctx, t, stored.values)),
      },
      { by: "host", from: t.waitlist.state },
    );
    return { id: input.id, promoted: true as const };
  },
});

export const waitlistPassOver = defineOperation({
  name: "waitlist.passOver",
  description:
    "Platform use only (the minute cron, as the host): note on a waiter that it could not be " +
    "moved in when a place was free, and why (its spend was refused). It stays waiting.",
  input: z.object({
    object: objectName,
    id: recordId,
    on: recordId,
    reason: z.string().min(1).max(200),
  }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    assertSystem(ctx, "waitlist.passOver");
    const t = requireWaitlist(input.object);
    const stored = await loadRecord(ctx, t.object, input.id);
    if (!stored) throw new NotFoundError(t.object.name, input.id);
    if (stored.values[t.object.states?.field as string] !== t.waitlist.state) {
      throw new ConflictError(`${t.object.label} is no longer waiting`, {
        rule: "waitlist",
        reason: "moved_meanwhile",
      });
    }
    const values: Record<string, unknown> = {};
    if (t.waitlist.passedOverAt) values[t.waitlist.passedOverAt] = ctx.now;
    const offers = t.waitlist.offers;
    if (offers && input.reason === NO_ANSWER) {
      // Their time to say yes ran out. An answer that commits first stands: this fails, a conflict.
      const answerBy = stored.values[offers.answerBy];
      if (
        typeof answerBy !== "string" ||
        (stored.values[offers.answer] ?? null) !== null ||
        Date.parse(answerBy) > Date.parse(ctx.now)
      ) {
        throw new ConflictError(`${t.object.label} is not waiting for an answer`, {
          rule: "waitlist",
          reason: "moved_meanwhile",
        });
      }
      if (!ctx.simulation) ctx.write(answerGuard(t, input.id, answerBy));
      values[offers.answer] = NO_ANSWER;
      // At the cut-off the place is anyone's, theirs too: they are told that, and not both.
      if (t.waitlist.passedOverReason && (await beforeCutoff(ctx, t, stored.values))) {
        values[t.waitlist.passedOverReason] = input.reason;
      }
    } else if (t.waitlist.passedOverReason) {
      values[t.waitlist.passedOverReason] = input.reason;
    }
    if (Object.keys(values).length) {
      await updateRecord(ctx, t.object, input.id, values, { by: "host" });
    }
    return { id: input.id };
  },
});

export const waitlistRelease = defineOperation({
  name: "waitlist.release",
  description:
    "Platform use only (the minute cron, as the host): give back to everyone the places a " +
    "waitlist holds on one record (a class) that were held at or before `before` and that " +
    "nobody waiting could take, or that the cut-off has reached. One is kept for each waiter " +
    "being asked about a place.",
  input: z.object({
    object: objectName.describe("The claimant object whose waitlist it is"),
    on: recordId.describe("The record whose places are held"),
    before: z.string().datetime(),
  }),
  output: z.object({ on: z.string() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    assertSystem(ctx, "waitlist.release");
    const t = requireWaitlist(input.object);
    ctx.write(
      ...releaseHoldsStatements(t, input.on, ctx.now, { before: input.before, keepAsked: true }),
    );
    return { on: input.on };
  },
});

export const waitlistPositionOperation = defineOperation({
  name: "waitlist.position",
  description:
    "Where a waiting record (a booking on a class's waitlist) stands: its position (1 is next) " +
    "and how many are waiting. Staff any; a signed-in customer only their own record (anyone " +
    "else's is not found). Never who the others are. Null position when it is not waiting.",
  input: z.object({ object: objectName, id: recordId }),
  output: z.object({
    position: z.number().int().nullable(),
    waiting: z.number().int().nullable(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const t = requireWaitlist(input.object);
    // The seam decides whether the caller may see it: a customer's own only.
    await ctx.records.get(t.object.name, input.id).catch(() => {
      throw new NotFoundError(t.object.name, input.id);
    });
    const at = await waitlistPosition(ctx.db, t, input.id);
    return { position: at?.position ?? null, waiting: at?.waiting ?? null };
  },
});

export const waitlistOperations = [
  waitlistPromote,
  waitlistPassOver,
  waitlistRelease,
  waitlistPositionOperation,
] as const;

export interface WaitlistDueOptions {
  floor?: GateFloor;
  clock?: () => Date;
  events?: EventSink;
  /** The most records (classes) with waitlist holds one tick looks at. Default 50. */
  maxRecords?: number;
  /**
   * The most waiters tried per record per tick. Default 50. A waiter tried for these holds and
   * passed over is not tried again (its `passedOverAt`), so a longer queue is worked through on
   * the next ticks; the holds go back only once every waiter has been tried.
   */
  maxWaiters?: number;
  /** The most people told of a free place in one tick; the rest are told on the next. Default 100. */
  maxTold?: number;
}

export interface WaitlistDueResult {
  records: number;
  promoted: number;
  /** Waiters asked about a place this tick, and those told a place is open to anyone (ADR 2250). */
  asked: number;
  told: number;
  passedOver: number;
  released: number;
  failed: number;
}

/** A refusal's code, rule and reason, from an operation error. */
function refusalOf(error: unknown): { code?: string; rule?: string; reason?: string } {
  const e = error as { code?: unknown; details?: { rule?: unknown; reason?: unknown } };
  return {
    ...(typeof e.code === "string" ? { code: e.code } : {}),
    ...(typeof e.details?.rule === "string" ? { rule: e.details.rule } : {}),
    ...(typeof e.details?.reason === "string" ? { reason: e.details.reason } : {}),
  };
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * The minute cron's waitlist step (ADR 0520): for each record (a class) whose waitlist holds
 * places, read who waits (first first), and promote them one batch each until the holds are
 * taken. Every refusal ends in one of three ways, never in silence:
 *
 *   - the waiter is passed over and noted (their spend refused, or anything unexpected, logged),
 *     and the next is tried;
 *   - the holds are given back to everyone (the cut-off, every waiter tried, holds nobody can
 *     take, or a waitlist no longer declared), except holds made after this read;
 *   - the step stops for this tick, the holds kept: another promotion took the last hold, two
 *     spends raced on the waiter's holder, or a page of untried waiters remains.
 *
 * Where the business has its places offered (ADR 2250), a tick first notes whose time to say yes ran
 * out, then asks the next instead of promoting (never in quiet hours), or gives the holds back when
 * everyone is told instead; a place kept for somebody being asked is left alone. Last, whoever is
 * to be told that a place is open to anyone is told once.
 *
 * Its operations are host steps (`hostStep`): from the system origin the approval gate never
 * queues them (a deny still applies, and is logged here as a failure each tick).
 * With nothing held it is one indexed read.
 */
export async function runWaitlistDue(
  db: CrmDb,
  {
    floor,
    clock,
    events,
    maxRecords = 50,
    maxWaiters = 50,
    maxTold = 100,
  }: WaitlistDueOptions = {},
): Promise<WaitlistDueResult> {
  const result: WaitlistDueResult = {
    records: 0,
    promoted: 0,
    asked: 0,
    told: 0,
    passedOver: 0,
    released: 0,
    failed: 0,
  };
  const offering = offeringWaitlists();
  const groups = await db.query
    .selectFrom("core_capacity_claim")
    .select(["object_type", "record_id", "for_id"])
    .select((eb) => [
      eb.fn.countAll<number>().as("holds"),
      eb.fn.max("created_at").as("latest"),
      eb.fn.min("created_at").as("oldest"),
    ])
    .where("for_type", "=", WAITLIST_FOR)
    .where("state", "=", "held")
    .groupBy(["object_type", "record_id", "for_id"])
    .orderBy("latest")
    .execute();
  // Every record read is settled this tick (promoted, released, or moved down its queue), so
  // none keeps the first places of the read; at most maxRecords a tick, the oldest holds first.
  const due = groups.slice(0, maxRecords);
  const ctx = {
    actor: "automation" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: "system.waitlist" },
    db,
    ...(floor ? { floor } : {}),
    ...(clock ? { clock } : {}),
    ...(events ? { events } : {}),
  };
  const now = () => (clock?.() ?? new Date()).toISOString();

  /** The way a record's business chose, read once a tick. */
  const chosen = new Map<string, Promise<OfferRules>>();
  const rulesOf = (t: ReturnType<typeof requireWaitlist>, on: string) => {
    const key = `${t.object.name}:${on}`;
    const rules = chosen.get(key) ?? offerRules(db.query, t, on, now());
    chosen.set(key, rules);
    return rules;
  };

  /** Whether a record's waitlist still moves people in. */
  const beforeCutoffOn = async (t: ReturnType<typeof requireWaitlist>, on: string) => {
    const cutoff = await cutoffOf({ db: db.query }, t, { [t.claims.on]: on });
    return cutoff !== null && Date.parse(now()) < cutoff;
  };

  /** Settles one record's holds this tick. */
  const settle = async (row: (typeof due)[number]) => {
    const object = row.for_id;
    const on = row.record_id;
    const held = Number(row.holds);
    const before = String(row.latest);
    let t: ReturnType<typeof requireWaitlist>;
    try {
      t = requireWaitlist(object);
    } catch {
      // The object no longer declares a waitlist (dropped between the reconciler's read and its
      // write): nobody can be promoted into these holds, so they go back to everyone.
      await db.batch(releaseGroupStatements(row.object_type, on, object, now()));
      result.released += held;
      console.error("waitlist: holds of an object with no waitlist were given back", {
        object,
        on,
        holds: held,
      });
      return;
    }
    // Those kept for somebody being asked are theirs until they answer.
    const holds = held - (await askedOn(db.query, t, on, now()));
    if (holds <= 0) return;
    const rules = await rulesOf(t, on);
    /** Gives the holds read here back to everyone. */
    const release = async (why: string) => {
      try {
        await invoke("waitlist.release", { object, on, before }, ctx);
        result.released += holds - given;
        console.info("waitlist: holds given back", { object, on, why });
      } catch (error) {
        result.failed += 1;
        console.error("waitlist: holds could not be given back", {
          object,
          on,
          why,
          error: messageOf(error),
        });
      }
    };
    /** The holds this tick found somebody for: moved in, or asked. */
    let given = 0;
    /** Notes a waiter as passed over: they stay waiting, and are not tried for these holds. */
    const passOver = async (id: string, reason: string) => {
      result.passedOver += 1;
      try {
        await invoke("waitlist.passOver", { object, id, on, reason }, ctx);
      } catch (error) {
        if (refusalOf(error).reason === "moved_meanwhile") return;
        result.failed += 1;
        console.error("waitlist: a waiter could not be noted as passed over", {
          object,
          id,
          error: messageOf(error),
        });
      }
    };
    if (rules.way === "all") {
      await release("everyone waiting is told of a free place");
      return;
    }
    const asks = rules.way === "ask";
    // The place waits until the morning; at the cut-off it is anyone's.
    if (asks && rules.quiet && (await beforeCutoffOn(t, on))) return;
    // Tried this round: passed over since the newest hold was made (finding 2 of round two).
    const waiters = await waitersOn(db.query, t, on, maxWaiters, before);
    // Untried waiters beyond this page wait for the next tick, when the ones tried are noted.
    const more = waiters.length >= maxWaiters && t.passedOverColumn !== undefined;
    let outcome: "taken" | "release" | "wait" = "release";
    for (const id of waiters) {
      if (given >= holds) {
        outcome = "taken";
        break;
      }
      try {
        if (asks) {
          await invoke("waitlist.ask", { object, id, on }, ctx);
          result.asked += 1;
        } else {
          await invoke("waitlist.promote", { object, id, on }, ctx);
          result.promoted += 1;
        }
        given += 1;
      } catch (error) {
        const r = refusalOf(error);
        // They left, or were moved in, between the read and the write.
        if (
          r.code === "conflict" &&
          (r.reason === "moved_meanwhile" || r.reason === "not_in_position")
        ) {
          continue;
        }
        // The cut-off has come, or the class is closed (cancelled, done): the holds go back.
        if ((r.rule === "waitlist" && r.reason === "closed") || r.rule === "state_closed") {
          outcome = "release";
          break;
        }
        // A floor or policy denies the host's step: nothing here may write, so the holds stay
        // held (the class shows full) until the deny is lifted; logged every tick (ADR 0520).
        if (r.code === "denied") {
          result.failed += 1;
          console.error("waitlist: the approval policy denies the waitlist's step", {
            object,
            on,
            error: messageOf(error),
          });
          outcome = "wait";
          break;
        }
        // Two spends raced on their holder: they keep their place; the next tick tries again.
        if (r.reason === "spent_meanwhile") {
          outcome = "wait";
          break;
        }
        if (r.rule === "allowance") {
          // Nothing they hold can pay for it now: passed over, still waiting (decision 7).
          await passOver(id, r.reason ?? "no_holder");
          continue;
        }
        // On hold, or outside what this one person can book (ADR 2060): passed over, still waiting.
        if (r.rule === HELD_RULE || r.rule === LIMITED_RULE) {
          await passOver(id, r.rule === HELD_RULE ? "on_hold" : "limited");
          continue;
        }
        if ([...AGE_RULES, NEEDS_RULE].some((rule) => rule === r.rule)) {
          // Their age, level or skill was asked when they joined the list; something changed since.
          await passOver(id, r.rule ?? "ages");
          continue;
        }
        // Too few staff for one more child this young: they wait, and somebody older may go in.
        if (r.rule === "capacity" && r.reason === "young") {
          await passOver(id, "young");
          continue;
        }
        if (r.rule === "capacity" && (await holdsOn(db.query, t, on)) === 0) {
          // Another promotion took the last hold: nothing is left to give.
          outcome = "taken";
          break;
        }
        // Anything else is unexpected: logged, the waiter passed over, the next one tried.
        result.failed += 1;
        console.error("waitlist: a waiter could not be promoted", {
          object,
          id,
          on,
          error: messageOf(error),
        });
        // The reason a member reads says nothing internal: the log has the error.
        await passOver(id, "unavailable");
      }
    }
    if (given >= holds) return;
    if (outcome === "wait" || outcome === "taken") return;
    if (more) return;
    await release(waiters.length ? "nobody waiting could take them" : "nobody left to try");
  };

  for (const t of offering) {
    try {
      for (const { id, on } of await unansweredAsks(db.query, t, now(), maxTold)) {
        const object = t.object.name;
        try {
          await invoke("waitlist.passOver", { object, id, on, reason: NO_ANSWER }, ctx);
          result.passedOver += 1;
        } catch (error) {
          // They answered as their time ran out, or left.
          if (refusalOf(error).reason === "moved_meanwhile") continue;
          result.failed += 1;
          console.error("waitlist: an ask that ran out could not be noted", {
            object,
            id,
            error: messageOf(error),
          });
        }
      }
    } catch (error) {
      result.failed += 1;
      console.error("waitlist: the asks that ran out could not be read", {
        object: t.object.name,
        error: messageOf(error),
      });
    }
  }

  for (const row of due) {
    result.records += 1;
    // One record's fault never stops the others: it is logged and counted, and the next is read.
    try {
      await settle(row);
    } catch (error) {
      result.failed += 1;
      console.error("waitlist: a record's holds could not be settled", {
        object: row.for_id,
        on: row.record_id,
        error: messageOf(error),
      });
    }
  }

  /** Who may be told now of a place open on a record: the business's way, the hour, and closed or not. */
  const tellable = async (t: ReturnType<typeof requireWaitlist>, on: string) => {
    if (await closedOn(db.query, t, on)) return [];
    const rules = await rulesOf(t, on);
    const kinds: ("waiting" | "watching")[] = [];
    // A free place before the cut-off is everyone's only where the business says so: where the
    // next is moved in or asked, one is free because nobody waiting could take it.
    const open = rules.way === "all" || !(await beforeCutoffOn(t, on));
    if (open && (rules.way === "next" || !rules.quiet)) kinds.push("waiting");
    if (!rules.quiet) kinds.push("watching");
    return kinds;
  };

  for (const t of offering) {
    try {
      let left = maxTold;
      let after: UntoldRecord | undefined;
      while (left > 0) {
        const page = await untoldRecords(db.query, t, now(), { after, limit: maxTold });
        for (const { on } of page) {
          if (left <= 0) break;
          const kinds = await tellable(t, on);
          if (!kinds.length) continue;
          for (const one of await untold(db.query, t, now(), { on, kinds, limit: left })) {
            left -= 1;
            try {
              await invoke("waitlist.tell", { object: one.object, id: one.id, on: one.on }, ctx);
              result.told += 1;
            } catch (error) {
              // They left, turned it off, or the class closed, between the read and the write.
              if (refusalOf(error).rule === "waitlist") continue;
              result.failed += 1;
              console.error("waitlist: somebody could not be told of a free place", {
                object: one.object,
                id: one.id,
                error: messageOf(error),
              });
            }
          }
        }
        after = page.at(-1);
        if (page.length < maxTold) break;
      }
    } catch (error) {
      result.failed += 1;
      console.error("waitlist: who to tell of a free place could not be read", {
        object: t.object.name,
        error: messageOf(error),
      });
    }
  }
  return result;
}
